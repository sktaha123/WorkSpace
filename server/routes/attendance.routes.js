const express = require('express');
const router = express.Router({ mergeParams: true });
const attendanceController = require('../controllers/attendance.controller');
const leaveController = require('../controllers/leave.controller');
const holidayController = require('../controllers/holiday.controller');
const { authenticateToken } = require('../middleware/auth.middleware');
const { checkCompanyAccess, authorizeRoles } = require('../middleware/tenant.middleware');
const { withTeam, requireLead } = require('../utils/departments');

// Attendance routes
router.post('/clock-in', authenticateToken, checkCompanyAccess, attendanceController.clockIn);
router.post('/mark-present', authenticateToken, checkCompanyAccess, attendanceController.clockIn);
router.post('/clock-out', authenticateToken, checkCompanyAccess, attendanceController.clockOut);
router.get('/', authenticateToken, checkCompanyAccess, withTeam, attendanceController.getCompanyAttendance);
router.get('/company-logs', authenticateToken, checkCompanyAccess, withTeam, attendanceController.getCompanyAttendance);
router.post('/missed-days', authenticateToken, checkCompanyAccess, authorizeRoles('OWNER'), attendanceController.addMissedDay);
router.delete('/missed-days/:attendanceId', authenticateToken, checkCompanyAccess, authorizeRoles('OWNER'), attendanceController.removeMissedDay);

// Holiday routes
router.get('/holidays', authenticateToken, checkCompanyAccess, holidayController.getHolidays);
router.post('/holidays', authenticateToken, checkCompanyAccess, authorizeRoles('OWNER'), holidayController.addHoliday);
router.delete('/holidays', authenticateToken, checkCompanyAccess, authorizeRoles('OWNER'), holidayController.removeHoliday);

// Leave routes
router.post('/leaves', authenticateToken, checkCompanyAccess, attendanceController.applyLeave);
router.get('/leaves', authenticateToken, checkCompanyAccess, withTeam, attendanceController.getLeaves);
router.get('/leaves/preview', authenticateToken, checkCompanyAccess, leaveController.preview);
router.get('/leave-balances', authenticateToken, checkCompanyAccess, withTeam, leaveController.getBalances);
router.put('/leave-rules', authenticateToken, checkCompanyAccess, authorizeRoles('OWNER'), leaveController.saveRules);
router.put('/leave-allowances/:userId', authenticateToken, checkCompanyAccess, authorizeRoles('OWNER'), leaveController.savePerson);
router.delete('/leaves/:leaveId', authenticateToken, checkCompanyAccess, attendanceController.cancelLeave);
router.patch(
  '/leaves/:leaveId/review',
  authenticateToken,
  checkCompanyAccess,
  withTeam,
  requireLead,
  attendanceController.reviewLeave
);

module.exports = router;
