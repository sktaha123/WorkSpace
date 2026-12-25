const express = require('express');
const router = express.Router();
const joinController = require('../controllers/join.controller');
const { authenticateToken } = require('../middleware/auth.middleware');

router.get('/mine', authenticateToken, joinController.myRequests);
router.get('/:token', joinController.previewLink);
router.post('/:token', authenticateToken, joinController.askToJoin);

module.exports = router;
