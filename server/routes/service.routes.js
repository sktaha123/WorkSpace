const express = require('express');
const router = express.Router({ mergeParams: true });
const serviceController = require('../controllers/service.controller');
const { authenticateToken } = require('../middleware/auth.middleware');
const { checkCompanyAccess } = require('../middleware/tenant.middleware');
const { allow } = require('../utils/permissions');

router.use(authenticateToken, checkCompanyAccess, allow('PRICES_SEE'));

router.get('/', serviceController.getServices);
router.post('/', allow('WORK_SETUP'), serviceController.createService);
router.patch('/:serviceId', allow('WORK_SETUP'), serviceController.updateService);
router.delete('/:serviceId', allow('WORK_SETUP'), serviceController.removeService);

module.exports = router;
