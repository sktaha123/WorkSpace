const express = require('express');
const router = express.Router({ mergeParams: true });
const pay = require('../controllers/pay.controller');
const { authenticateToken } = require('../middleware/auth.middleware');
const { checkCompanyAccess, authorizeRoles } = require('../middleware/tenant.middleware');

router.use(authenticateToken, checkCompanyAccess);

router.get('/mine', pay.getMine);

// Everything else is the owner's alone.
router.use(authorizeRoles('OWNER'));
router.get('/', pay.getPay);
router.get('/goals', pay.getGoals);
router.get('/items', pay.getItems);
router.post('/rules', pay.createRule);
router.post('/rules/try', pay.tryRule);
router.patch('/rules/:ruleId', pay.updateRule);
router.delete('/rules/:ruleId', pay.endRule);
router.post('/extras', pay.addExtra);
router.delete('/extras/:extraId', pay.removeExtra);
router.post('/months', pay.markPaid);
router.delete('/months/:paidId', pay.unmarkPaid);

module.exports = router;
