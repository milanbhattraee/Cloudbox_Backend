const { Router } = require("express");
const authRoutes = require("./auth.routes");
const folderRoutes = require("./folder.routes");
const fileRoutes = require("./file.routes");
const syncRoutes = require("./sync.routes");

const router = Router();

router.get("/health", (req, res) => {
  res.status(200).json({ success: true, message: "CloudBox API is healthy" });
});

router.use("/auth", authRoutes);
router.use("/folders", folderRoutes);
router.use("/files", fileRoutes);
router.use("/sync", syncRoutes);

module.exports = router;
