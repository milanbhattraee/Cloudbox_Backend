const express = require('express');
const router = express.Router();

const syncController = require('../controllers/sync.controller');
const { requireAuth } = require('../middleware/auth.middleware');

// All sync routes require authentication
router.use(requireAuth);

// Get sync settings
router.get('/settings', syncController.getSyncSettings);

// Update sync settings
router.post('/settings', syncController.updateSyncSettings);

// Get all files with sync metadata
router.get('/files', syncController.getSyncFiles);

// Update sync status
router.post('/status', syncController.updateSyncStatus);

// Check for conflicts
router.post('/conflicts', syncController.checkConflicts);

module.exports = router;
