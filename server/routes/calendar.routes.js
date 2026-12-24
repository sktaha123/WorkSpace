const express = require('express');
const router = express.Router({ mergeParams: true });
const calendarController = require('../controllers/calendar.controller');
const { authenticateToken } = require('../middleware/auth.middleware');
const { checkCompanyAccess } = require('../middleware/tenant.middleware');
const { withTeam } = require('../utils/departments');

router.get('/', authenticateToken, checkCompanyAccess, withTeam, calendarController.getMonth);

module.exports = router;
