const multer = require("multer");
const path = require("path");
const fs = require("fs");
const { v4: uuidv4 } = require("uuid");
const env = require("../config/env");
const ApiError = require("../utils/apiError");
const { resolveCategory, CATEGORY_FOLDER_MAP } = require("../utils/constants");

const uploadRoot = env.uploadRoot;
const isS3 = env.storageDriver === "s3";

// Local disk driver needs the category folders to exist up front; the S3
// driver doesn't touch the filesystem at all.
if (!isS3) {
  Object.values(CATEGORY_FOLDER_MAP).forEach((dir) => {
    fs.mkdirSync(path.join(uploadRoot, dir), { recursive: true });
  });
  fs.mkdirSync(path.join(uploadRoot, "temp"), { recursive: true });
}

// Block obviously dangerous extensions regardless of declared MIME type.
const BLOCKED_EXTENSIONS = new Set([
  ".exe", ".bat", ".cmd", ".sh", ".msi", ".dll", ".com", ".scr", ".ps1",
]);

/**
 * Runs before the storage engine touches the file. Resolves the category
 * and a stable storage key ("images/<uuid>.<ext>") once, up front, so both
 * the disk engine (local) and the memory engine (S3) - and the service
 * layer that persists to S3 afterwards - all agree on where the file lives.
 */
function fileFilter(req, file, cb) {
  const ext = path.extname(file.originalname).toLowerCase();
  if (BLOCKED_EXTENSIONS.has(ext)) {
    return cb(ApiError.unsupportedMediaType(`File type "${ext}" is not allowed`));
  }

  const category = resolveCategory(file.mimetype);
  const folder = CATEGORY_FOLDER_MAP[category] || CATEGORY_FOLDER_MAP.OTHERS;
  const storedName = `${uuidv4()}${ext}`;

  file.category = category;
  file.storedName = storedName;
  // Always POSIX-style ("/"), since this doubles as the S3 object key.
  file.storageKey = path.posix.join(folder, storedName);

  cb(null, true);
}

// Local: stream straight to disk at the pre-resolved key.
// S3: buffer in memory; the service layer uploads the buffer afterwards
// (only once quota/folder checks pass, so we never upload doomed files).
const storage = isS3
  ? multer.memoryStorage()
  : multer.diskStorage({
      destination: (req, file, cb) => cb(null, path.join(uploadRoot, path.dirname(file.storageKey))),
      filename: (req, file, cb) => cb(null, path.basename(file.storageKey)),
    });

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: env.maxFileSizeMb * 1024 * 1024,
    files: 10,
  },
});

/** Translates Multer errors into ApiError so the global handler can format them. */
function handleUploadErrors(err, req, res, next) {
  if (err instanceof multer.MulterError) {
    if (err.code === "LIMIT_FILE_SIZE") {
      return next(ApiError.payloadTooLarge(`File exceeds ${env.maxFileSizeMb}MB limit`));
    }
    if (err.code === "LIMIT_FILE_COUNT") {
      return next(ApiError.badRequest("Too many files in a single upload"));
    }
    return next(ApiError.badRequest(err.message));
  }
  next(err);
}

module.exports = { upload, handleUploadErrors, uploadRoot };
