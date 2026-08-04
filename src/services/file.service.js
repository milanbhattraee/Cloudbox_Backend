const path = require("path");
const fs = require("fs/promises");
const { prisma } = require("../config/db");
const ApiError = require("../utils/apiError");
const env = require("../config/env");
const storage = require("./storage.service");

const normalizeFolderId = (folderId) =>
  !folderId || folderId === "root" ? null : folderId;

async function assertFolderBelongsToUser(userId, folderId) {
  if (!folderId) return;
  const folder = await prisma.folder.findFirst({ where: { id: folderId, userId } });
  if (!folder) throw ApiError.notFound("Target folder not found");
}

async function assertWithinQuota(userId, incomingBytes) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (user.storageUsed + BigInt(incomingBytes) > user.storageLimit) {
    throw ApiError.payloadTooLarge("Storage limit exceeded. Delete files or upgrade your plan.");
  }
}

/**
 * Uploads the staged temp file to Cloudinary, saves its metadata, and then
 * removes the local upload from the uploads folder so the backend does not
 * keep a duplicate copy on disk.
 */
async function saveUploadedFile(userId, multerFile, folderId) {
  const normalizedFolderId = normalizeFolderId(folderId);
  let uploadedAsset;

  try {
    await assertFolderBelongsToUser(userId, normalizedFolderId);
    await assertWithinQuota(userId, multerFile.size);
    uploadedAsset = await storage.persist(multerFile);
    await fs.unlink(multerFile.path).catch((err) => {
      if (err.code !== "ENOENT") throw err;
    });

    const [file] = await prisma.$transaction([
      prisma.file.create({
        data: {
          originalName: multerFile.originalname,
          storedName: multerFile.storedName,
          extension: path.extname(multerFile.originalname).replace(".", ""),
          mimeType: multerFile.mimetype,
          size: BigInt(multerFile.size),
          path: uploadedAsset.path,
          publicId: uploadedAsset.publicId,
          category: multerFile.category || "OTHERS",
          folderId: normalizedFolderId,
          uploadedBy: userId,
        },
      }),
      prisma.user.update({
        where: { id: userId },
        data: { storageUsed: { increment: BigInt(multerFile.size) } },
      }),
    ]);

    return file;
  } catch (err) {
    await storage.cleanupAfterUpload(multerFile, uploadedAsset).catch(() => {});
    throw err;
  }
}

async function saveUploadedFiles(userId, multerFiles, folderId) {
  const results = [];
  for (const multerFile of multerFiles) {
    // Sequential on purpose: keeps quota checks accurate across the batch.
    // eslint-disable-next-line no-await-in-loop
    results.push(await saveUploadedFile(userId, multerFile, folderId));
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
  const file = await getFileById(userId, fileId);

  if (folderId !== undefined) {
    await assertFolderBelongsToUser(userId, normalizeFolderId(folderId));
  }

  return prisma.file.update({
    where: { id: fileId },
    data: {
      originalName: originalName ?? file.originalName,
      folderId: folderId === undefined ? file.folderId : normalizeFolderId(folderId),
    },
  });
}

async function deleteFile(userId, fileId) {
  const file = await getFileById(userId, fileId);

  await prisma.$transaction([
    prisma.file.delete({ where: { id: fileId } }),
    prisma.user.update({
      where: { id: userId },
      data: { storageUsed: { decrement: file.size } },
    }),
  ]);

  if (file.publicId) {
    await storage.remove(file.publicId);
  } else {
    await fs.unlink(path.join(env.uploadRoot, file.path)).catch((err) => {
      if (err.code !== "ENOENT") throw err;
    });
  }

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
