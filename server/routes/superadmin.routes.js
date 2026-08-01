const express = require('express');
const router = express.Router();
const superAdminController = require('../controllers/superadmin.controller');
const verificationController = require('../controllers/verification.controller');
const { authenticateToken } = require('../middleware/auth.middleware');

router.get('/companies', authenticateToken, superAdminController.getAllCompanies);
router.patch('/companies/:companyId/status', authenticateToken, superAdminController.toggleCompanyStatus);

// Company verification management
router.get('/verifications', authenticateToken, verificationController.getAllVerificationRequests);
router.patch('/verifications/:id/review', authenticateToken, verificationController.reviewVerification);

module.exports = router;
