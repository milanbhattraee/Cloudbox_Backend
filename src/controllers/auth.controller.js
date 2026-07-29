const { admin } = require("../config/firebase");
const asyncHandler = require("../utils/asyncHandler");
const ApiResponse = require("../utils/apiResponse");
const ApiError = require("../utils/apiError");
const authService = require("../services/auth.service");

/**
 * POST /api/auth/login
 * Verifies the Firebase ID token sent by the Flutter app, then creates
 * the local user record on first login (or refreshes profile fields on
 * subsequent logins).
 */
const login = asyncHandler(async (req, res) => {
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

  const user = await authService.loginOrCreateUser(decoded);

  return ApiResponse.success(res, {
    message: "Login successful",
    data: { user },
  });
});

/**
 * POST /api/auth/logout
 * Firebase sessions are managed client-side; server just acknowledges.
 * Kept as a real endpoint so future revocation logic (e.g. revoking
 * refresh tokens via admin.auth().revokeRefreshTokens) has a home.
 */
const logout = asyncHandler(async (req, res) => {
  await admin.auth().revokeRefreshTokens(req.firebaseUser.uid);
  return ApiResponse.success(res, { message: "Logged out successfully" });
});

/**
 * GET /api/auth/profile
 */
const getProfile = asyncHandler(async (req, res) => {
  const profile = await authService.getProfile(req.user.id);
  if (!profile) throw ApiError.notFound("User not found");
  return ApiResponse.success(res, { message: "Profile fetched", data: { user: profile } });
});

module.exports = { login, logout, getProfile };
