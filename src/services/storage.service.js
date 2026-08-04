const fs = require("fs/promises");
const path = require("path");
const { v2: cloudinary } = require("cloudinary");
const env = require("../config/env");
const logger = require("../utils/logger");

cloudinary.config({
	cloud_name: env.cloudinary.cloudName,
	api_key: env.cloudinary.apiKey,
	api_secret: env.cloudinary.apiSecret,
	secure: true,
});

function normalizeAssetPath(filePath) {
	return filePath.replace(/\\/g, "/");
}

async function persist(multerFile) {
	const result = await cloudinary.uploader.upload(normalizeAssetPath(multerFile.path), {
		resource_type: "raw",
		folder: env.cloudinary.folder,
		public_id: path.parse(multerFile.storedName).name,
		overwrite: false,
	});

	return {
		path: result.secure_url,
		publicId: result.public_id,
		resourceType: result.resource_type || "raw",
	};
}

async function removeLocalTempFile(filePath) {
	if (!filePath) return;
	try {
		await fs.unlink(filePath);
	} catch (err) {
		if (err.code !== "ENOENT") {
			logger.error(`Failed to delete temp upload file: ${filePath} - ${err.message}`);
			throw err;
		}
	}
}

async function remove(publicId) {
	try {
		await cloudinary.uploader.destroy(publicId, { resource_type: "raw" });
	} catch (err) {
		logger.error(`Failed to delete Cloudinary asset: ${publicId} - ${err.message}`);
		throw err;
	}
}

async function cleanupAfterUpload(multerFile, uploadedAsset) {
	await removeLocalTempFile(multerFile?.path);
	if (uploadedAsset?.publicId) {
		await remove(uploadedAsset.publicId).catch(() => {});
	}
}

module.exports = { persist, remove, cleanupAfterUpload };
