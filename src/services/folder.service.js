const { prisma } = require("../config/db");
const ApiError = require("../utils/apiError");
const fs = require("fs/promises");
const path = require("path");
const env = require("../config/env");
const storage = require("./storage.service");

const normalizeParentId = (parentFolderId) =>
  !parentFolderId || parentFolderId === "root" ? null : parentFolderId;

async function assertParentBelongsToUser(userId, parentFolderId) {
  if (!parentFolderId) return;
  const parent = await prisma.folder.findFirst({
    where: { id: parentFolderId, userId },
  });
  if (!parent) throw ApiError.notFound("Parent folder not found");
}

/** Prevents moving a folder into itself or one of its own descendants. */
async function assertNoCycle(userId, folderId, targetParentId) {
  if (!targetParentId) return;
  if (folderId === targetParentId) {
    throw ApiError.badRequest("A folder cannot be its own parent");
  }
  let currentId = targetParentId;
  const visited = new Set();
  while (currentId) {
    if (currentId === folderId) {
      throw ApiError.badRequest("Cannot move a folder into one of its own subfolders");
    }
    if (visited.has(currentId)) break;
    visited.add(currentId);
    const current = await prisma.folder.findFirst({
      where: { id: currentId, userId },
      select: { parentFolderId: true },
    });
    currentId = current?.parentFolderId || null;
  }
}

async function createFolder(userId, { name, parentFolderId }) {
  const normalizedParentId = normalizeParentId(parentFolderId);
  await assertParentBelongsToUser(userId, normalizedParentId);

  const existing = await prisma.folder.findFirst({
    where: { userId, parentFolderId: normalizedParentId, name },
  });
  if (existing) {
    throw ApiError.conflict(`A folder named "${name}" already exists here`);
  }

  return prisma.folder.create({
    data: { name, parentFolderId: normalizedParentId, userId },
  });
}

async function listFolders(userId, { parentFolderId }) {
  const normalizedParentId = normalizeParentId(parentFolderId);
  return prisma.folder.findMany({
    where: { userId, parentFolderId: normalizedParentId },
    orderBy: { name: "asc" },
    include: {
      _count: { select: { subFolders: true, files: true } },
    },
  });
}

async function getFolderById(userId, folderId) {
  const folder = await prisma.folder.findFirst({
    where: { id: folderId, userId },
    include: {
      _count: { select: { subFolders: true, files: true } },
    },
  });
  if (!folder) throw ApiError.notFound("Folder not found");
  return folder;
}

async function updateFolder(userId, folderId, { name, parentFolderId }) {
  const folder = await prisma.folder.findFirst({ where: { id: folderId, userId } });
  if (!folder) throw ApiError.notFound("Folder not found");

  const nextParentId =
    parentFolderId === undefined ? folder.parentFolderId : normalizeParentId(parentFolderId);

  if (parentFolderId !== undefined) {
    await assertParentBelongsToUser(userId, nextParentId);
    await assertNoCycle(userId, folderId, nextParentId);
  }

  const nextName = name ?? folder.name;

  if (nextName !== folder.name || nextParentId !== folder.parentFolderId) {
    const duplicate = await prisma.folder.findFirst({
      where: {
        userId,
        parentFolderId: nextParentId,
        name: nextName,
        NOT: { id: folderId },
      },
    });
    if (duplicate) {
      throw ApiError.conflict(`A folder named "${nextName}" already exists here`);
    }
  }

  return prisma.folder.update({
    where: { id: folderId },
    data: { name: nextName, parentFolderId: nextParentId },
  });
}

/** Recursively collects every file under a folder (including nested subfolders). */
async function collectDescendantFiles(userId, folderId, acc = []) {
  const files = await prisma.file.findMany({ where: { folderId, uploadedBy: userId } });
  acc.push(...files);
  const subFolders = await prisma.folder.findMany({ where: { parentFolderId: folderId, userId } });
  for (const sub of subFolders) {
    await collectDescendantFiles(userId, sub.id, acc);
  }
  return acc;
}

async function deleteFolder(userId, folderId) {
  const folder = await prisma.folder.findFirst({ where: { id: folderId, userId } });
  if (!folder) throw ApiError.notFound("Folder not found");

  const filesToDelete = await collectDescendantFiles(userId, folderId);
  const totalSize = filesToDelete.reduce((sum, f) => sum + f.size, 0n);

  // DB cascade (onDelete: Cascade on Folder->Folder and Folder->File) removes
  // all subfolders and file rows in one statement.
  await prisma.$transaction([
    prisma.folder.delete({ where: { id: folderId } }),
    prisma.user.update({
      where: { id: userId },
      data: { storageUsed: { decrement: totalSize } },
    }),
  ]);

  // Best-effort cleanup of the actual stored files after the DB commit succeeds.
  await Promise.all(
    filesToDelete.map(async (file) => {
      if (file.publicId) {
        await storage.remove(file.publicId);
        return;
      }

      await fs.unlink(path.join(env.uploadRoot, file.path)).catch((err) => {
        if (err.code !== "ENOENT") throw err;
      });
    })
  );

  return { deletedFiles: filesToDelete.length };
}

module.exports = {
  createFolder,
  listFolders,
  getFolderById,
  updateFolder,
  deleteFolder,
};
