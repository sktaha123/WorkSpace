const express = require('express');
const dayPageController = require('../controllers/day-page.controller');

// Public: the customer has no account.
const router = express.Router();
router.get('/:token', dayPageController.openDayPage);

module.exports = router;
