const express = require('express');
const router = express.Router({ mergeParams: true });
const okr = require('../controllers/okr.controller');
const { authenticateToken } = require('../middleware/auth.middleware');
const { checkCompanyAccess } = require('../middleware/tenant.middleware');
const { allow } = require('../utils/permissions');
const { withTeam } = require('../utils/departments');

// Every route needs a signed-in, active member of the company. Fine-grained rules (who may edit
// which objective, closed cycles, archived objectives) live in utils/okr.js and the controller.
const member = [authenticateToken, checkCompanyAccess];
const forCompany = allow('GOALS_COMPANY');

router.get('/cycles', member, okr.listCycles);
router.post('/cycles', member, forCompany, okr.createCycle);
router.patch('/cycles/:cycleId', member, forCompany, okr.updateCycle);
router.post('/cycles/:cycleId/close', member, forCompany, okr.closeCycle);

router.get('/me', member, okr.getMine);
router.get('/last-days', member, okr.lastDays);
router.post('/start', member, forCompany, okr.start);

router.get('/objectives', member, okr.listObjectives);
router.post('/objectives', member, okr.createObjective);
router.get('/objectives/:objectiveId', member, withTeam, okr.getObjective);
router.patch('/objectives/:objectiveId', member, okr.updateObjective);
router.post('/objectives/:objectiveId/archive', member, okr.archiveObjective);
router.delete('/objectives/:objectiveId', member, okr.deleteObjective);
router.post('/objectives/:objectiveId/key-results', member, okr.createKeyResult);

router.patch('/key-results/:keyResultId', member, okr.updateKeyResult);
router.delete('/key-results/:keyResultId', member, okr.deleteKeyResult);
router.get('/key-results/:keyResultId/checkins', member, okr.listCheckins);
router.post('/key-results/:keyResultId/checkins', member, okr.createCheckin);
router.put('/key-results/:keyResultId/shares', member, okr.setShares);
router.get('/key-results/:keyResultId/entries', member, okr.listEntries);
router.post('/key-results/:keyResultId/entries', member, okr.createEntry);
router.delete('/entries/:entryId', member, okr.deleteEntry);

module.exports = router;
