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
router.patch(
  '/:departmentId',
  authenticateToken,
  checkCompanyAccess,
  authorizeRoles('OWNER', 'ADMIN'),
  departmentController.updateDepartment
);
router.delete(
  '/:departmentId',
  authenticateToken,
  checkCompanyAccess,
  authorizeRoles('OWNER', 'ADMIN'),
  departmentController.deleteDepartment
);

router.post(
  '/:departmentId/members',
  authenticateToken,
  checkCompanyAccess,
  authorizeRoles('OWNER', 'ADMIN', 'MANAGER'),
  departmentController.assignMember
);

router.delete(
  '/:departmentId/members/:userId',
  authenticateToken,
  checkCompanyAccess,
  authorizeRoles('OWNER', 'ADMIN', 'MANAGER'),
  departmentController.removeMember
);

router.patch(
  '/:departmentId/members/:userId/role',
  authenticateToken,
  checkCompanyAccess,
  authorizeRoles('OWNER', 'ADMIN'),
  departmentController.updateMemberRole
);

module.exports = router;
