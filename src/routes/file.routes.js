const { Router } = require("express");
const fileController = require("../controllers/file.controller");
const { requireAuth } = require("../middleware/auth.middleware");
const { upload, handleUploadErrors } = require("../middleware/upload.middleware");
const validate = require("../middleware/validate.middleware");
const {
  fileIdParamSchema,
  updateFileSchema,
  listFilesQuerySchema,
} = require("../validators/file.validator");

const router = Router();

router.use(requireAuth);

router.post(
  "/upload",
  upload.array("files", 10),
  handleUploadErrors,
  fileController.uploadFiles
);

router.get("/", validate({ query: listFilesQuerySchema }), fileController.listFiles);
router.get("/:id", validate({ params: fileIdParamSchema }), fileController.getFile);
router.get(
  "/download/:id",
  validate({ params: fileIdParamSchema }),
  fileController.downloadFile
);
router.put(
  "/:id",
  validate({ params: fileIdParamSchema, body: updateFileSchema }),
  fileController.updateFile
);
router.delete("/:id", validate({ params: fileIdParamSchema }), fileController.deleteFile);

module.exports = router;
