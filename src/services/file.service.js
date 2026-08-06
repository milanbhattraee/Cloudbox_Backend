const path = require("path");
const fs = require("fs/promises");
const { prisma } = require("../config/db");
const ApiError = require("../utils/apiError");
const env = require("../config/env");
const storage = require("./storage.service");
const logger = require("../utils/logger");

const normalizeFolderId = (folderId) =>
  !folderId || folderId === "root" ? null : folderId;

async function assertFolderBelongsToUser(userId, folderId) {
  if (!folderId) return;
  const folder = await prisma.folder.findFirst({ where: { id: folderId, userId } });
  if (!folder) throw ApiError.notFound("Target folder not found");
}

async function assertWithinQuota(userId, incomingBytes) {
  if (!userId) {
    throw ApiError.badRequest("User ID is required for quota check");
  }
  if (typeof incomingBytes !== 'number' || incomingBytes < 0) {
    throw ApiError.badRequest("Invalid file size");
  }

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) {
    throw ApiError.notFound("User not found");
  }

  const newTotal = user.storageUsed + BigInt(incomingBytes);
  if (newTotal > user.storageLimit) {
    const usedMB = Number(user.storageUsed) / (1024 * 1024);
    const limitMB = Number(user.storageLimit) / (1024 * 1024);
    const incomingMB = incomingBytes / (1024 * 1024);

    logger.warn(
      `[${userId}] Storage quota exceeded: ` +
      `used=${usedMB.toFixed(2)}MB, ` +
      `limit=${limitMB.toFixed(2)}MB, ` +
      `incoming=${incomingMB.toFixed(2)}MB`
    );

    throw ApiError.payloadTooLarge(
      `Storage limit exceeded. Used: ${usedMB.toFixed(0)}MB of ${limitMB.toFixed(0)}MB. ` +
      `Delete files or upgrade your plan.`
    );
  }
}

/**
 * Uploads the staged temp file to Cloudinary, saves its metadata, and then
 * removes the local upload from the uploads folder so the backend does not
 * keep a duplicate copy on disk.
 */
async function saveUploadedFile(userId, multerFile, folderId, syncMetadata = {}) {
  const normalizedFolderId = normalizeFolderId(folderId);
  let uploadedAsset;

  // Validation
  if (!userId) {
    throw ApiError.badRequest("User ID is required");
  }
  if (!multerFile || !multerFile.path) {
    throw ApiError.badRequest("Invalid file upload");
  }
  if (!multerFile.originalname || multerFile.originalname.trim().length === 0) {
    throw ApiError.badRequest("File name is required");
  }
  if (multerFile.originalname.length > 255) {
    throw ApiError.badRequest("File name is too long (max 255 characters)");
  }

  try {
    await assertFolderBelongsToUser(userId, normalizedFolderId);
    await assertWithinQuota(userId, multerFile.size);

    logger.info(`[${userId}] Uploading file: ${multerFile.originalname} (${multerFile.size} bytes)`);

    uploadedAsset = await storage.persist(multerFile);

    // Clean up local temp file after successful Cloudinary upload
    await fs.unlink(multerFile.path).catch((err) => {
      if (err.code !== "ENOENT") {
        logger.warn(`Failed to delete temp file: ${multerFile.path}`);
      }
    });

    const fileData = {
      originalName: multerFile.originalname.trim(),
      storedName: multerFile.storedName,
      extension: path.extname(multerFile.originalname).replace(".", ""),
      mimeType: multerFile.mimetype,
      size: BigInt(multerFile.size),
      path: uploadedAsset.path,
      publicId: uploadedAsset.publicId,
      category: multerFile.category || "OTHERS",
      folderId: normalizedFolderId,
      uploadedBy: userId,
    };

    // Add sync metadata if provided
    if (syncMetadata.sha256Hash) fileData.sha256Hash = syncMetadata.sha256Hash;
    if (syncMetadata.localPath) fileData.localPath = syncMetadata.localPath;
    if (syncMetadata.modifiedAt) fileData.modifiedAt = new Date(syncMetadata.modifiedAt);
    if (syncMetadata.deviceId) fileData.deviceId = syncMetadata.deviceId;
    if (syncMetadata.syncStatus) fileData.syncStatus = syncMetadata.syncStatus;

    const [file] = await prisma.$transaction([
      prisma.file.create({
        data: fileData,
      }),
      prisma.user.update({
        where: { id: userId },
        data: { storageUsed: { increment: BigInt(multerFile.size) } },
      }),
    ]);

    logger.info(`[${userId}] Successfully saved file: ${file.id}`);
    return file;
  } catch (err) {
    // Comprehensive cleanup on any error
    await storage.cleanupAfterUpload(multerFile, uploadedAsset).catch(() => { });

    if (err instanceof ApiError) {
      throw err;
    }

    logger.error(`File upload error for user ${userId}: ${err.message}`);
    throw err;
  }
}

async function saveUploadedFiles(userId, multerFiles, folderId, syncMetadata = {}) {
  const results = [];
  for (const multerFile of multerFiles) {
    // Sequential on purpose: keeps quota checks accurate across the batch.
    // eslint-disable-next-line no-await-in-loop
    results.push(await saveUploadedFile(userId, multerFile, folderId, syncMetadata));
  }
  return results;
}

async function listFiles(userId, { folderId, search, category, page, limit }) {
  const where = {
    uploadedBy: userId,
    isDeleted: false,
  };

  if (folderId !== undefined) where.folderId = normalizeFolderId(folderId);
  if (category) where.category = category;
  if (search) where.originalName = { contains: search, mode: "insensitive" };

  const [items, total] = await prisma.$transaction([
    prisma.file.findMany({
      where,
      select: {
        id: true,
        originalName: true,
        storedName: true,
        extension: true,
        mimeType: true,
        size: true,
        path: true,
        category: true,
        createdAt: true,
        updatedAt: true,
        folderId: true,
      },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.file.count({ where }),
  ]);

  return {
    items,
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
  };
}

async function getFileById(userId, fileId) {
  const file = await prisma.file.findFirst({
    where: { id: fileId, uploadedBy: userId, isDeleted: false },
  });
  if (!file) throw ApiError.notFound("File not found");
  return file;
}

async function updateFile(userId, fileId, { originalName, folderId }) {
  // Validation
  if (!userId) {
    throw ApiError.badRequest("User ID is required");
  }
  if (!fileId) {
    throw ApiError.badRequest("File ID is required");
  }

  const file = await getFileById(userId, fileId);

  // Validate file name if provided
  if (originalName !== undefined) {
    if (typeof originalName !== 'string' || originalName.trim().length === 0) {
      throw ApiError.badRequest("File name cannot be empty");
    }
    if (originalName.length > 255) {
      throw ApiError.badRequest("File name is too long (max 255 characters)");
    }
  }

  if (folderId !== undefined) {
    await assertFolderBelongsToUser(userId, normalizeFolderId(folderId));
  }

  logger.info(`[${userId}] Updating file ${fileId}`);

  return prisma.file.update({
    where: { id: fileId },
    data: {
      originalName: originalName ? originalName.trim() : file.originalName,
      folderId: folderId === undefined ? file.folderId : normalizeFolderId(folderId),
    },
  });
}

async function deleteFile(userId, fileId) {
  // Validation
  if (!userId) {
    throw ApiError.badRequest("User ID is required");
  }
  if (!fileId) {
    throw ApiError.badRequest("File ID is required");
  }

  const file = await getFileById(userId, fileId);

  logger.info(`[${userId}] Deleting file ${fileId}: ${file.originalName}`);

  await prisma.$transaction([
    prisma.file.delete({ where: { id: fileId } }),
    prisma.user.update({
      where: { id: userId },
      data: { storageUsed: { decrement: file.size } },
    }),
  ]);

  // Clean up from Cloudinary (non-blocking, failure is logged but not thrown)
  if (file.publicId) {
    await storage.remove(file.publicId);
  } else {
    // Fallback for older files stored locally
    await fs.unlink(path.join(env.uploadRoot, file.path)).catch((err) => {
      if (err.code !== "ENOENT") {
        logger.warn(`Failed to delete local file: ${file.path}`);
      }
    });
  }

  logger.info(`[${userId}] Successfully deleted file ${fileId}`);
  return { id: fileId };
}

module.exports = {
  saveUploadedFile,
  saveUploadedFiles,
  listFiles,
  getFileById,
  updateFile,
  deleteFile,
};
