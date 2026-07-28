const express = require('express');
const router = express.Router({ mergeParams: true });
const departmentController = require('../controllers/department.controller');
const { authenticateToken } = require('../middleware/auth.middleware');
const { checkCompanyAccess, authorizeRoles } = require('../middleware/tenant.middleware');

router.get('/', authenticateToken, checkCompanyAccess, departmentController.getDepartments);
router.post(
  '/',
  authenticateToken,
  checkCompanyAccess,
  authorizeRoles('OWNER', 'ADMIN'),
  departmentController.createDepartment
);

module.exports = router;
