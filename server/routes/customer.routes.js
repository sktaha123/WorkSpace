const express = require('express');
const router = express.Router({ mergeParams: true });
const customerController = require('../controllers/customer.controller');
const { authenticateToken } = require('../middleware/auth.middleware');
const { checkCompanyAccess } = require('../middleware/tenant.middleware');
const { allow } = require('../utils/permissions');

router.use(authenticateToken, checkCompanyAccess, allow('CUSTOMERS_SEE'));

router.get('/', customerController.getCustomers);
router.post('/', customerController.createCustomer);
router.get('/:customerId', customerController.getCustomer);
router.patch('/:customerId', customerController.updateCustomer);
router.delete('/:customerId', customerController.deleteCustomer);
router.post('/:customerId/join', customerController.joinCustomers);

module.exports = router;
