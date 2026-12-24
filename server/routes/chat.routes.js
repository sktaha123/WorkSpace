const express = require('express');
const router = express.Router({ mergeParams: true });
const chatController = require('../controllers/chat.controller');
const messageController = require('../controllers/message.controller');
const { authenticateToken } = require('../middleware/auth.middleware');
const { checkCompanyAccess } = require('../middleware/tenant.middleware');
const { fileUpload } = require('../middleware/upload.middleware');
const { uploadLimiter } = require('../middleware/rate-limit.middleware');

router.get('/chats', authenticateToken, checkCompanyAccess, chatController.getCompanyChats);
router.get('/unread', authenticateToken, checkCompanyAccess, chatController.getUnread);
router.post('/dm', authenticateToken, checkCompanyAccess, chatController.getOrCreateDMChat);
router.get('/chats/:chatId/messages', authenticateToken, checkCompanyAccess, chatController.getChatMessages);
router.post('/chats/:chatId/messages', authenticateToken, checkCompanyAccess, uploadLimiter, fileUpload.single('file'), chatController.sendMessage);
router.post('/chats/:chatId/read', authenticateToken, checkCompanyAccess, chatController.markChatRead);
router.post('/messages/:messageId/reactions', authenticateToken, checkCompanyAccess, chatController.toggleMessageReaction);
router.patch('/messages/:messageId', authenticateToken, checkCompanyAccess, messageController.editMessage);
router.delete('/messages/:messageId', authenticateToken, checkCompanyAccess, messageController.deleteMessage);
router.post('/messages/:messageId/hide', authenticateToken, checkCompanyAccess, messageController.hideMessage);

module.exports = router;
