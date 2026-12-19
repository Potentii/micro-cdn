import sharp from "sharp";
import ffmpeg from "fluent-ffmpeg";
import {getCdnPathForUser, getFilePathFromFileId} from "../utils/cdn-folder-utils.mjs";
import FileUtils from "../utils/file-utils.mjs";
import path from "node:path";
import fs from "node:fs";

export default class PreviewService {


	static PREVIEWS_FOLDER_NAME = 'previews';


	/**
	 * @typedef {{ code: string }} GenerateFilePreviewResult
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

		const outputPath = PreviewService.getPreviewFilePathForFileId(userLocation, fileId);

		if(!force){
			if(fs.existsSync(outputPath)){
				return { code: `SKIPPED_ALREADY_EXISTS` };
			}
		}

		await fs.promises.mkdir(path.dirname(outputPath), { recursive: true });

		if(type === 'image') {
			await PreviewService.#generateImageThumbnail(filePath, outputPath, {
				width: 512,
				height: 512,
			});
		} else if(type === 'video') {

			const result = await PreviewService.#generateVideoPreview2(filePath, outputPath, {
				percentages: [ 5, 15, 25, 35, 45, 55, 65, 75, 85, 95 ],
				clipDuration: 2,
				fps: 60,
				width: 512,
				height: 288,
				vrPitch: -10,
			});

			console.log('detectedLayout', result?.detectedLayout);


			// const metadata = await FileUtils.getFileMetadata(filePath, new Set([ "isVrVideo" ]));
			//
			// if(metadata.isVrVideo) {
			// 	await PreviewService.#generateAnimatedVrVideoThumbnail(filePath, outputPath);
			// } else {
			// 	await PreviewService.#generateAnimatedVideoThumbnail(filePath, outputPath);
			// }
		} else {
			return { code: `FILE_TYPE_NOT_SUPPORTED` };
		}

		return { code: `FINISHED` }
	}


	/**
	 *
	 * @param {string} userLocation
	 * @param {string} fileId
	 * @returns {string}
	 */
	static getPreviewFilePathForFileId(userLocation, fileId){
		return path.join(PreviewService.getPreviewsFolderPathForUser(userLocation), PreviewService.getPreviewFileIdForFileId(fileId)).replaceAll('\\', '/');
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
		const fileType = FileUtils.getType(ext);
		const previewExt = fileType === 'video' ? '.webp' : '.webp';

		const previewFileId = `${fileDir}/${fileName}${previewExt}`;

		return path.join(previewFileId).replaceAll('\\', '/');
	}


	/**
	 *
	 * @param {string} userLocation
	 * @returns {string}
	 */
	static getPreviewsFolderPathForUser(userLocation){
		return path.join(getCdnPathForUser(userLocation), PreviewService.PREVIEWS_FOLDER_NAME);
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


	// /**
	//  *
	//  * @param {string} inputPath
	//  * @param {string} outputPath
	//  * @returns {Promise<void>}
	//  */
	// static #generateAnimatedVideoThumbnail(inputPath, outputPath) {
	// 	return new Promise((resolve, reject) => {
	// 		ffmpeg(inputPath)
	// 			.seekInput(2) // Fast seek to 2 seconds (placed before input)
	// 			.duration(3)  // Capture 3 seconds of video
	// 			.outputOptions([
	// 				'-vf', 'fps=10,scale=320:-1:flags=lanczos',
	// 				'-loop', '0',          // Infinite loop
	// 				'-compression_level', '4',
	// 				'-q:v', '70',          // Quality (0-100)
	// 				'-preset', 'default',
	// 				'-an'                  // Strip audio
	// 			])
	// 			.toFormat('webp')
	// 			.on('end', resolve)
	// 			.on('error', reject)
	// 			.save(outputPath);
	// 	});
	// }
	//
	//
	//
	// /**
	//  *
	//  * @param {string} inputPath
	//  * @param {string} outputPath
	//  * @param {boolean} [isStereoTopBottom]
	//  * @returns {Promise<void>}
	//  */
	// static #generateAnimatedVrVideoThumbnail(inputPath, outputPath, isStereoTopBottom = true) {
	// 	return new Promise((resolve, reject) => {
	// 		// If stereoscopic Top-Bottom, crop the top half (left eye) first.
	// 		// For Side-by-Side (SBS), use: crop=iw/2:ih:0:0
	// 		const cropFilter = isStereoTopBottom ? 'crop=iw:ih/2:0:0,' : '';
	//
	// 		// Convert equirectangular projection to a flat 90-degree field of view
	// 		const v360Filter = 'v360=input=e:output=flat:h_fov=90:v_fov=60:yaw=0:pitch=0';
	//
	// 		ffmpeg(inputPath)
	// 			.setStartTime('00:00:10')
	// 			.duration(3)
	// 			.outputOptions([
	// 				'-vf', `${cropFilter}${v360Filter},fps=10,scale=320:180:flags=lanczos`,
	// 				'-loop', '0',
	// 				'-an',
	// 			])
	// 			.toFormat('webp')
	// 			.on('end', resolve)
	// 			.on('error', reject)
	// 			.save(outputPath);
	// 	});
	// }
















	/**
	 * Detects stereoscopic VR layouts using side-data metadata and aspect ratio heuristics.
	 */
	static #detectVRLayout(videoStream) {
		// 1. Check standard FFmpeg stereo3d side_data
		if (videoStream.side_data_list) {
			const stereoData = videoStream.side_data_list.find(
				(d) => d.side_data_type === 'Stereo 3D'
			);
			if (stereoData && stereoData.type) {
				if (stereoData.type.includes('side by side')) return 'SBS';
				if (stereoData.type.includes('top and bottom')) return 'OU';
			}
		}

		// 2. Fallback heuristic: 2:1 aspect ratio on high-res video is typically 180° SBS VR (e.g., 3840x1920, 7680x3840)
		// 1:1 aspect ratio on high-res video is typically 360° Over-Under VR (e.g., 3840x3840)
		const { width, height } = videoStream;
		if (width && height && width >= 2560) {
			const ratio = width / height;
			if (Math.abs(ratio - 2.0) < 0.05) return 'SBS';
			if (Math.abs(ratio - 1.0) < 0.05) return 'OU';
		}

		return 'FLAT'; // Normal flat or monoscopic 360 (no eye-cropping needed)
	}


	/**
	 * @typedef { 'FLAT' | 'SBS_180' | 'OU_360' | 'MONO_360' | 'SBS_FISHEYE' } EVideoLayout
 	 */


	/**
	 * Detects whether a video is Flat or a VR format using stream metadata and dimensions.
	 * @param {object} videoStream - Video stream object from ffprobe
	 * @returns {EVideoLayout}
	 */
	static #detectVideoLayout(videoStream) {
		let isSpherical = false;
		let projection = '';
		let stereoMode = '';

		// 1. Inspect FFmpeg side_data_list (Stereo 3D & Spherical Mapping tags)
		if (Array.isArray(videoStream.side_data_list)) {
			for (const data of videoStream.side_data_list) {
				if (data.side_data_type === 'Stereo 3D' && data.type) {
					stereoMode = data.type.toLowerCase();
				}
				if (data.side_data_type === 'Spherical Mapping') {
					isSpherical = true;
					if (data.projection) {
						projection = data.projection.toLowerCase();
					}
				}
			}
		}

		// 2. Check container/stream tags (some encoders write stereo_mode in tags)
		if (!stereoMode && videoStream.tags?.stereo_mode) {
			stereoMode = videoStream.tags.stereo_mode.toLowerCase();
		}

		// Evaluate explicit metadata first
		if (stereoMode.includes('side by side') || stereoMode.includes('left_right')) {
			return projection.includes('fisheye') ? 'SBS_FISHEYE' : 'SBS_180';
		}
		if (stereoMode.includes('top and bottom') || stereoMode.includes('top_bottom')) {
			return 'OU_360';
		}
		if (isSpherical && !stereoMode) {
			return 'MONO_360';
		}

		// 3. Fallback heuristic based on resolution & aspect ratio (for stripped metadata)
		const { width, height } = videoStream;
		if (width && height && width >= 2560) {
			const ratio = width / height;
			// 2:1 aspect ratio on high-res video is standard for 180° SBS VR (e.g., 3840x1920, 7680x3840)
			if (Math.abs(ratio - 2.0) < 0.05) {
				return 'SBS_180';
			}
			// 1:1 aspect ratio on high-res video is standard for 360° Over-Under VR (e.g., 3840x3840)
			if (Math.abs(ratio - 1.0) < 0.05) {
				return 'OU_360';
			}
		}

		return 'FLAT';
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









	// /**
	//  * Fast-seeking animated preview generator for heavy Flat & VR MP4s.
	//  */

	/**
	 * Options for video preview generation.
	 *
	 * @typedef {Object} VideoPreviewOptions
	 * @property {number[]} [percentages] Array of percentages (e.g., [10, 30, 50, 70, 90])
	 * @property {number} [clipDuration] Seconds to play at each percentage (e.g., 1.5)
	 * @property {number} [fps] The FPS of the clips
	 * @property {number} [width]
	 * @property {number} [height]
	 * @property {number} [vrPitch]
	 * @property {EVideoLayout} [forceLayout]
	 */



	// /**
	//  * Generates an animated preview from specific percentage timestamps.
	//  * @param {string} inputPath - Path to source video
	//  * @param {string} outputPath - Path to output preview (e.g., 'preview.webp' or 'preview.mp4')
	//  * @param {VideoPreviewOptions} [opts]
	//  * @return {{ outputPath: string, detectedLayout: EVideoLayout  }}
	//  */
	// static #generateVideoPreview(inputPath, outputPath, opts) {
	//
	// 	const percentages = opts?.percentages || [10, 30, 50, 70, 90];
	// 	const clipDuration = opts?.clipDuration ?? 1.5;
	// 	const fps = opts?.fps || 15;
	// 	const cropDimension = opts?.cropDimension || 320;
	//
	// 	return new Promise((resolve, reject) => {
	// 		ffmpeg.ffprobe(inputPath, (err, metadata) => {
	// 			if (err) return reject(err);
	//
	// 			const totalDuration = metadata.format.duration;
	// 			const videoStream = metadata.streams.find((s) => s.codec_type === 'video');
	// 			if (!totalDuration || !videoStream) {
	// 				return reject(new Error('Invalid video file or missing duration'));
	// 			}
	//
	// 			// Determine layout and matching crop filter
	// 			const layout = PreviewService.#detectVRLayout(videoStream);
	// 			let cropFilter = '';
	// 			if (layout === 'SBS') cropFilter = 'crop=iw/2:ih:0:0,';
	// 			if (layout === 'OU') cropFilter = 'crop=iw:ih/2:0:0,';
	//
	// 			const command = ffmpeg();
	// 			const complexFilters = [];
	// 			const concatInputs = [];
	//
	// 			// Add a fast-seeking input for each percentage timestamp
	// 			percentages.forEach((pct, index) => {
	// 				let startTime = totalDuration * (pct / 100);
	// 				if (startTime + clipDuration > totalDuration) {
	// 					startTime = Math.max(0, totalDuration - clipDuration);
	// 				}
	//
	// 				// Placing -ss and -t as input options jumps directly to the nearest keyframe
	// 				command.input(inputPath).inputOptions([
	// 					`-ss ${startTime.toFixed(2)}`,
	// 					`-t ${clipDuration}`
	// 				]);
	//
	// 				const label = `v${index}`;
	// 				complexFilters.push(
	// 					`[${index}:v]${cropFilter}scale=${cropDimension}:-2,fps=${fps},setpts=PTS-STARTPTS[${label}]`
	// 				);
	// 				concatInputs.push(`[${label}]`);
	// 			});
	//
	// 			// Stitch all segments together
	// 			complexFilters.push(
	// 				`${concatInputs.join('')}concat=n=${percentages.length}:v=1:a=0[outv]`
	// 			);
	//
	// 			command
	// 				.complexFilter(complexFilters)
	// 				.outputOptions([
	// 					'-map [outv]',
	// 					'-loop 0',    // Infinite loop for WebP/GIF
	// 					'-q:v 75',    // Quality balance for WebP
	// 					'-an'         // Strip audio
	// 				])
	// 				.output(outputPath)
	// 				.on('end', () => resolve({ outputPath, detectedLayout: layout }))
	// 				.on('error', (err) => reject(err))
	// 				.run();
	// 		});
	// 	});
	// }





	/**
	 * Generates an animated preview for both heavy Flat and VR MP4 files.
	 * @param {string} inputPath - Path to source MP4 (e.g., '/storage/550e8400-e29b-41d4-a716-446655440000.mp4')
	 * @param {string} outputPath - Path to output preview (.webp or .mp4)
	 * @param {VideoPreviewOptions} options - Configuration options
	 * @return {{ outputPath: string, detectedLayout: EVideoLayout  }}
	 */
	static #generateVideoPreview2(inputPath, outputPath, options = {}) {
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
				const videoStream = metadata.streams.find((s) => s.codec_type === 'video');
				if (!totalDuration || !videoStream) {
					return reject(new Error('Invalid video file or missing duration'));
				}

				const layout = forceLayout || PreviewService.#detectVideoLayout(videoStream);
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

}