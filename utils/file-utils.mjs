import crypto from "node:crypto";
import stream from "node:stream";
import fs from "node:fs";
import path from "node:path";
import VideoUtils from "./video-utils.mjs";

/**
 * @typedef {{ type: ?EFileType, isPlaybackMedia: ?boolean, videoLengthSeconds: ?number, sizeBytes: ?number, isVrVideo: ?boolean, hash: ?string }} FileMetadata
 */

/**
 * @typedef {'type'|'isPlaybackMedia'|'videoLengthSeconds'|'sizeBytes'|'isVrVideo'|'hash'} EFileMetadataField
 */

/**
 * @typedef {'image'|'video'|'video-stream'|'unknown'} EFileType
 */


export default class FileUtils {



	/**
	 *
	 * @param {string} filePath
	 * @param {string} algorithm
	 * @return {Promise<Hash>}
	 */
	static async #getFileHash(filePath, algorithm = 'sha256') {
		const hash = crypto.createHash(algorithm);
		await stream.promises.pipeline(fs.createReadStream(filePath), hash);
		return hash;
	}


	/**
	 *
	 * @param {string} filePath
	 * @return {Promise<string>}
	 */
	static async getHash(filePath){
		return (await FileUtils.#getFileHash(filePath, 'sha256')).digest('hex')
	}



	/**
	 *
	 * @param {string} extension
	 * @return {EFileType}
	 */
	static getType(extension) {
		if (/^\.(svg|png|jpg|jpeg|gif|webp|avif|avif-sequence)$/i.test(extension))
			return 'image';
		if (/^\.(mp4|mpeg|mpg|mov|wmv|flv|avi|webm)$/i.test(extension))
			return 'video';
		if (/^\.(mpd|m3u8)$/i.test(extension))
			return 'video-stream';
		return 'unknown';
	}



	/**
	 *
	 * @type {Set<EFileMetadataField>}
	 */
	static ALL_FILE_METADATA_FIELDS = new Set(['type','isPlaybackMedia','videoLengthSeconds','sizeBytes','isVrVideo','hash']);



	/**
	 *
	 * @param {string} filePath
	 * @param {?Set<EFileMetadataField>} fields
	 * @param {import('@potentii/logger-js-pino').Logger} [logger]
	 * @return {Promise<FileMetadata>}
	 */
	static async getFileMetadata(filePath, fields, logger) {
		if(!fields || fields.size === 0){
			return {
				type: undefined,
				isPlaybackMedia: undefined,
				videoLengthSeconds: undefined,
				sizeBytes: undefined,
				isVrVideo: undefined,
				hash: undefined,
			}
		}

		let type = undefined;
		let isPlaybackMedia = undefined;
		let sizeBytes = undefined;
		let videoLengthSeconds = undefined;
		let isVrVideo = undefined;
		let hash = undefined;

		if(fields.has('type') || fields.has('isPlaybackMedia') || fields.has('videoLengthSeconds') || fields.has('sizeBytes') || fields.has('isVrVideo')){
			type = FileUtils.getType(path.extname(filePath));
			logger?.set({type: type});

			if(fields.has('isPlaybackMedia') || fields.has('videoLengthSeconds') || fields.has('sizeBytes') || fields.has('isVrVideo')){
				isPlaybackMedia = type === 'video' || type === 'video-stream';
				logger?.set({isPlaybackMedia: isPlaybackMedia});


				if(fields.has('videoLengthSeconds') || fields.has('sizeBytes') || fields.has('isVrVideo')){
					let isVrVideo = false;
					if (isPlaybackMedia) {
						const probeMetadata = await VideoUtils.probe(filePath);
						logger?.set({probeMetadata: probeMetadata});

						if (fields.has('sizeBytes')) {
							sizeBytes = VideoUtils.getVideoSizeFromMetadata(probeMetadata);
							logger?.set({sizeBytes: sizeBytes});
						}
						if (fields.has('isVrVideo')) {
							isVrVideo = VideoUtils.hasVrMetadata(probeMetadata);
							logger?.set({isVrVideo: isVrVideo});
						}
						if (fields.has('videoLengthSeconds')){
							videoLengthSeconds = VideoUtils.getVideoDurationInSecondsFromMetadata(probeMetadata);
							logger?.set({videoLengthSeconds: videoLengthSeconds});
						}
					}


					if (fields.has('sizeBytes')) {
						if (!sizeBytes) {
							const stat = await fs.promises.stat(filePath);
							sizeBytes = stat.size;
							logger?.set({sizeBytes: sizeBytes});
						}
					}
				}

			}
		}



		if(fields.has('hash')){
			hash = await FileUtils.getHash(filePath);
			logger?.set({hash: hash});
		}



		return {
			type: fields.has('type') ? type : undefined,
			isPlaybackMedia: fields.has('isPlaybackMedia') ? isPlaybackMedia : undefined,
			videoLengthSeconds: fields.has('videoLengthSeconds') ? (videoLengthSeconds ? Number(videoLengthSeconds) : undefined) : undefined,
			sizeBytes: fields.has('sizeBytes') ? (sizeBytes ? Number(sizeBytes) : undefined) : undefined,
			isVrVideo: fields.has('isVrVideo') ? isVrVideo : undefined,
			hash: fields.has('hash') ? hash : undefined,
		};
	}



}