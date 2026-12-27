// Goals about money are not for everyone (docs/goals.md).
const test = require('node:test');
const assert = require('node:assert/strict');
let tables = {};
const query = (table) => {
  const tests = [];
  const b = { select: () => b, eq: (c, v) => { tests.push((r) => r[c] === undefined || r[c] === v); return b; }, in: (c, l) => { tests.push((r) => l.includes(r[c])); return b; }, then: (ok) => ok({ data: (tables[table] || []).filter((r) => tests.every((t) => t(r))), error: null }) };
  return b;
};
const supabasePath = require.resolve('../config/supabase');
require.cache[supabasePath] = { id: supabasePath, filename: supabasePath, loaded: true, exports: { supabaseAdmin: { from: query } } };
const { isMoney, cutDown, goalViewer, goalNames } = require('../utils/goal-view');

const part = (user_id, value, target, more) => ({ user_id, value, target, today: null, progress_pct: 50, health: 'ON_TRACK', need_per_day: 7, ...more });
const money = (more) => ({ id: 'k', source: 'ENTRIES', unit: '₹', aim: 'REACH', weight: 1, target_value: 900000, current_value: 777777, start_value: 111111, past_targets: [{ target: 888888 }], owner_id: null, shares: [part('ravi', 5000, 10000), part('asha', 666666, 666667)], today: { done: 555555, target: 1 }, progress: { value: 777777, target: 900000, expected: 444444, need_per_day: 333333, forecast: 999999, progress_pct: 86, health: 'AT_RISK' }, ...more });
const goalOf = (keyResults, more) => ({ id: 'g', title: 'Sales', level: 'COMPANY', owner_id: 'boss', department_id: null, health_override: null, keyResults, progress: { elapsed_pct: 40, progress_pct: 86, health: 'AT_RISK' }, earlier: [{ value: 222222 }], ...more });
const as = (role, id, permissions = {}, department_id = null) => ({ user: { id }, membership: { role, department_id }, company: { id: 'c', permissions } });

test('what counts as money', () => {
  ['₹', '$', '₹ lakh', 'Rs', 'rupees', 'EUR'].forEach((unit) => assert.ok(isMoney({ source: 'ENTRIES', unit }), unit));
  assert.ok(isMoney({ source: 'SALES', unit: null }));
  ['orders', 'visits', 'cars', 'hours', '', null].forEach((unit) => assert.ok(!isMoney({ source: 'ENTRIES', unit }), String(unit)));
});

test('someone with a part sees that part, and not one figure of the rest', () => {
  const goal = cutDown(goalOf([money()]), 'ravi');
  assert.deepEqual([goal.keyResults[0].progress.value, goal.keyResults[0].target_value, goal.progress.progress_pct, goal.progress.health, goal.earlier], [5000, 10000, 50, 'ON_TRACK', []]);
  assert.ok(!/(\d)\1{5}|900000|86/.test(JSON.stringify(goal)), JSON.stringify(goal));
  assert.equal(cutDown(goalOf([money()]), 'someone'), null);
  const open = cutDown(goalOf([money({ shares: [part('ravi', 5000, null, { progress_pct: null, health: null })] })]), 'ravi');
  assert.deepEqual([open.keyResults[0].target_value, open.keyResults[0].progress.target, open.progress.health], [null, null, null]);
});

test('other numbers of the same goal stay, and whoever types a number sees it', () => {
  const visits = { id: 'v', source: 'TASKS_DONE', unit: null, aim: 'REACH', weight: 1, owner_id: null, shares: [], progress: { progress_pct: 20, health: 'OFF_TRACK' } };
  const goal = cutDown(goalOf([money(), visits]), 'someone');
  assert.deepEqual([goal.keyResults, goal.progress.progress_pct, goal.progress.key_result_count, goal.earlier], [[visits], 20, 1, []]);
  const typed = money({ source: 'CHECKIN', owner_id: 'ravi' });
  assert.equal(cutDown(goalOf([typed]), 'ravi').keyResults[0], typed);
});

test('managers, whoever runs the goal and its owner see all of it', async () => {
  tables = { departments: [{ id: 'd1', manager_id: 'lead' }], company_members: [{ user_id: 'ravi', department_id: 'd1' }] };
  const company = goalOf([money({ shares: [] })]);
  const team = { ...company, level: 'DEPARTMENT', department_id: 'd1' };
  const own = { ...company, level: 'INDIVIDUAL', owner_id: 'ravi' };
  const sees = async (req, goal) => (await goalViewer(req, [goal]))(goal) === goal;
  const rows = [
    [as('OWNER', 'o', { GOALS_MONEY: 'OWNER' }), true, true, true], [as('MANAGER', 'm'), true, true, true],
    [as('MANAGER', 'm', { GOALS_MONEY: 'ADMIN' }), false, false, false], [as('MANAGER', 'm', { GOALS_MONEY: 'ADMIN' }, 'd1'), false, true, true],
    [as('EMPLOYEE', 'x'), false, false, false], [as('EMPLOYEE', 'x', { GOALS_MONEY: 'EMPLOYEE' }), true, true, true],
    [as('EMPLOYEE', 'lead'), false, true, true], [as('EMPLOYEE', 'ravi'), false, false, true], [as('EMPLOYEE', 'boss'), true, true, false],
  ];
  for (const [req, ...expected] of rows) assert.deepEqual([await sees(req, company), await sees(req, team), await sees(req, own)], expected, `${req.membership.role} ${req.user.id}`);
});

test('a goal that is only named has no name for whoever may not open it', async () => {
  const numbers = [{ source: 'SALES', unit: '₹', owner_id: null, shares: [{ user_id: 'ravi' }] }];
  tables = { departments: [], objectives: [{ id: 'g', title: 'Sales of 9 lakh', owner_id: 'boss', level: 'COMPANY', numbers }, { id: 'h', title: 'Be on time', owner_id: 'boss', level: 'COMPANY', numbers: [{ source: 'ON_TIME', unit: null, shares: [] }] }] };
  const names = async (id, role = 'EMPLOYEE') => Object.values(await goalNames(as(role, id), ['g', 'h', null])).map((g) => [g.title, Boolean(g.hidden)]);
  assert.deepEqual(await names('x'), [['A money goal', true], ['Be on time', false]]);
  for (const [id, role] of [['ravi'], ['boss'], ['m', 'MANAGER']]) assert.deepEqual(await names(id, role), [['Sales of 9 lakh', false], ['Be on time', false]]);
});
