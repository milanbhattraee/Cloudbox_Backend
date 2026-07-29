const MIME_CATEGORY_MAP = {
  IMAGE: [
    "image/jpeg",
    "image/png",
    "image/gif",
    "image/webp",
    "image/svg+xml",
    "image/heic",
    "image/heif",
  ],
  VIDEO: [
    "video/mp4",
    "video/mpeg",
    "video/quicktime",
    "video/x-msvideo",
    "video/webm",
    "video/3gpp",
  ],
  PDF: ["application/pdf"],
  DOCUMENT: [
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/vnd.ms-powerpoint",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "text/plain",
    "text/csv",
  ],
};

function resolveCategory(mimeType) {
  for (const [category, mimeTypes] of Object.entries(MIME_CATEGORY_MAP)) {
    if (mimeTypes.includes(mimeType)) return category;
  }
  return "OTHERS";
}

const CATEGORY_FOLDER_MAP = {
  IMAGE: "images",
  VIDEO: "videos",
  PDF: "pdf",
  DOCUMENT: "documents",
  OTHERS: "others",
};

module.exports = {
  MIME_CATEGORY_MAP,
  CATEGORY_FOLDER_MAP,
  resolveCategory,
};
