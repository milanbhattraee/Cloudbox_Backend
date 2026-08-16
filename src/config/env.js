const path = require("path");
require("dotenv").config();

const required = ["DATABASE_URL", "CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET"];

const missing = required.filter((key) => !process.env[key]);
if (missing.length > 0) {
  // eslint-disable-next-line no-console
  console.error(`Missing required environment variables: ${missing.join(", ")}`);
  process.exit(1);
}

module.exports = {
  nodeEnv: process.env.NODE_ENV || "development",
  port: parseInt(process.env.PORT, 10) || 5000,
  apiPrefix: process.env.API_PREFIX || "/api",
  clientOrigin: process.env.CLIENT_ORIGIN || "*",
  uploadDir: process.env.UPLOAD_DIR || "uploads",
  // Absolute path used only by the local upload staging folder.
  uploadRoot: path.resolve(process.cwd(), process.env.UPLOAD_DIR || "uploads"),
  maxFileSizeMb: parseInt(process.env.MAX_FILE_SIZE_MB, 10) || 100,
  defaultStorageLimitGb: parseInt(process.env.DEFAULT_STORAGE_LIMIT_GB, 10) || 20,
  jwtSecret: process.env.JWT_SECRET || "your-super-secret-jwt-key-change-in-production",
  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME,
    apiKey: process.env.CLOUDINARY_API_KEY,
    apiSecret: process.env.CLOUDINARY_API_SECRET,
    folder: process.env.CLOUDINARY_FOLDER || "cloudbox",
  },
  rateLimit: {
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS, 10) || 15 * 60 * 1000,
    max: parseInt(process.env.RATE_LIMIT_MAX, 10) || 300,
  },
};
