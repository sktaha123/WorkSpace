const express = require('express');
const router = express.Router();
const superAdminController = require('../controllers/superadmin.controller');
const { authenticateToken } = require('../middleware/auth.middleware');

router.get('/companies', authenticateToken, superAdminController.getAllCompanies);
router.patch('/companies/:companyId/status', authenticateToken, superAdminController.toggleCompanyStatus);

module.exports = router;
