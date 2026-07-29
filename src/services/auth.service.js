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
  return prisma.user.findUnique({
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
}

module.exports = { loginOrCreateUser, getProfile };
