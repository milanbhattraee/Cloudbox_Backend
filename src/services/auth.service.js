const bcrypt = require("bcryptjs");
const { prisma } = require("../config/db");
const env = require("../config/env");
const { generateToken } = require("../utils/jwt");
const ApiError = require("../utils/apiError");
const logger = require("../utils/logger");

/**
 * Register a new user with email and password
 */
async function register({ email, password, fullName }) {
  // Check if user already exists
  const existingUser = await prisma.user.findUnique({
    where: { email },
  });

  if (existingUser) {
    throw ApiError.conflict("An account with this email already exists");
  }

  // Hash password
  const passwordHash = await bcrypt.hash(password, 10);

  // Create user
  const user = await prisma.user.create({
    data: {
      email,
      passwordHash,
      fullName: fullName || null,
      photoUrl: null,
      storageLimit: BigInt(env.defaultStorageLimitGb) * 1024n * 1024n * 1024n,
    },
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

  logger.info(`New user registered: ${email}`);

  // Generate JWT token
  const token = generateToken(user.id);

  return { user, token };
}

/**
 * Login user with email and password
 */
async function login({ email, password }) {
  // Find user by email
  const user = await prisma.user.findUnique({
    where: { email },
    select: {
      id: true,
      email: true,
      fullName: true,
      photoUrl: true,
      passwordHash: true,
      storageUsed: true,
      storageLimit: true,
      createdAt: true,
    },
  });

  if (!user) {
    throw ApiError.unauthorized("Invalid email or password");
  }

  // Verify password
  const isPasswordValid = await bcrypt.compare(password, user.passwordHash);

  if (!isPasswordValid) {
    throw ApiError.unauthorized("Invalid email or password");
  }

  // Remove passwordHash from response
  const { passwordHash, ...userWithoutPassword } = user;

  logger.info(`User logged in: ${email}`);

  // Generate JWT token
  const token = generateToken(user.id);

  return { user: userWithoutPassword, token };
}

/**
 * Get user profile by ID
 */
async function getProfile(userId) {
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

  if (!user) {
    throw ApiError.notFound("User not found");
  }

  return user;
}

module.exports = {
  register,
  login,
  getProfile,
};
