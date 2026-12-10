const express = require('express');
const router = express.Router({ mergeParams: true });
const verificationController = require('../controllers/verification.controller');
const { authenticateToken } = require('../middleware/auth.middleware');
const { checkCompanyAccess, authorizeRoles } = require('../middleware/tenant.middleware');

router.use(authenticateToken);
router.use(checkCompanyAccess);
router.use(authorizeRoles('OWNER', 'ADMIN'));

// Submit verification for active company
router.post('/', verificationController.submitVerification);

// Get current verification status
router.get('/', verificationController.getCompanyVerificationStatus);

module.exports = router;
