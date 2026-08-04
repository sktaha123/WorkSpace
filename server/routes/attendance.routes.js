const express = require('express');
const router = express.Router({ mergeParams: true });
const attendanceController = require('../controllers/attendance.controller');
const { authenticateToken } = require('../middleware/auth.middleware');
const { checkCompanyAccess, authorizeRoles } = require('../middleware/tenant.middleware');

// Attendance routes
router.post('/clock-in', authenticateToken, checkCompanyAccess, attendanceController.clockIn);
router.post('/mark-present', authenticateToken, checkCompanyAccess, attendanceController.clockIn);
router.post('/clock-out', authenticateToken, checkCompanyAccess, attendanceController.clockOut);
router.get('/', authenticateToken, checkCompanyAccess, attendanceController.getCompanyAttendance);
router.get('/company-logs', authenticateToken, checkCompanyAccess, attendanceController.getCompanyAttendance);

// Leave routes
router.post('/leaves', authenticateToken, checkCompanyAccess, attendanceController.applyLeave);
router.get('/leaves', authenticateToken, checkCompanyAccess, attendanceController.getLeaves);
router.patch(
  '/leaves/:leaveId/review',
  authenticateToken,
  checkCompanyAccess,
  authorizeRoles('OWNER', 'ADMIN', 'MANAGER'),
  attendanceController.reviewLeave
);

module.exports = router;
