const path = require("path");
const { prisma } = require("../config/db");
const ApiError = require("../utils/apiError");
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
 * Persists a file to storage (local disk or S3/MinIO, whichever driver is
 * configured), saves its metadata, and increments the user's storage
 * usage. If any step fails, whatever was already written to storage is
 * cleaned up.
 *
 * For the local driver, Multer's diskStorage has already written the
 * bytes by the time this runs, so `storage.persist()` is a no-op. For the
 * S3 driver, Multer buffered the file in memory and `storage.persist()`
 * performs the actual upload here - only after quota/folder checks pass,
 * so a doomed upload never touches the bucket.
 */
async function saveUploadedFile(userId, multerFile, folderId) {
  const normalizedFolderId = normalizeFolderId(folderId);
  const storageKey = multerFile.storageKey;

  try {
    await assertFolderBelongsToUser(userId, normalizedFolderId);
    await assertWithinQuota(userId, multerFile.size);
    await storage.persist(multerFile);

    const [file] = await prisma.$transaction([
      prisma.file.create({
        data: {
          originalName: multerFile.originalname,
          storedName: multerFile.storedName,
          extension: path.extname(multerFile.originalname).replace(".", ""),
          mimeType: multerFile.mimetype,
          size: BigInt(multerFile.size),
          path: storageKey,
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
    // Roll back whatever made it into storage before the failure.
    await storage.remove(storageKey).catch(() => {});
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

  await storage.remove(file.path);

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
