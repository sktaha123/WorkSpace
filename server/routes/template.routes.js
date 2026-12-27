const express = require('express');
const router = express.Router({ mergeParams: true });
const templates = require('../controllers/template.controller');
const { authenticateToken } = require('../middleware/auth.middleware');
const { checkCompanyAccess, authorizeRoles } = require('../middleware/tenant.middleware');

router.use(authenticateToken, checkCompanyAccess, authorizeRoles('OWNER'));

router.get('/', templates.getTemplates);
router.post('/', templates.saveTemplate);
router.delete('/:templateId', templates.deleteTemplate);

module.exports = router;
