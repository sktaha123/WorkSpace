const express = require('express');
const router = express.Router();
const authController = require('../controllers/auth.controller');
const profileController = require('../controllers/profile.controller');
const { authenticateToken } = require('../middleware/auth.middleware');
const { avatarUpload } = require('../middleware/upload.middleware');
const { loginLimiter, lookupLimiter, uploadLimiter } = require('../middleware/rate-limit.middleware');

router.get('/profile', authenticateToken, authController.getProfile);
router.put('/profile', authenticateToken, uploadLimiter, avatarUpload.single('avatar'), authController.updateProfile);
router.put('/privacy', authenticateToken, profileController.updatePrivacySettings);

// Public. Username sign-in without ever returning an email address.
router.post('/login', loginLimiter, authController.loginWithUsername);
router.post('/username-available', lookupLimiter, authController.usernameAvailable);

module.exports = router;
