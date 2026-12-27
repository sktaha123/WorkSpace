const express = require('express');
const router = express.Router({ mergeParams: true });
const counts = require('../controllers/count.controller');
const { authenticateToken } = require('../middleware/auth.middleware');
const { checkCompanyAccess } = require('../middleware/tenant.middleware');
const { withTeam } = require('../utils/departments');

// Everyone writes down their own. The controller checks who may do it for others (COUNTS_CHECK).
router.use(authenticateToken, checkCompanyAccess, withTeam);

router.get('/', counts.getCounts);
router.post('/', counts.addCounts);
router.post('/check', counts.checkCounts);
router.patch('/:countId', counts.changeCount);
router.delete('/:countId', counts.removeCount);

module.exports = router;
