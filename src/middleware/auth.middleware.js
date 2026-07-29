const { admin } = require("../config/firebase");
const { prisma } = require("../config/db");
const ApiError = require("../utils/apiError");
const asyncHandler = require("../utils/asyncHandler");

/**
 * Verifies the Firebase ID token sent in the Authorization header
 * (format: "Bearer <token>") and attaches the corresponding local
 * User record to req.user. Does NOT auto-create the user — that only
 * happens in the /auth/login flow — so this guards all "real" routes
 * against unsynced accounts.
 */
const requireAuth = asyncHandler(async (req, res, next) => {
  const header = req.headers.authorization || "";
  const [scheme, token] = header.split(" ");

  if (scheme !== "Bearer" || !token) {
    throw ApiError.unauthorized("Missing or malformed Authorization header");
  }

  let decoded;
  try {
    decoded = await admin.auth().verifyIdToken(token);
  } catch (err) {
    throw ApiError.unauthorized("Invalid or expired authentication token");
  }

  const user = await prisma.user.findUnique({
    where: { firebaseUid: decoded.uid },
  });

  if (!user) {
    throw ApiError.unauthorized(
      "User not found. Please log in again via /api/auth/login."
    );
  }

  req.user = user;
  req.firebaseUser = decoded;
  next();
});

module.exports = { requireAuth };
