const express = require('express');
const router = express.Router({ mergeParams: true });
const dashboardController = require('../controllers/dashboard.controller');
const { authenticateToken } = require('../middleware/auth.middleware');
const { checkCompanyAccess } = require('../middleware/tenant.middleware');

router.get('/stats', authenticateToken, checkCompanyAccess, dashboardController.getDashboardStats);
router.get('/week', authenticateToken, checkCompanyAccess, dashboardController.getWeeklySummary);
router.get('/day', authenticateToken, checkCompanyAccess, dashboardController.getDaySummary);

module.exports = router;
