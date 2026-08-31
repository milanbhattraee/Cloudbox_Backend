const authService = require("../services/auth.service");
const asyncHandler = require("../utils/asyncHandler");
const ApiResponse = require("../utils/apiResponse");
const ApiError = require("../utils/apiError");

/**
 * POST /api/auth/register
 * Register a new user with email and password
 */
const register = asyncHandler(async (req, res) => {
  const { email, password, fullName } = req.body;

  // Validation
  if (!email || !password) {
    throw ApiError.badRequest("Email and password are required");
  }

  if (password.length < 6) {
    throw ApiError.badRequest("Password must be at least 6 characters");
  }

  const result = await authService.register({ email, password, fullName });

  return ApiResponse.created(res, { data: result, message: "User registered successfully" });
});

/**
 * POST /api/auth/login
 * Login with email and password
 */
const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  // Validation
  if (!email || !password) {
    throw ApiError.badRequest("Email and password are required");
  }

  const result = await authService.login({ email, password });

  return ApiResponse.success(res, { data: result, message: "Login successful" });
});

/**
 * GET /api/auth/profile
 * Get current user profile
 */
const getProfile = asyncHandler(async (req, res) => {
  const user = await authService.getProfile(req.user.id);
  return ApiResponse.success(res, { data: { user } });
});

/**
 * POST /api/auth/logout
 * Logout (token-based auth doesn't require server-side logout)
 */
const logout = asyncHandler(async (req, res) => {
  // With JWT, logout is handled client-side by removing the token
  // This endpoint exists for consistency and future enhancement (e.g., token blacklist)
  return ApiResponse.success(res, { message: "Logged out successfully" });
});

/**
 * POST /api/auth/forgot-password
 * Request password reset (placeholder for now)
 */
const forgotPassword = asyncHandler(async (req, res) => {
  const { email } = req.body;

  if (!email) {
    throw ApiError.badRequest("Email is required");
  }

  // TODO: Implement password reset email functionality
  // For now, just return success
  return ApiResponse.success(res, {
    message: "If an account exists with that email, a password reset link has been sent",
  });
});

module.exports = {
  register,
  login,
  getProfile,
  logout,
  forgotPassword,
};
