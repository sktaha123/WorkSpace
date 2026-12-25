const express = require('express');
const router = express.Router({ mergeParams: true });
const chatController = require('../controllers/chat.controller');
const chatSearchController = require('../controllers/chat-search.controller');
const messageController = require('../controllers/message.controller');
const { authenticateToken } = require('../middleware/auth.middleware');
const { checkCompanyAccess } = require('../middleware/tenant.middleware');
const { chatUpload } = require('../middleware/upload.middleware');
const { uploadLimiter } = require('../middleware/rate-limit.middleware');

router.get('/chats', authenticateToken, checkCompanyAccess, chatController.getCompanyChats);
router.get('/unread', authenticateToken, checkCompanyAccess, chatController.getUnread);
router.get('/search', authenticateToken, checkCompanyAccess, chatSearchController.searchMessages);
router.post('/dm', authenticateToken, checkCompanyAccess, chatController.getOrCreateDMChat);
router.get('/chats/:chatId/messages', authenticateToken, checkCompanyAccess, chatController.getChatMessages);
router.post('/chats/:chatId/messages', authenticateToken, checkCompanyAccess, uploadLimiter, chatUpload, chatController.sendMessage);
router.post('/chats/:chatId/read', authenticateToken, checkCompanyAccess, chatController.markChatRead);
router.put('/chats/:chatId/mute', authenticateToken, checkCompanyAccess, chatController.muteChat);
router.post('/messages/:messageId/reactions', authenticateToken, checkCompanyAccess, chatController.toggleMessageReaction);
router.patch('/messages/:messageId', authenticateToken, checkCompanyAccess, messageController.editMessage);
router.delete('/messages/:messageId', authenticateToken, checkCompanyAccess, messageController.deleteMessage);
router.post('/messages/:messageId/hide', authenticateToken, checkCompanyAccess, messageController.hideMessage);
router.get('/chats/:chatId/pins', authenticateToken, checkCompanyAccess, messageController.getPins);
router.put('/messages/:messageId/pin', authenticateToken, checkCompanyAccess, messageController.pinMessage);
router.delete('/messages/:messageId/pin', authenticateToken, checkCompanyAccess, messageController.unpinMessage);

module.exports = router;
