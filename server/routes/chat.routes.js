const express = require('express');
const router = express.Router({ mergeParams: true });
const chatController = require('../controllers/chat.controller');
const { authenticateToken } = require('../middleware/auth.middleware');
const { checkCompanyAccess } = require('../middleware/tenant.middleware');
const { fileUpload } = require('../middleware/upload.middleware');

router.get('/chats', authenticateToken, checkCompanyAccess, chatController.getCompanyChats);
router.post('/dm', authenticateToken, checkCompanyAccess, chatController.getOrCreateDMChat);
router.get('/chats/:chatId/messages', authenticateToken, checkCompanyAccess, chatController.getChatMessages);
router.post('/chats/:chatId/messages', authenticateToken, checkCompanyAccess, fileUpload.single('file'), chatController.sendMessage);
router.post('/messages/:messageId/reactions', authenticateToken, checkCompanyAccess, chatController.toggleMessageReaction);

module.exports = router;
