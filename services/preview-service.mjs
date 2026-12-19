import sharp from "sharp";
import ffmpeg from "fluent-ffmpeg";
import {getCdnPathForUser, getFilePathFromFileId} from "../utils/cdn-folder-utils.mjs";
import FileUtils from "../utils/file-utils.mjs";
import path from "node:path";
import fs from "node:fs";
import VideoUtils from "../utils/video-utils.mjs";

export default class PreviewService {


	static STATIC_PREVIEWS_FOLDER_NAME = 'static-previews';
	static ANIMATED_PREVIEWS_FOLDER_NAME = 'animated-previews';

	/**
	 * @typedef {'animated-preview' | 'static-preview'} EPreviewType
	 */


	/**
	 * @typedef {{ code: string, generatedPreviewTypes: EPreviewType[] }} GenerateFilePreviewResult
	 */


	/**
	 *
	 * @param {string} userLocation
	 * @param {string} fileId
	 * @param {boolean} [force]
	 * @returns {Promise<GenerateFilePreviewResult>}
	 */
	static async generateFilePreview(userLocation, fileId, force = false) {
		const filePath = getFilePathFromFileId(userLocation, fileId);
		const ext = path.extname(filePath);
		const type = FileUtils.getType(ext);

		const animatedOutputPath = PreviewService.getAnimatedPreviewFilePathForFileId(userLocation, fileId);
		const staticOutputPath = PreviewService.getStaticPreviewFilePathForFileId(userLocation, fileId);

		/**
		 * @type {EPreviewType[]}
		 */
		const previewTypesPending = [];

		if(type === 'video'){
			if(force || !fs.existsSync(animatedOutputPath))
				previewTypesPending.push('animated-preview');
			if(force || !fs.existsSync(staticOutputPath))
				previewTypesPending.push('static-preview');
		} else if(type === 'image'){
			if(force || !fs.existsSync(staticOutputPath))
				previewTypesPending.push('static-preview');
		} else {
			return { code: `FILE_TYPE_NOT_SUPPORTED`, generatedPreviewTypes: [] };
		}

		if(!previewTypesPending.length)
			return { code: `SKIPPED_ALREADY_EXISTS`, generatedPreviewTypes: [] };


		const generatePreviewTasks = previewTypesPending.map(async previewTypePending => {
			switch(previewTypePending){
				case 'animated-preview': {
					if(type === 'video') {
						await fs.promises.mkdir(path.dirname(animatedOutputPath), { recursive: true });
						return PreviewService.#generateAnimatedVideoPreview(filePath, animatedOutputPath, {
							percentages: [ 5, 15, 25, 35, 45, 55, 65, 75, 85, 95 ],
							clipDuration: 2,
							fps: 60,
							width: 512,
							height: 288,
							vrPitch: -10,
						});
					} else {
						throw new Error(`Unexpected type for animated preview: "${type}"`);
					}
				}
				case 'static-preview': {
					if(type === 'image') {
						await fs.promises.mkdir(path.dirname(staticOutputPath), { recursive: true });
						return PreviewService.#generateImageThumbnail(filePath, staticOutputPath, {
							width: 512,
							height: 512,
						});
					} else if(type === 'video') {
						await fs.promises.mkdir(path.dirname(staticOutputPath), { recursive: true });
						return PreviewService.#generateVideoStaticPreview(filePath, staticOutputPath, {
							percentage: 30,
							width: 512,
							height: 288,
							vrPitch: -10,
						});
					} else {
						throw new Error(`Unexpected type for static preview: "${type}"`);
					}
				}
			}
		});


		await Promise.all(generatePreviewTasks);


		return { code: `FINISHED`, generatedPreviewTypes: previewTypesPending };
	}


	/**
	 * Path of the static (single frame) preview of a video
	 * @param {string} userLocation
	 * @param {string} fileId
	 * @returns {string}
	 */
	static getStaticPreviewFilePathForFileId(userLocation, fileId){
		return path.join(PreviewService.getStaticPreviewsFolderPathForUser(userLocation), PreviewService.getPreviewFileIdForFileId(fileId)).replaceAll('\\', '/');
	}


	/**
	 *
	 * @param {string} userLocation
	 * @param {string} fileId
	 * @returns {string}
	 */
	static getAnimatedPreviewFilePathForFileId(userLocation, fileId){
		return path.join(PreviewService.getAnimatedPreviewsFolderPathForUser(userLocation), PreviewService.getPreviewFileIdForFileId(fileId)).replaceAll('\\', '/');
	}


	/**
	 *
	 * @param {string} fileId
	 * @returns {string}
	 */
	static getPreviewFileIdForFileId(fileId){
		const ext = path.extname(fileId);
		const fileName = path.basename(fileId, ext);
		const fileDir = path.dirname(fileId);
		// const fileType = FileUtils.getType(ext);
		// const previewExt = fileType === 'video' ? '.webp' : '.webp';
		const previewExt = '.webp';

		const previewFileId = `${fileDir}/${fileName}${previewExt}`;

		return path.join(previewFileId).replaceAll('\\', '/');
	}


	/**
	 *
	 * @param {string} userLocation
	 * @returns {string}
	 */
	static getStaticPreviewsFolderPathForUser(userLocation){
		return path.join(getCdnPathForUser(userLocation), PreviewService.STATIC_PREVIEWS_FOLDER_NAME);
	}

	/**
	 *
	 * @param {string} userLocation
	 * @returns {string}
	 */
	static getAnimatedPreviewsFolderPathForUser(userLocation){
		return path.join(getCdnPathForUser(userLocation), PreviewService.ANIMATED_PREVIEWS_FOLDER_NAME);
	}




	/**
	 * @typedef {{ width: number, height: number }} ImageThumbnailOptions
	 */

	/**
	 *
	 * @param {string} inputPath
	 * @param {string} outputPath
	 * @param {ImageThumbnailOptions} opts
	 * @returns {Promise<void>}
	 */
	static async #generateImageThumbnail(inputPath, outputPath, opts) {
		const width = opts?.width || 320;
		const height = opts?.height || 320;


		await sharp(inputPath, { animated: true }) // Sharp will simply ignore the flag if there is only one frame
			// .rotate() // Auto-orients based on EXIF data
			.resize({
				width: width,
				height: height,
				fit: 'inside',              // Preserves aspect ratio, fits within 300x300
				withoutEnlargement: true    // Prevents upscaling if the original is smaller
			})
			// .resize(opts.width, opts.height, {
			// 	fit: 'cover',
			// 	position: 'attention', // Smart-crops around high-contrast/salient areas
			// })
			.webp({
				quality: 75,                // Good balance of small file size and visual clarity
				effort: 6                   // Higher CPU effort (0-6) for better compression
			})
			.toFile(outputPath);
	}



	/**
	 * Options for video preview generation.
	 *
	 * @typedef {Object} VideoAnimatedPreviewOptions
	 * @property {number[]} [percentages] Array of percentages (e.g., [10, 30, 50, 70, 90])
	 * @property {number} [clipDuration] Seconds to play at each percentage (e.g., 1.5)
	 * @property {number} [fps] The FPS of the clips
	 * @property {number} [width]
	 * @property {number} [height]
	 * @property {number} [vrPitch]
	 * @property {EVideoLayout} [forceLayout]
	 */


	/**
	 * Generates an animated preview for both heavy Flat and VR MP4 files.
	 * @param {string} inputPath - Path to source MP4 (e.g., '/storage/550e8400-e29b-41d4-a716-446655440000.mp4')
	 * @param {string} outputPath - Path to output preview (.webp or .mp4)
	 * @param {VideoAnimatedPreviewOptions} options - Configuration options
	 * @return {{ outputPath: string, detectedLayout: EVideoLayout  }}
	 */
	static #generateAnimatedVideoPreview(inputPath, outputPath, options = {}) {
		const {
			percentages = [10, 30, 50, 70, 90],
			clipDuration = 1.5,
			width = 320,
			height = 180,
			fps = 15,
			vrPitch = 0,
			forceLayout = null // Optional override: 'FLAT' | 'SBS_180' | 'OU_360' | 'MONO_360' | 'SBS_FISHEYE'
		} = options;

		return new Promise((resolve, reject) => {
			ffmpeg.ffprobe(inputPath, (err, metadata) => {
				if (err) return reject(err);

				const totalDuration = metadata.format.duration;
				const videoStream = VideoUtils.getVideoStreamFromMetadata(metadata);
				if (!totalDuration || !videoStream) {
					return reject(new Error('Invalid video file or missing duration'));
				}

				const layout = forceLayout || VideoUtils.detectVideoLayoutFromStream(videoStream);
				const filterChain = PreviewService.#getFilterChain(layout, width, height, vrPitch);

				const command = ffmpeg();
				const complexFilters = [];
				const concatInputs = [];

				percentages.forEach((pct, index) => {
					let startTime = totalDuration * (pct / 100);
					if (startTime + clipDuration > totalDuration) {
						startTime = Math.max(0, totalDuration - clipDuration);
					}

					// Fast keyframe seeking for heavy source files
					command.input(inputPath).inputOptions([
						`-ss ${startTime.toFixed(2)}`,
						`-t ${clipDuration}`
					]);

					const label = `v${index}`;
					complexFilters.push(
						`[${index}:v]${filterChain}fps=${fps},setpts=PTS-STARTPTS[${label}]`
					);
					concatInputs.push(`[${label}]`);
				});

				complexFilters.push(
					`${concatInputs.join('')}concat=n=${percentages.length}:v=1:a=0[outv]`
				);

				const isMp4 = outputPath.toLowerCase().endsWith('.mp4');
				const outputOpts = isMp4
					? ['-map [outv]', '-c:v libx264', '-crf 28', '-preset fast', '-pix_fmt yuv420p', '-movflags +faststart', '-an']
					: ['-map [outv]', '-loop 0', '-q:v 75', '-an'];

				command
					.complexFilter(complexFilters)
					.outputOptions(outputOpts)
					.output(outputPath)
					.on('end', () => resolve({ outputPath, detectedLayout: layout }))
					.on('error', (err) => reject(err))
					.run();
			});
		});
	}



	/**
	 * Options for video static-preview generation.
	 *
	 * @typedef {Object} VideoStaticPreviewOptions
	 * @property {number} [percentage] Percentage of video for preview extraction
	 * @property {number} [width]
	 * @property {number} [height]
	 * @property {number} [vrPitch]
	 * @property {EVideoLayout} [forceLayout]
	 */

	/**
	 * Generates a static webp preview (single frame) for both Flat and VR videos.
	 * @param {string} inputPath
	 * @param {string} outputPath
	 * @param {VideoStaticPreviewOptions} options
	 * @return {Promise<{ outputPath: string, detectedLayout: EVideoLayout }>}
	 */
	static #generateVideoStaticPreview(inputPath, outputPath, options = {}) {
		const {
			percentage = 30,
			width = 320,
			height = 180,
			vrPitch = 0,
			forceLayout = null
		} = options;

		return new Promise((resolve, reject) => {
			ffmpeg.ffprobe(inputPath, (err, metadata) => {
				if (err) return reject(err);

				const totalDuration = metadata.format.duration;
				const videoStream = VideoUtils.getVideoStreamFromMetadata(metadata);
				if (!totalDuration || !videoStream) {
					return reject(new Error('Invalid video file or missing duration'));
				}

				const pct = Math.min(100, Math.max(0, percentage));
				const timestamp = Math.min(totalDuration * (pct / 100), Math.max(0, totalDuration - 0.1));

				const layout = forceLayout || VideoUtils.detectVideoLayoutFromStream(videoStream);
				const filterChain = PreviewService.#getFilterChain(layout, width, height, vrPitch);

				ffmpeg(inputPath)
					.inputOptions([`-ss ${timestamp.toFixed(2)}`])
					.outputOptions([
						`-vf ${filterChain}setsar=1`,
						'-frames:v 1',
						'-q:v 80',
						'-an'
					])
					.output(outputPath)
					.on('end', () => resolve({ outputPath, detectedLayout: layout }))
					.on('error', (e) => reject(e))
					.run();
			});
		});
	}



	/**
	 * Returns the appropriate crop + v360 flattening or flat scale filter string.
	 * @param {EVideoLayout} layout
	 * @param {number} width
	 * @param {number} height
	 * @param {number} pitch
	 * @returns {string}
	 */
	static #getFilterChain(layout, width, height, pitch) {
		const v360Base = `output=rectilinear:h_fov=90:v_fov=60:pitch=${pitch}:w=${width}:h=${height}`;

		switch (layout) {
			case 'SBS_180':
				return `crop=iw/2:ih:0:0,v360=input=hequirect:${v360Base},`;
			case 'SBS_FISHEYE':
				return `crop=iw/2:ih:0:0,v360=input=fisheye:ih_fov=180:iv_fov=180:${v360Base},`;
			case 'OU_360':
				return `crop=iw:ih/2:0:0,v360=input=equirect:${v360Base},`;
			case 'MONO_360':
				return `v360=input=equirect:${v360Base},`;
			case 'FLAT':
			default:
				return `scale=${width}:-2,`;
		}
	}

}