const { Router } = require("express");
const folderController = require("../controllers/folder.controller");
const { requireAuth } = require("../middleware/auth.middleware");
const validate = require("../middleware/validate.middleware");
const {
  createFolderSchema,
  updateFolderSchema,
  folderIdParamSchema,
  listFoldersQuerySchema,
} = require("../validators/folder.validator");

const router = Router();

router.use(requireAuth);

router.post("/", validate({ body: createFolderSchema }), folderController.createFolder);
router.get("/", validate({ query: listFoldersQuerySchema }), folderController.listFolders);
router.get("/:id", validate({ params: folderIdParamSchema }), folderController.getFolder);
router.put(
  "/:id",
  validate({ params: folderIdParamSchema, body: updateFolderSchema }),
  folderController.updateFolder
);
router.delete("/:id", validate({ params: folderIdParamSchema }), folderController.deleteFolder);

module.exports = router;
