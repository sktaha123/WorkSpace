const express = require('express');
const router = express.Router({ mergeParams: true });
const chatController = require('../controllers/chat.controller');
const chatSearchController = require('../controllers/chat-search.controller');
const chatGroupController = require('../controllers/chat-group.controller');
const messageController = require('../controllers/message.controller');
const { authenticateToken } = require('../middleware/auth.middleware');
const { checkCompanyAccess } = require('../middleware/tenant.middleware');
const { chatUpload } = require('../middleware/upload.middleware');
const { withTeam } = require('../utils/departments');
const { uploadLimiter } = require('../middleware/rate-limit.middleware');

// Only for a shared task does it matter whose work this person sees. Other messages go out without asking.
const teamForTask = (req, res, next) => (req.body.shared_task_id ? withTeam(req, res, next) : next());

router.get('/chats', authenticateToken, checkCompanyAccess, chatController.getCompanyChats);
router.get('/unread', authenticateToken, checkCompanyAccess, chatController.getUnread);
router.get('/search', authenticateToken, checkCompanyAccess, chatSearchController.searchMessages);
router.post('/dm', authenticateToken, checkCompanyAccess, chatController.getOrCreateDMChat);
router.post('/groups', authenticateToken, checkCompanyAccess, chatGroupController.createGroup);
router.patch('/groups/:chatId', authenticateToken, checkCompanyAccess, chatGroupController.updateGroup);
router.post('/groups/:chatId/leave', authenticateToken, checkCompanyAccess, chatGroupController.leaveGroup);
router.delete('/groups/:chatId', authenticateToken, checkCompanyAccess, chatGroupController.deleteGroup);
router.get('/chats/:chatId/messages', authenticateToken, checkCompanyAccess, chatController.getChatMessages);
router.post('/chats/:chatId/messages', authenticateToken, checkCompanyAccess, uploadLimiter, chatUpload, teamForTask, chatController.sendMessage);
router.post('/chats/:chatId/read', authenticateToken, checkCompanyAccess, chatController.markChatRead);
router.put('/chats/:chatId/mute', authenticateToken, checkCompanyAccess, chatController.muteChat);
router.post('/messages/:messageId/reactions', authenticateToken, checkCompanyAccess, chatController.toggleMessageReaction);
router.patch('/messages/:messageId', authenticateToken, checkCompanyAccess, messageController.editMessage);
router.delete('/messages/:messageId', authenticateToken, checkCompanyAccess, messageController.deleteMessage);
router.put('/messages/:messageId/vote', authenticateToken, checkCompanyAccess, messageController.vote);
router.post('/messages/:messageId/hide', authenticateToken, checkCompanyAccess, messageController.hideMessage);
router.get('/chats/:chatId/pins', authenticateToken, checkCompanyAccess, messageController.getPins);
router.put('/messages/:messageId/pin', authenticateToken, checkCompanyAccess, messageController.pinMessage);
router.delete('/messages/:messageId/pin', authenticateToken, checkCompanyAccess, messageController.unpinMessage);

module.exports = router;
