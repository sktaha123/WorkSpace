const express = require('express');
const router = express.Router();
const pushController = require('../controllers/push.controller');
const { authenticateToken } = require('../middleware/auth.middleware');

router.use(authenticateToken);

router.get('/key', pushController.getKey);
router.post('/subscriptions', pushController.subscribe);
router.delete('/subscriptions', pushController.unsubscribe);

module.exports = router;
