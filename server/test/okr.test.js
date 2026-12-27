const test = require('node:test');
const assert = require('node:assert/strict');
const {
  canManageObjective, canCheckin, mutationBlock, isRealDate,
  validateCycle, validateObjectiveFields, validateKeyResultFields, validateCheckinValue,
} = require('../utils/okr');

const ctx = (role, userId = 'me', depts = []) => ({ role, userId, managedDepartmentIds: new Set(depts) });
const company = { level: 'COMPANY', department_id: null, owner_id: 'boss' };
const dept = (id = 'd1') => ({ level: 'DEPARTMENT', department_id: id, owner_id: 'boss' });
const indiv = (owner = 'someone') => ({ level: 'INDIVIDUAL', department_id: null, owner_id: owner });

test('D11 company objectives: only Owner and Admin', () => {
  assert.equal(canManageObjective(ctx('OWNER'), company), true);
  assert.equal(canManageObjective(ctx('ADMIN'), company), true);
  assert.equal(canManageObjective(ctx('MANAGER', 'me', ['d1']), company), false);
  assert.equal(canManageObjective(ctx('EMPLOYEE'), company), false);
});

test('D11 department objectives: Owner, Admin and that department manager only', () => {
  assert.equal(canManageObjective(ctx('ADMIN'), dept()), true);
  assert.equal(canManageObjective(ctx('MANAGER', 'me', ['d1']), dept('d1')), true);
  assert.equal(canManageObjective(ctx('MANAGER', 'me', ['d2']), dept('d1')), false, 'another department');
  assert.equal(canManageObjective(ctx('MANAGER', 'me', []), dept('d1')), false);
  assert.equal(canManageObjective(ctx('EMPLOYEE', 'boss'), dept('d1')), false, 'being the owner is not enough at department level');
});

test('D11 individual objectives: the person, their department manager, Owner, Admin', () => {
  assert.equal(canManageObjective(ctx('EMPLOYEE', 'me'), indiv('me')), false, 'employees do not create or edit goals');
  assert.equal(canManageObjective(ctx('MANAGER', 'me'), indiv('me')), true, 'own objective');
  assert.equal(canManageObjective(ctx('EMPLOYEE', 'me', ['d1']), indiv('other'), 'd1'), true, 'still runs the department they manage');
  assert.equal(canManageObjective(ctx('EMPLOYEE', 'me'), indiv('other')), false);
  assert.equal(canManageObjective(ctx('MANAGER', 'me', ['d1']), indiv('other'), 'd1'), true, 'owner is in the managed department');
  assert.equal(canManageObjective(ctx('MANAGER', 'me', ['d1']), indiv('other'), 'd2'), false);
  assert.equal(canManageObjective(ctx('MANAGER', 'me', ['d1']), indiv('other'), null), false, 'owner has no department');
  assert.equal(canManageObjective(ctx('OWNER'), indiv('other')), true);
  assert.equal(canManageObjective(ctx('ADMIN'), indiv('other')), true);
});

test('D12 check-in: key result owner, objective owner, or anyone who can manage', () => {
  const kr = { owner_id: 'kro' };
  assert.equal(canCheckin(ctx('EMPLOYEE', 'kro'), kr, dept()), true);
  assert.equal(canCheckin(ctx('EMPLOYEE', 'boss'), kr, dept()), true, 'objective owner');
  assert.equal(canCheckin(ctx('MANAGER', 'me', ['d1']), kr, dept('d1')), true);
  assert.equal(canCheckin(ctx('EMPLOYEE', 'me'), kr, dept()), false);
  assert.equal(canCheckin(ctx('EMPLOYEE', 'me'), { owner_id: null }, dept()), false);
});

test('D3: closed cycles are read-only except for Owners; archived objectives are read-only', () => {
  const closed = { status: 'CLOSED' };
  const open = { status: 'ACTIVE' };
  assert.match(mutationBlock({ role: 'ADMIN' }, closed, { status: 'ACTIVE' }), /closed/);
  assert.match(mutationBlock({ role: 'MANAGER' }, closed, null), /closed/);
  assert.equal(mutationBlock({ role: 'OWNER' }, closed, { status: 'ACTIVE' }), null);
  assert.match(mutationBlock({ role: 'OWNER' }, open, { status: 'ARCHIVED' }), /archived/);
  assert.equal(mutationBlock({ role: 'ADMIN' }, open, { status: 'ARCHIVED' }, { statusOnly: true }), null, 'restoring is allowed');
  assert.match(mutationBlock({ role: 'ADMIN' }, closed, { status: 'ARCHIVED' }, { statusOnly: true }), /closed/, 'closed still blocks a status change');
  assert.equal(mutationBlock({ role: 'ADMIN' }, open, { status: 'ACTIVE' }), null);
});

test('dates must be real calendar dates', () => {
  assert.equal(isRealDate('2027-03-31'), true);
  assert.equal(isRealDate('2027-02-30'), false);
  assert.equal(isRealDate('2027-3-1'), false);
  assert.equal(isRealDate('not a date'), false);
  assert.equal(isRealDate(20270101), false);
});

test('cycle validation: required fields, order of dates, partial updates', () => {
  assert.match(validateCycle({ start_date: '2027-01-01', end_date: '2027-03-31' }).error, /name/i);
  assert.match(validateCycle({ name: 'Q1', start_date: '2027-03-31', end_date: '2027-01-01' }).error, /after/);
  assert.match(validateCycle({ name: 'Q1', start_date: '2027-01-01', end_date: '2027-01-01' }).error, /after/);
  assert.match(validateCycle({ name: 'x'.repeat(101), start_date: '2027-01-01', end_date: '2027-02-01' }).error, /100/);
  assert.deepEqual(validateCycle({ name: ' Q1 ', start_date: '2027-01-01', end_date: '2027-03-31' }).value, { name: 'Q1', start_date: '2027-01-01', end_date: '2027-03-31' });
  const cur = { start_date: '2027-01-01', end_date: '2027-03-31' };
  assert.match(validateCycle({ end_date: '2026-12-01' }, cur).error, /after/, 'a partial update is checked against the stored start');
  assert.deepEqual(validateCycle({ name: 'Renamed' }, cur).value, { name: 'Renamed' });
  assert.match(validateCycle({}, cur).error, /Nothing/);
});

test('objective field validation', () => {
  assert.match(validateObjectiveFields({}, { partial: false }).error, /Title/);
  assert.match(validateObjectiveFields({ title: '   ' }, { partial: false }).error, /Title/);
  assert.match(validateObjectiveFields({ title: 'x'.repeat(201) }, { partial: false }).error, /200/);
  assert.match(validateObjectiveFields({ title: 'ok', status: 'DONE' }, { partial: false }).error, /Status/);
  assert.match(validateObjectiveFields({ title: 'ok', health_override: 'GREAT' }, { partial: false }).error, /Health/);
  assert.deepEqual(validateObjectiveFields({ title: ' Grow ', description: '' }, { partial: false }).value, { title: 'Grow', description: null });
  assert.equal(validateObjectiveFields({ health_override: null }, { partial: true }).value.health_override, null, 'null clears the override');
  assert.deepEqual(validateObjectiveFields({ status: 'ACTIVE' }, { partial: true }).value, { status: 'ACTIVE' }, 'partial only validates what was sent');
});

test('key result validation by type', () => {
  const k = (body, type) => validateKeyResultFields(body, { partial: false, type });
  assert.deepEqual(k({ title: 'T', target_value: 100 }, 'NUMERIC').value, { title: 'T', source: 'CHECKIN', aim: 'REACH', start_value: 0, target_value: 100 });
  assert.match(k({ title: 'T' }, 'NUMERIC').error, /Target/);
  assert.match(k({ title: 'T', start_value: 5, target_value: 5 }, 'NUMERIC').error, /differ/);
  assert.equal(k({ title: 'T', start_value: 8, target_value: 4 }, 'NUMERIC').value.target_value, 4, 'decreasing targets are allowed');
  assert.deepEqual(k({ title: 'T' }, 'PERCENT').value, { title: 'T', source: 'CHECKIN', aim: 'REACH', start_value: 0, target_value: 100 });
  assert.match(k({ title: 'T', target_value: 150 }, 'PERCENT').error, /0 and 100/);
  assert.deepEqual(k({ title: 'T', start_value: 9, target_value: 9 }, 'BINARY').value, { title: 'T', source: 'CHECKIN', aim: 'REACH', start_value: 0, target_value: 1 }, 'binary shape is fixed');
  assert.match(k({ title: 'T', target_value: 1e12 }, 'NUMERIC').error, /large/);
  assert.match(k({ title: 'T', target_value: 'abc' }, 'NUMERIC').error, /number/);
  assert.match(k({ title: 'T', target_value: true }, 'NUMERIC').error, /number/);
  assert.match(k({ title: 'T', target_value: 5, weight: 0 }, 'NUMERIC').error, /Weight/);
  assert.match(k({ title: 'T', target_value: 5, weight: 101 }, 'NUMERIC').error, /Weight/);
  assert.equal(k({ title: 'T', target_value: 5, weight: 3 }, 'NUMERIC').value.weight, 3);
  assert.match(k({ title: 'T', target_value: 5, due_date: '2027-02-30' }, 'NUMERIC').error, /Due date/);
  assert.match(k({ title: 'T', target_value: 5, unit: 'x'.repeat(21) }, 'NUMERIC').error, /20/);
  const p = (body, type) => validateKeyResultFields(body, { partial: true, type });
  assert.deepEqual(p({ title: 'New' }, 'NUMERIC').value, { title: 'New' });
  assert.match(p({ target_value: 5, start_value: 5 }, 'NUMERIC').error, /differ/);
  assert.match(p({ target_value: 5 }, 'BINARY').error, /fixed/);
});

test('check-in value must suit the key result type', () => {
  assert.equal(validateCheckinValue(50, 'NUMERIC').value, 50);
  assert.equal(validateCheckinValue('12.5', 'NUMERIC').value, 12.5);
  assert.equal(validateCheckinValue(-3, 'NUMERIC').value, -3, 'numeric may go backwards');
  assert.match(validateCheckinValue(101, 'PERCENT').error, /0 and 100/);
  assert.match(validateCheckinValue(-1, 'PERCENT').error, /0 and 100/);
  assert.equal(validateCheckinValue(100, 'PERCENT').value, 100);
  assert.equal(validateCheckinValue(1, 'BINARY').value, 1);
  assert.equal(validateCheckinValue(0, 'BINARY').value, 0);
  assert.match(validateCheckinValue(2, 'BINARY').error, /0 .* 1/);
  for (const bad of ['', null, undefined, NaN, Infinity, 'abc', [], true]) {
    assert.ok(validateCheckinValue(bad, 'NUMERIC').error, `rejects ${String(bad)}`);
  }
  assert.match(validateCheckinValue(2e9, 'NUMERIC').error, /large/);
});
