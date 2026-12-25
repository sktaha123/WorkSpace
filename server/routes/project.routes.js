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
router.patch(
  '/:projectId',
  authenticateToken,
  checkCompanyAccess,
  authorizeRoles('OWNER', 'ADMIN', 'MANAGER'),
  projectController.updateProject
);
// Deleting takes every task in the project with it, so it needs a higher role than editing.
router.delete(
  '/:projectId',
  authenticateToken,
  checkCompanyAccess,
  authorizeRoles('OWNER', 'ADMIN'),
  projectController.deleteProject
);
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

router.post('/:projectId/chat', authenticateToken, checkCompanyAccess, projectController.openChat);

module.exports = router;
