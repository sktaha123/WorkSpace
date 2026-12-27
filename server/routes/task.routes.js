const express = require('express');
const router = express.Router({ mergeParams: true });
const taskController = require('../controllers/task.controller');
const repeatController = require('../controllers/repeat.controller');
const photoController = require('../controllers/photo.controller');
const receiptController = require('../controllers/receipt.controller');
const suggestionController = require('../controllers/suggestion.controller');
const checklistController = require('../controllers/checklist.controller');
const stuckController = require('../controllers/stuck.controller');
const { authenticateToken } = require('../middleware/auth.middleware');
const { checkCompanyAccess } = require('../middleware/tenant.middleware');
const { withTeam } = require('../utils/departments');
const { allowLead } = require('../utils/permissions');
const { fileUpload, proofUpload } = require('../middleware/upload.middleware');
const { uploadLimiter } = require('../middleware/rate-limit.middleware');

router.get('/', authenticateToken, checkCompanyAccess, withTeam, taskController.getTasks);
router.post('/', authenticateToken, checkCompanyAccess, withTeam, allowLead('TASKS_GIVE'), taskController.createTask);
router.patch('/:taskId/status', authenticateToken, checkCompanyAccess, withTeam, taskController.updateTaskStatus);
router.post('/:taskId/comments', authenticateToken, checkCompanyAccess, withTeam, taskController.addTaskComment);
router.post('/:taskId/files', authenticateToken, checkCompanyAccess, withTeam, uploadLimiter, fileUpload.single('file'), taskController.uploadTaskFile);
router.delete('/:taskId', authenticateToken, checkCompanyAccess, withTeam, allowLead('TASKS_DELETE'), taskController.deleteTask);

// Repeating tasks
router.get('/repeats', authenticateToken, checkCompanyAccess, withTeam, allowLead('TASKS_GIVE'), repeatController.getRepeats);
router.patch('/repeats/:repeatId', authenticateToken, checkCompanyAccess, withTeam, allowLead('TASKS_GIVE'), repeatController.updateRepeat);
router.delete('/repeats/:repeatId', authenticateToken, checkCompanyAccess, withTeam, allowLead('TASKS_GIVE'), repeatController.deleteRepeat);

// Suggestions from employees. Accepting one is creating the task, with its suggestionId.
router.get('/suggestions', authenticateToken, checkCompanyAccess, withTeam, suggestionController.getSuggestions);
router.post('/suggestions', authenticateToken, checkCompanyAccess, withTeam, uploadLimiter, proofUpload.single('file'), suggestionController.suggest);
router.delete('/suggestions/:suggestionId', authenticateToken, checkCompanyAccess, withTeam, suggestionController.withdraw);
router.post('/suggestions/:suggestionId/decline', authenticateToken, checkCompanyAccess, withTeam, allowLead('TASKS_GIVE'), suggestionController.decline);

// Checklists: steps to put on many tasks
router.get('/checklists', authenticateToken, checkCompanyAccess, withTeam, allowLead('TASKS_GIVE'), checklistController.getChecklists);
router.post('/checklists', authenticateToken, checkCompanyAccess, withTeam, allowLead('TASKS_GIVE'), checklistController.createChecklist);
router.put('/checklists/:checklistId', authenticateToken, checkCompanyAccess, withTeam, allowLead('TASKS_GIVE'), checklistController.updateChecklist);
router.delete('/checklists/:checklistId', authenticateToken, checkCompanyAccess, withTeam, allowLead('TASKS_GIVE'), checklistController.deleteChecklist);

// "I'm stuck"
router.put('/:taskId/stuck', authenticateToken, checkCompanyAccess, withTeam, stuckController.setStuck);
router.delete('/:taskId/stuck', authenticateToken, checkCompanyAccess, withTeam, stuckController.clearStuck);

// Photos of the work, and the page the customer gets
router.get('/:taskId/photos', authenticateToken, checkCompanyAccess, withTeam, photoController.getPhotos);
router.post('/:taskId/photos', authenticateToken, checkCompanyAccess, withTeam, uploadLimiter, proofUpload.single('file'), photoController.addPhoto);
router.delete('/:taskId/photos/:photoId', authenticateToken, checkCompanyAccess, withTeam, photoController.removePhoto);
router.get('/receipts', authenticateToken, checkCompanyAccess, withTeam, allowLead('CUSTOMERS_SEND'), receiptController.getAnswers);
router.get('/:taskId/receipt', authenticateToken, checkCompanyAccess, withTeam, allowLead('CUSTOMERS_SEND'), receiptController.getReceipt);
router.post('/:taskId/receipt', authenticateToken, checkCompanyAccess, withTeam, allowLead('CUSTOMERS_SEND'), receiptController.makeReceipt);
router.delete('/:taskId/receipt', authenticateToken, checkCompanyAccess, withTeam, allowLead('CUSTOMERS_SEND'), receiptController.turnOffReceipt);
router.post('/:taskId/receipt/settle', authenticateToken, checkCompanyAccess, withTeam, allowLead('CUSTOMERS_SEND'), receiptController.settle);

// Subtask endpoints
router.post('/:taskId/subtasks', authenticateToken, checkCompanyAccess, withTeam, taskController.createSubtask);
router.patch('/subtasks/:subtaskId', authenticateToken, checkCompanyAccess, withTeam, taskController.updateSubtask);
router.delete('/subtasks/:subtaskId', authenticateToken, checkCompanyAccess, withTeam, taskController.deleteSubtask);

// Task Verification endpoints
router.get('/verifications/pending', authenticateToken, checkCompanyAccess, withTeam, allowLead('TASKS_APPROVE'), taskController.getPendingVerifications);
router.post('/:taskId/verify', authenticateToken, checkCompanyAccess, withTeam, uploadLimiter, proofUpload.single('file'), taskController.submitTaskVerification);
router.post('/:taskId/verify/review', authenticateToken, checkCompanyAccess, withTeam, allowLead('TASKS_APPROVE'), taskController.reviewTaskVerification);

// Proof of Work & Timeline (new v3 endpoints)
router.post('/:taskId/proof', authenticateToken, checkCompanyAccess, withTeam, taskController.submitProofOfWork);
router.get('/:taskId/timeline', authenticateToken, checkCompanyAccess, withTeam, taskController.getTaskTimeline);

module.exports = router;
