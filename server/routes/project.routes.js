const express = require('express');
const router = express.Router({ mergeParams: true });
const projectController = require('../controllers/project.controller');
const { authenticateToken } = require('../middleware/auth.middleware');
const { checkCompanyAccess, authorizeRoles } = require('../middleware/tenant.middleware');

router.get('/', authenticateToken, checkCompanyAccess, projectController.getProjects);
router.post(
  '/',
  authenticateToken,
  checkCompanyAccess,
  authorizeRoles('OWNER', 'ADMIN', 'MANAGER'),
  projectController.createProject
);
router.get('/:projectId', authenticateToken, checkCompanyAccess, projectController.getProjectById);
router.post(
  '/:projectId/members',
  authenticateToken,
  checkCompanyAccess,
  authorizeRoles('OWNER', 'ADMIN', 'MANAGER'),
  projectController.addMembers
);
router.delete(
  '/:projectId/members/:userId',
  authenticateToken,
  checkCompanyAccess,
  authorizeRoles('OWNER', 'ADMIN', 'MANAGER'),
  projectController.removeMember
);

module.exports = router;
