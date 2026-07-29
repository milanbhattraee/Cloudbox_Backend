const path = require("path");
require("dotenv").config();

const storageDriver = (process.env.STORAGE_DRIVER || "local").toLowerCase();
if (!["local", "s3"].includes(storageDriver)) {
  // eslint-disable-next-line no-console
  console.error(`Invalid STORAGE_DRIVER "${storageDriver}". Use "local" or "s3".`);
  process.exit(1);
}

const required = ["DATABASE_URL"];
if (storageDriver === "s3") {
  required.push("S3_BUCKET");
}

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
  // Absolute path used only by the local storage driver.
  uploadRoot: path.resolve(process.cwd(), process.env.UPLOAD_DIR || "uploads"),
  maxFileSizeMb: parseInt(process.env.MAX_FILE_SIZE_MB, 10) || 100,
  defaultStorageLimitGb: parseInt(process.env.DEFAULT_STORAGE_LIMIT_GB, 10) || 20,
  // "local" (disk, default) or "s3" (AWS S3 or any S3-compatible service like MinIO).
  storageDriver,
  s3: {
    bucket: process.env.S3_BUCKET,
    region: process.env.S3_REGION || "us-east-1",
    // Set for MinIO / DigitalOcean Spaces / other S3-compatible endpoints.
    // Leave unset for real AWS S3.
    endpoint: process.env.S3_ENDPOINT || undefined,
    // MinIO and most non-AWS endpoints require path-style URLs.
    forcePathStyle: (process.env.S3_FORCE_PATH_STYLE || "false").toLowerCase() === "true",
    accessKeyId: process.env.S3_ACCESS_KEY_ID,
    secretAccessKey: process.env.S3_SECRET_ACCESS_KEY,
    // Seconds a presigned download URL stays valid for.
    signedUrlExpirySeconds: parseInt(process.env.S3_SIGNED_URL_EXPIRY_SECONDS, 10) || 300,
  },
  rateLimit: {
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS, 10) || 15 * 60 * 1000,
    max: parseInt(process.env.RATE_LIMIT_MAX, 10) || 300,
  },
};
