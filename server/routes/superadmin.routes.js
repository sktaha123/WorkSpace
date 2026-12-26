const express = require('express');
const router = express.Router();
const superAdminController = require('../controllers/superadmin.controller');
const crashController = require('../controllers/crash.controller');
const verificationController = require('../controllers/verification.controller');
const { authenticateToken, requireSuperAdmin } = require('../middleware/auth.middleware');

router.use(authenticateToken, requireSuperAdmin);

router.get('/companies', superAdminController.getAllCompanies);
router.patch('/companies/:companyId/status', superAdminController.toggleCompanyStatus);

router.get('/crashes', crashController.list);
router.delete('/crashes/:id', crashController.remove);

// Company verification management
router.get('/verifications', verificationController.getAllVerificationRequests);
router.patch('/verifications/:id/review', verificationController.reviewVerification);

module.exports = router;
