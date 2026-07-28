const express = require('express');
const router = express.Router();
const authController = require('../controllers/auth.controller');
const { authenticateToken } = require('../middleware/auth.middleware');
const multer = require('multer');

// Use memory storage so buffer is available for Supabase Storage upload
const upload = multer({ storage: multer.memoryStorage() });

router.get('/profile', authenticateToken, authController.getProfile);
router.put('/profile', authenticateToken, upload.single('avatar'), authController.updateProfile);
router.post('/resolve-email', authController.resolveEmail);

module.exports = router;
