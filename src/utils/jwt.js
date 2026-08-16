const jwt = require("jsonwebtoken");
const env = require("../config/env");

// JWT secret from environment (generate a strong random secret in production)
const JWT_SECRET = env.jwtSecret || "your-super-secret-jwt-key-change-in-production";
const JWT_EXPIRES_IN = "30d"; // 30 days

/**
 * Generate JWT token for user
 */
function generateToken(userId) {
	return jwt.sign({ userId }, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
}

/**
 * Verify JWT token and return decoded payload
 */
function verifyToken(token) {
	try {
		return jwt.verify(token, JWT_SECRET);
	} catch (error) {
		throw new Error("Invalid or expired token");
	}
}

module.exports = {
	generateToken,
	verifyToken,
};
