import path from "path";

/**
 *
 * @param {string} userLocation
 * @return {string}
 */
export function getCdnPathForUser(userLocation){
	return path.join(userLocation, process.env.CDN_FOLDER_NAME);
}

/**
 *
 * @param {string} userLocation
 * @param {string} fileId
 * @returns {string}
 */
export function getFilePathFromFileId(userLocation, fileId) {
	const cdnPathUser = getCdnPathForUser(userLocation);
	return path.join(cdnPathUser, `./files`, fileId).replaceAll('\\', '/');
}

