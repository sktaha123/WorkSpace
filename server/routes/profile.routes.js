const express = require('express');
const router = express.Router();
const profileController = require('../controllers/profile.controller');
const { authenticateToken } = require('../middleware/auth.middleware');

router.use(authenticateToken);

// Global User Search (Navbar & Command Palette)
router.get('/search', profileController.searchUsersGlobal);

// Connections & Follow Requests
router.get('/me/connections', profileController.getMyConnections);
router.post('/connections/:connectionId/respond', profileController.respondToFollowRequest);

// Follow / Unfollow user
router.post('/:targetId/follow', profileController.followUser);
router.delete('/:targetId/unfollow', profileController.unfollowUser);

// Public User Profile view
router.get('/:username', profileController.getUserProfile);

module.exports = router;
