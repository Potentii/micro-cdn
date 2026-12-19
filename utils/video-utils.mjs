import ffmpeg from 'fluent-ffmpeg';

export default class VideoUtils {


	/**
	 * @typedef {Object} FFProbeFormat
	 * @property {string} [filename]
	 * @property {number} [nb_streams]
	 * @property {string} [format_name]
	 * @property {string} [format_long_name]
	 * @property {number|string} [start_time]
	 * @property {number|string} [duration]
	 * @property {number|string} [size]
	 * @property {number|string} [bit_rate]
	 * @property {number} [probe_score]
	 * @property {Record<string, string>} [tags]
	 */

	/**
	 * @typedef {Object} FFProbeStream
	 * @property {number} [index]
	 * @property {string} [codec_name]
	 * @property {string} [codec_long_name]
	 * @property {string} [profile]
	 * @property {'video'|'audio'|'subtitle'|'data'|'attachment'|string} [codec_type]
	 * @property {string} [codec_tag_string]
	 * @property {string} [codec_tag]
	 * @property {number} [width]
	 * @property {number} [height]
	 * @property {number} [coded_width]
	 * @property {number} [coded_height]
	 * @property {string} [sample_aspect_ratio]
	 * @property {string} [display_aspect_ratio]
	 * @property {string} [pix_fmt]
	 * @property {number} [level]
	 * @property {string} [color_range]
	 * @property {string} [color_space]
	 * @property {string} [color_transfer]
	 * @property {string} [color_primaries]
	 * @property {string} [chroma_location]
	 * @property {string} [field_order]
	 * @property {string} [r_frame_rate]
	 * @property {string} [avg_frame_rate]
	 * @property {string} [time_base]
	 * @property {number|string} [start_time]
	 * @property {number|string} [duration]
	 * @property {number|string} [bit_rate]
	 * @property {number|string} [nb_frames]
	 * @property {Record<string, number>} [disposition]
	 * @property {Record<string, string>} [tags]
	 * @property {Array<Record<string, unknown>>} [side_data_list]
	 */

	/**
	 * @typedef {Object} FFProbeMetadata
	 * @property {FFProbeFormat} format
	 * @property {FFProbeStream[]} streams
	 * @property {Array<Record<string, unknown>>} [chapters]
	 */

	/**
	 * Returns the duration of a video file in seconds.
	 *
	 * @param {string} filePath
	 * @returns {Promise<FFProbeMetadata>}
	 */
	static async probe(filePath) {
		return new Promise((resolve, reject) => {
			ffmpeg.ffprobe(filePath, (err, metadata) => err ? reject(err) : resolve(metadata));
		});
	}


	/**
	 *
	 * @param {FFProbeMetadata} metadata
	 * @return {boolean}
	 */
	static hasVrMetadata(metadata) {
		const layout = VideoUtils.detectVideoLayoutFromMetadata(metadata);
		return layout && layout !== 'FLAT';


		// const text = JSON.stringify({
		// 	formatTags: metadata.format?.tags,
		// 	streams: metadata.streams?.map((stream) => ({
		// 		tags: stream.tags,
		// 		sideData: stream.side_data_list,
		// 	})),
		// }).toLowerCase();
		//
		// return [
		// 	'spherical',
		// 	'equirectangular',
		// 	'spherical video',
		// 	'stereo_mode',
		// 	'stereo mode',
		// 	'projection',
		// ].some((keyword) => text.includes(keyword));
	}

	/**
	 *
	 * @param {FFProbeMetadata} metadata
	 * @return {number}
	 */
	static getVideoDurationInSecondsFromMetadata(metadata){
		return Number(metadata.format?.duration ?? 0);
	}

	/**
	 *
	 * @param {FFProbeMetadata} metadata
	 * @return {?number}
	 */
	static getVideoSizeFromMetadata(metadata){
		return metadata?.format?.size ? Number(metadata?.format?.size) : undefined;
	}





	/**
	 *
	 * @param {FFProbeMetadata} metadata
	 * @return {?FFProbeStream}
	 */
	static getVideoStreamFromMetadata(metadata){
		return metadata?.streams?.find?.((s) => s.codec_type === 'video');
	}

	/**
	 * Detects whether a video is Flat or a VR format using stream metadata and dimensions.
	 * @param {FFProbeMetadata} metadata
	 * @returns {?EVideoLayout}
	 */
	static detectVideoLayoutFromMetadata(metadata) {
		const videoStream = VideoUtils.getVideoStreamFromMetadata(metadata);
		if(!videoStream)
			return null;
		return VideoUtils.detectVideoLayoutFromStream(videoStream);
	}



	/**
	 * @typedef { 'FLAT' | 'SBS_180' | 'OU_360' | 'MONO_360' | 'SBS_FISHEYE' } EVideoLayout
	 */


	/**
	 * Detects whether a video is Flat or a VR format using stream metadata and dimensions.
	 * @param {FFProbeStream} videoStream - Video stream object from ffprobe
	 * @returns {EVideoLayout}
	 */
	static detectVideoLayoutFromStream(videoStream) {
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



}