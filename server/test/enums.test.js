const test = require('node:test');
const assert = require('node:assert/strict');

const {
  TASK_STATUSES, SUBTASK_STATUSES, TASK_PRIORITIES, PROJECT_PRIORITIES, LEAVE_TYPES, COMPANY_TYPES,
  lower, upper, normalizeEnum,
} = require('../utils/enums');

test('value lists match the approved Phase 1 / D2 list', () => {
  assert.deepEqual(TASK_STATUSES, ['TODO', 'IN_PROGRESS', 'REVIEW', 'COMPLETED']);
  assert.deepEqual(SUBTASK_STATUSES, ['TODO', 'IN_PROGRESS', 'COMPLETED']);
  assert.deepEqual([...TASK_PRIORITIES].sort(), ['critical', 'high', 'low', 'medium']);
  assert.deepEqual([...PROJECT_PRIORITIES].sort(), ['CRITICAL', 'HIGH', 'LOW', 'MEDIUM']);
  assert.deepEqual(LEAVE_TYPES, ['CASUAL', 'SICK', 'ANNUAL', 'MATERNITY']);
  assert.deepEqual(COMPANY_TYPES, ['OFFICE', 'REMOTE', 'HYBRID']);
});

test('normalizeEnum folds case and trims, and rejects everything else', () => {
  assert.equal(normalizeEnum('HIGH', TASK_PRIORITIES, lower), 'high');
  assert.equal(normalizeEnum(' High ', TASK_PRIORITIES, lower), 'high');
  assert.equal(normalizeEnum('sick', LEAVE_TYPES, upper), 'SICK');
  assert.equal(normalizeEnum('URGENT', TASK_PRIORITIES, lower), null);
  assert.equal(normalizeEnum('', LEAVE_TYPES, upper), null);
  assert.equal(normalizeEnum(undefined, LEAVE_TYPES, upper), null);
  assert.equal(normalizeEnum(5, LEAVE_TYPES, upper), null);
  assert.equal(normalizeEnum(['SICK'], LEAVE_TYPES, upper), null);
  assert.equal(normalizeEnum({ toString: () => 'SICK' }, LEAVE_TYPES, upper), null);
});

test('without a fold function the match is exact', () => {
  assert.equal(normalizeEnum('OFFICE', COMPANY_TYPES), 'OFFICE');
  assert.equal(normalizeEnum('office', COMPANY_TYPES), null);
});
