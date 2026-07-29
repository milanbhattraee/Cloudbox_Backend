const { Router } = require("express");
const authController = require("../controllers/auth.controller");
const { requireAuth } = require("../middleware/auth.middleware");

const router = Router();

// Login does its own token verification (it's what creates the user),
// so it intentionally does not use requireAuth.
router.post("/login", authController.login);

router.post("/logout", requireAuth, authController.logout);
router.get("/profile", requireAuth, authController.getProfile);

module.exports = router;
