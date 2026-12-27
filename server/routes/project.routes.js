const express = require('express');
const router = express.Router({ mergeParams: true });
const projectController = require('../controllers/project.controller');
const { authenticateToken } = require('../middleware/auth.middleware');
const { checkCompanyAccess } = require('../middleware/tenant.middleware');
const { allow } = require('../utils/permissions');

router.get('/', authenticateToken, checkCompanyAccess, projectController.getProjects);
router.post(
  '/',
  authenticateToken,
  checkCompanyAccess,
  allow('PROJECTS_MANAGE'),
  projectController.createProject
);
router.get('/:projectId', authenticateToken, checkCompanyAccess, projectController.getProjectById);
router.patch(
  '/:projectId',
  authenticateToken,
  checkCompanyAccess,
  allow('PROJECTS_MANAGE'),
  projectController.updateProject
);
// Deleting takes every task in the project with it, so it needs a higher role than editing.
router.delete(
  '/:projectId',
  authenticateToken,
  checkCompanyAccess,
  allow('PROJECTS_DELETE'),
  projectController.deleteProject
);
router.post(
  '/:projectId/members',
  authenticateToken,
  checkCompanyAccess,
  allow('PROJECTS_MANAGE'),
  projectController.addMembers
);
router.delete(
  '/:projectId/members/:userId',
  authenticateToken,
  checkCompanyAccess,
  allow('PROJECTS_MANAGE'),
  projectController.removeMember
);

router.post('/:projectId/chat', authenticateToken, checkCompanyAccess, projectController.openChat);

module.exports = router;
