const express = require('express');
const router = express.Router();
const authController = require('../controllers/auth.controller');
const accountController = require('../controllers/account.controller');
const profileController = require('../controllers/profile.controller');
const { authenticateToken, authenticateClosing } = require('../middleware/auth.middleware');
const { avatarUpload } = require('../middleware/upload.middleware');
const { loginLimiter, lookupLimiter, uploadLimiter } = require('../middleware/rate-limit.middleware');

router.get('/profile', authenticateClosing, authController.getProfile);
router.put('/profile', authenticateToken, uploadLimiter, avatarUpload.single('avatar'), authController.updateProfile);
router.put('/privacy', authenticateToken, profileController.updatePrivacySettings);

// Deleting an account (docs/delete-account.md)
router.post('/account/close', loginLimiter, authenticateToken, accountController.closeAccount);
router.post('/account/keep', authenticateClosing, accountController.keepAccount);

// Public. Username sign-in without ever returning an email address.
router.post('/login', loginLimiter, authController.loginWithUsername);
router.post('/username-available', lookupLimiter, authController.usernameAvailable);

module.exports = router;
