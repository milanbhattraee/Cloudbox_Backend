const asyncHandler = require("../utils/asyncHandler");
const ApiResponse = require("../utils/apiResponse");
const ApiError = require("../utils/apiError");
const path = require("path");
const fileService = require("../services/file.service");
const env = require("../config/env");

/**
 * POST /api/files/upload
 * Accepts one or more files under the "files" field (multer already
 * wrote them to disk under uploads/<category>/<uuid>.<ext> by the time
 * this handler runs).
 */
const uploadFiles = asyncHandler(async (req, res) => {
  const files = req.files && req.files.length ? req.files : req.file ? [req.file] : [];
  if (files.length === 0) {
    throw ApiError.badRequest("No file(s) provided. Use the 'files' form field.");
  }

  // Extract sync metadata from request body
  const syncMetadata = {
    sha256Hash: req.body.sha256Hash,
    localPath: req.body.localPath,
    modifiedAt: req.body.modifiedAt,
    deviceId: req.body.deviceId,
    syncStatus: req.body.syncStatus || 'synced',
  };

  const saved = await fileService.saveUploadedFiles(
    req.user.id,
    files,
    req.body.folderId,
    syncMetadata
  );

  return ApiResponse.created(res, {
    message: `${saved.length} file(s) uploaded successfully`,
    data: { files: saved },
  });
});

const listFiles = asyncHandler(async (req, res) => {
  const { items, meta } = await fileService.listFiles(req.user.id, req.query);
  return ApiResponse.success(res, { message: "Files fetched", data: { files: items }, meta });
});

const getFile = asyncHandler(async (req, res) => {
  const file = await fileService.getFileById(req.user.id, req.params.id);
  return ApiResponse.success(res, { message: "File fetched", data: { file } });
});

const downloadFile = asyncHandler(async (req, res) => {
  const file = await fileService.getFileById(req.user.id, req.params.id);

  if (/^https?:\/\//i.test(file.path)) {
    return res.redirect(file.path);
  }

  return res.download(path.join(env.uploadRoot, file.path), file.originalName);
});

const updateFile = asyncHandler(async (req, res) => {
  const file = await fileService.updateFile(req.user.id, req.params.id, req.body);
  return ApiResponse.success(res, { message: "File updated", data: { file } });
});

const deleteFile = asyncHandler(async (req, res) => {
  const result = await fileService.deleteFile(req.user.id, req.params.id);
  return ApiResponse.success(res, { message: "File deleted", data: result });
});

module.exports = { uploadFiles, listFiles, getFile, downloadFile, updateFile, deleteFile };
