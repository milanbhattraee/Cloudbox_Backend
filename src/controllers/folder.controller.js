const asyncHandler = require("../utils/asyncHandler");
const ApiResponse = require("../utils/apiResponse");
const folderService = require("../services/folder.service");

const createFolder = asyncHandler(async (req, res) => {
  const folder = await folderService.createFolder(req.user.id, req.body);
  return ApiResponse.created(res, { message: "Folder created", data: { folder } });
});

const listFolders = asyncHandler(async (req, res) => {
  const folders = await folderService.listFolders(req.user.id, req.query);
  return ApiResponse.success(res, { message: "Folders fetched", data: { folders } });
});

const getFolder = asyncHandler(async (req, res) => {
  const folder = await folderService.getFolderById(req.user.id, req.params.id);
  return ApiResponse.success(res, { message: "Folder fetched", data: { folder } });
});

const updateFolder = asyncHandler(async (req, res) => {
  const folder = await folderService.updateFolder(req.user.id, req.params.id, req.body);
  return ApiResponse.success(res, { message: "Folder updated", data: { folder } });
});

const deleteFolder = asyncHandler(async (req, res) => {
  const result = await folderService.deleteFolder(req.user.id, req.params.id);
  return ApiResponse.success(res, { message: "Folder deleted", data: result });
});

module.exports = { createFolder, listFolders, getFolder, updateFolder, deleteFolder };
