const { Router } = require("express");
const authController = require("../controllers/auth.controller");
const requireAuth = require("../middleware/auth.middleware");

const router = Router();

// Public routes (no auth required)
router.post("/register", authController.register);
router.post("/login", authController.login);
router.post("/forgot-password", authController.forgotPassword);

// Protected routes (auth required)
router.post("/logout", requireAuth, authController.logout);
router.get("/profile", requireAuth, authController.getProfile);

module.exports = router;
