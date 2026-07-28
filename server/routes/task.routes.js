const express = require('express');
const router = express.Router({ mergeParams: true });
const taskController = require('../controllers/task.controller');
const { authenticateToken } = require('../middleware/auth.middleware');
const { checkCompanyAccess, authorizeRoles } = require('../middleware/tenant.middleware');
const multer = require('multer');


// Use memory storage for Supabase Storage uploads
const upload = multer({ storage: multer.memoryStorage() });

router.get('/', authenticateToken, checkCompanyAccess, taskController.getTasks);
router.post('/', authenticateToken, checkCompanyAccess, authorizeRoles('OWNER', 'ADMIN', 'MANAGER'), taskController.createTask);
router.patch('/:taskId/status', authenticateToken, checkCompanyAccess, taskController.updateTaskStatus);
router.post('/:taskId/comments', authenticateToken, checkCompanyAccess, taskController.addTaskComment);
router.post('/:taskId/files', authenticateToken, checkCompanyAccess, upload.single('file'), taskController.uploadTaskFile);


module.exports = router;
