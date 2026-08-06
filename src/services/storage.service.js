const fs = require("fs/promises");
const path = require("path");
const { v2: cloudinary } = require("cloudinary");
const env = require("../config/env");
const logger = require("../utils/logger");
const ApiError = require("../utils/apiError");

// Configure Cloudinary with validation
try {
	if (!env.cloudinary.cloudName || !env.cloudinary.apiKey || !env.cloudinary.apiSecret) {
		logger.error("Cloudinary credentials are missing! Check your .env file.");
		throw new Error("Cloudinary configuration incomplete");
	}

	cloudinary.config({
		cloud_name: env.cloudinary.cloudName,
		api_key: env.cloudinary.apiKey,
		api_secret: env.cloudinary.apiSecret,
		secure: true,
	});

	logger.info(`Cloudinary configured successfully for cloud: ${env.cloudinary.cloudName}`);
} catch (error) {
	logger.error(`Failed to configure Cloudinary: ${error.message}`);
	// Don't throw - let app start but log the error
}

function normalizeAssetPath(filePath) {
	return filePath.replace(/\\/g, "/");
}

/**
 * Validates Cloudinary connection by pinging the API
 */
async function validateCloudinaryConnection() {
	try {
		await cloudinary.api.ping();
		logger.info("Cloudinary connection validated successfully");
		return true;
	} catch (error) {
		logger.error(`Cloudinary connection validation failed: ${error.message}`);
		return false;
	}
}

async function persist(multerFile) {
	try {
		// Validate file exists before attempting upload
		try {
			await fs.access(multerFile.path);
		} catch (error) {
			logger.error(`File not found for upload: ${multerFile.path}`);
			throw ApiError.badRequest("Upload file not found or inaccessible");
		}

		const normalizedPath = normalizeAssetPath(multerFile.path);
		logger.info(`Uploading to Cloudinary: ${multerFile.originalname} (${multerFile.size} bytes)`);

		const result = await cloudinary.uploader.upload(normalizedPath, {
			resource_type: "raw",
			folder: env.cloudinary.folder,
			public_id: path.parse(multerFile.storedName).name,
			overwrite: false,
			use_filename: true,
			unique_filename: true,
			chunk_size: 6000000, // 6MB chunks for reliable uploads of large files
		});

		logger.info(`Successfully uploaded to Cloudinary: ${result.public_id}`);

		return {
			path: result.secure_url,
			publicId: result.public_id,
			resourceType: result.resource_type || "raw",
			bytes: result.bytes,
		};
	} catch (error) {
		// Enhanced error handling for Cloudinary-specific errors
		if (error.http_code) {
			logger.error(`Cloudinary upload failed [${error.http_code}]: ${error.message}`);
			switch (error.http_code) {
				case 401:
					throw ApiError.internal("Cloud storage authentication failed. Contact support.");
				case 403:
					throw ApiError.internal("Cloud storage access denied. Contact support.");
				case 420:
					throw ApiError.payloadTooLarge("Rate limit exceeded. Please try again later.");
				case 500:
					throw ApiError.internal("Cloud storage service error. Please try again later.");
				default:
					throw ApiError.internal(`Cloud storage error: ${error.message}`);
			}
		}

		logger.error(`Storage service error: ${error.message}`);
		throw error;
	}
}

async function removeLocalTempFile(filePath) {
	if (!filePath) return;
	try {
		await fs.unlink(filePath);
		logger.debug(`Removed temp file: ${filePath}`);
	} catch (err) {
		if (err.code !== "ENOENT") {
			logger.error(`Failed to delete temp upload file: ${filePath} - ${err.message}`);
			// Don't throw - this is cleanup, shouldn't fail the main operation
		}
	}
}

async function remove(publicId) {
	if (!publicId) {
		logger.warn("Attempted to remove asset with empty publicId");
		return;
	}

	try {
		logger.info(`Deleting from Cloudinary: ${publicId}`);
		const result = await cloudinary.uploader.destroy(publicId, {
			resource_type: "raw",
			invalidate: true, // Invalidate CDN cache
		});

		if (result.result === "ok") {
			logger.info(`Successfully deleted from Cloudinary: ${publicId}`);
		} else if (result.result === "not found") {
			logger.warn(`Cloudinary asset not found (already deleted?): ${publicId}`);
		} else {
			logger.warn(`Unexpected Cloudinary delete result for ${publicId}: ${result.result}`);
		}
	} catch (err) {
		logger.error(`Failed to delete Cloudinary asset: ${publicId} - ${err.message}`);
		// Don't throw - file deletion should continue even if cloud cleanup fails
	}
}

async function cleanupAfterUpload(multerFile, uploadedAsset) {
	await removeLocalTempFile(multerFile?.path);
	if (uploadedAsset?.publicId) {
		await remove(uploadedAsset.publicId).catch((err) => {
			logger.error(`Cleanup failed for ${uploadedAsset.publicId}: ${err.message}`);
		});
	}
}

/**
 * Gets information about a Cloudinary asset
 */
async function getAssetInfo(publicId) {
	try {
		const result = await cloudinary.api.resource(publicId, {
			resource_type: "raw",
		});
		return result;
	} catch (error) {
		logger.error(`Failed to get Cloudinary asset info for ${publicId}: ${error.message}`);
		return null;
	}
}

/**
 * Generates a temporary download URL for a private Cloudinary asset
 */
function generateDownloadUrl(publicId, options = {}) {
	try {
		return cloudinary.url(publicId, {
			resource_type: "raw",
			secure: true,
			sign_url: true,
			type: "authenticated",
			...options,
		});
	} catch (error) {
		logger.error(`Failed to generate download URL for ${publicId}: ${error.message}`);
		return null;
	}
}

module.exports = {
	persist,
	remove,
	cleanupAfterUpload,
	validateCloudinaryConnection,
	getAssetInfo,
	generateDownloadUrl,
};
