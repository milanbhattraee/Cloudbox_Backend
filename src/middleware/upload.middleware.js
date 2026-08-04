const multer = require("multer");
const path = require("path");
const fs = require("fs");
const { v4: uuidv4 } = require("uuid");
const env = require("../config/env");
const ApiError = require("../utils/apiError");
const { resolveCategory, CATEGORY_FOLDER_MAP } = require("../utils/constants");

const uploadRoot = env.uploadRoot;

Object.values(CATEGORY_FOLDER_MAP).forEach((dir) => {
  fs.mkdirSync(path.join(uploadRoot, dir), { recursive: true });
});
fs.mkdirSync(path.join(uploadRoot, "temp"), { recursive: true });

// Block obviously dangerous extensions regardless of declared MIME type.
const BLOCKED_EXTENSIONS = new Set([
  ".exe", ".bat", ".cmd", ".sh", ".msi", ".dll", ".com", ".scr", ".ps1",
]);

/**
 * Runs before the storage engine touches the file. Resolves the category
 * and a stable storage key ("images/<uuid>.<ext>") once, up front so the
 * temporary upload path stays predictable for Cloudinary cleanup.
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
  file.storageKey = path.posix.join(folder, storedName);

  cb(null, true);
}

const storage = multer.diskStorage({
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
