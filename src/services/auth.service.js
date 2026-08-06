const { prisma } = require("../config/db");
const env = require("../config/env");

/**
 * Finds the local user matching the Firebase UID, or creates one on
 * first login. Called from POST /auth/login after the ID token has
 * already been verified by the auth middleware equivalent logic.
 */
async function loginOrCreateUser(decodedToken) {
  const { uid, email, name, picture } = decodedToken;

  const user = await prisma.user.upsert({
    where: { firebaseUid: uid },
    update: {
      // Keep profile info fresh on every login.
      email,
      fullName: name || undefined,
      photoUrl: picture || undefined,
    },
    create: {
      firebaseUid: uid,
      email,
      fullName: name || null,
      photoUrl: picture || null,
      storageLimit: BigInt(env.defaultStorageLimitGb) * 1024n * 1024n * 1024n,
    },
  });

  return user;
}

async function getProfile(userId) {
  // Get user with file statistics
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      fullName: true,
      photoUrl: true,
      storageUsed: true,
      storageLimit: true,
      createdAt: true,
    },
  });

  if (!user) return null;

  // Get file counts by category
  const files = await prisma.file.findMany({
    where: { userId },
    select: {
      mimeType: true,
      size: true,
    },
  });

  // Categorize files
  let imageCount = 0;
  let videoCount = 0;
  let documentCount = 0;
  let audioCount = 0;
  let otherCount = 0;

  files.forEach((file) => {
    const mime = file.mimeType || '';
    if (mime.startsWith('image/')) imageCount++;
    else if (mime.startsWith('video/')) videoCount++;
    else if (mime.startsWith('audio/')) audioCount++;
    else if (
      mime.includes('pdf') ||
      mime.includes('document') ||
      mime.includes('text') ||
      mime.includes('spreadsheet') ||
      mime.includes('presentation')
    ) documentCount++;
    else otherCount++;
  });

  return {
    ...user,
    fileStats: {
      images: imageCount,
      videos: videoCount,
      documents: documentCount,
      audio: audioCount,
      others: otherCount,
      total: files.length,
    },
  };
}

module.exports = { loginOrCreateUser, getProfile };
