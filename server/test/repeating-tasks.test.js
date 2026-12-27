const test = require('node:test');
const assert = require('node:assert/strict');

// A small in-memory stand-in for the parts of the Supabase client these routes and the job use.
const db = {};
let next = 0;
let failOn = null;
const query = (table) => {
  const filters = [];
  let action = 'select';
  let payload;
  let one = false;
  let max = Infinity;
  let sort = null;
  const result = () => {
    db[table] ||= [];
    if (failOn === `${action} ${table}`) return { data: null, error: { message: 'down' } };
    let rows = db[table].filter((row) => filters.every((f) => f(row)));
    if (action === 'insert' || action === 'upsert') {
      const added = [].concat(payload).map((row) => ({ id: `00000000-0000-4000-8000-${String(next += 1).padStart(12, '0')}`, ...(table === 'task_repeats' && { paused: false }), ...row }));
      if (table === 'tasks' && added.some((a) => a.repeat_id && db.tasks.some((t) => t.repeat_id === a.repeat_id && t.repeat_on === a.repeat_on))) {
        return { data: null, error: { code: '23505', message: 'duplicate' } };
      }
      db[table].push(...added);
      return { data: one ? added[0] : added, error: null };
    }
    if (action === 'update') rows.forEach((row) => Object.assign(row, payload));
    if (action === 'delete') db[table] = db[table].filter((row) => !rows.includes(row));
    if (sort) rows = [...rows].sort((a, b) => (a[sort[0]] < b[sort[0]] ? -1 : 1) * (sort[1] ? 1 : -1));
    rows = rows.slice(0, max).map((r) => ({ ...r }));
    return { data: one ? rows[0] || null : rows, count: rows.length, error: null };
  };
  const filter = (f) => { filters.push(f); return b; };
  const b = {
    select: () => b,
    order: (k, { ascending }) => { sort = [k, ascending]; return b; },
    limit: (n) => { max = n; return b; },
    eq: (k, v) => filter((r) => r[k] === v),
    neq: (k, v) => filter((r) => r[k] !== v),
    in: (k, v) => filter((r) => v.includes(r[k])),
    lte: (k, v) => filter((r) => r[k] <= v),
    insert: (p) => { action = 'insert'; payload = p; return b; },
    upsert: (p) => { action = 'upsert'; payload = p; return b; },
    update: (p) => { action = 'update'; payload = p; return b; },
    delete: () => { action = 'delete'; return b; },
    single: () => { one = true; return b; },
    maybeSingle: () => { one = true; return b; },
    then: (ok, fail) => Promise.resolve().then(result).then(ok, fail),
  };
  return b;
};
const supabasePath = require.resolve('../config/supabase');
require.cache[supabasePath] = { id: supabasePath, filename: supabasePath, loaded: true, exports: { supabaseAdmin: { from: query } } };

const { nextAfter, plan, readSchedule } = require('../utils/repeats');
const { makeRepeatingTasks } = require('../jobs/repeating-tasks');
const { createTask, updateTaskStatus } = require('../controllers/task.controller');
const { getRepeats, updateRepeat, deleteRepeat } = require('../controllers/repeat.controller');
const { clock, addDays } = require('../utils/clock');

const id = (n) => `${String(n).repeat(8)}-0000-4000-8000-000000000000`;
const [COMPANY, OWNER, LEAD, ANA, BEN, PROJECT, REPEAT, GOAL, CYCLE] = [1, 2, 3, 4, 5, 6, 7, 8, 9].map(id);
const at = (day, time = '04:00') => new Date(`${day}T${time}:00Z`); // 4:00 is 9:30 in India
const week = (...weekdays) => ({ frequency: 'WEEK', weekdays, month_day: null });
const month = (day) => ({ frequency: 'MONTH', weekdays: null, month_day: day });

test.beforeEach(() => {
  failOn = null;
  Object.keys(db).forEach((k) => delete db[k]);
  Object.assign(db, {
    companies: [{ id: COMPANY, status: 'ACTIVE' }],
    company_members: [[OWNER, 'OWNER'], [LEAD, 'EMPLOYEE'], [ANA, 'EMPLOYEE'], [BEN, 'EMPLOYEE']].map(([user_id, role]) => ({ company_id: COMPANY, user_id, role, status: 'ACTIVE' })),
    projects: [{ id: PROJECT, name: 'Office', company_id: COMPANY }],
    project_members: [], profiles: [{ id: ANA, name: 'Ana' }], tasks: [], subtasks: [], task_repeats: [], notifications: [],
    objectives: [{ id: GOAL, company_id: COMPANY, status: 'ACTIVE', cycle_id: CYCLE }],
    okr_cycles: [{ id: CYCLE, company_id: COMPANY, status: 'ACTIVE' }],
  });
});
const repeats = (more) => { db.task_repeats.push({ id: REPEAT, company_id: COMPANY, project_id: PROJECT, title: 'Report', priority: 'medium', effort_points: 1, permissions: {}, assigned_to: ANA, created_by: OWNER, paused: false, ...week(5), next_due: '2027-01-01', next_on: '2026-12-26', ...more }); };
const dues = () => db.tasks.map((t) => t.deadline);
const call = async (fn, { user = OWNER, role = 'OWNER', params = {}, body = {}, team = [] } = {}) => {
  const res = { status(c) { this.code = c; return this; }, json(b) { this.body = b; } };
  await fn({ user: { id: user }, membership: { role }, seniors: new Set(), company: { id: COMPANY }, team: { userIds: new Set(team), departmentIds: new Set() }, params, body }, res);
  return res;
};

test('the days of a weekly repeat', () => { // 25 December 2026 is a Friday
  assert.equal(nextAfter(week(5), '2026-12-25'), '2027-01-01');
  assert.equal(nextAfter(week(1, 3, 5), '2026-12-25'), '2026-12-28');
  assert.equal(nextAfter(week(1, 2, 3, 4, 5, 6, 7), '2026-12-31'), '2027-01-01');
  assert.equal(nextAfter(week(7), '2026-12-25'), '2026-12-27');
});

test('a month without the day uses its last day, and then goes back', () => {
  const days = ['2026-12-31'];
  for (let i = 0; i < 4; i += 1) days.push(nextAfter(month(31), days.at(-1)));
  assert.deepEqual(days, ['2026-12-31', '2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30']);
  assert.equal(nextAfter(month(29), '2028-02-01'), '2028-02-29');
  assert.equal(nextAfter(month(5), '2026-12-05'), '2027-01-05');
  assert.equal(nextAfter(month(5), '2026-12-04'), '2026-12-05');
});

test('a task appears up to six days early, never before the previous one was due', () => {
  assert.deepEqual(plan(week(5), '2026-12-25', '2026-12-25'), { next_due: '2027-01-01', next_on: '2026-12-26' });
  assert.deepEqual(plan(week(1, 2, 3, 4, 5, 6, 7), '2026-12-25', '2026-12-25'), { next_due: '2026-12-26', next_on: '2026-12-26' });
  assert.deepEqual(plan(month(5), '2026-12-05', '2026-12-05'), { next_due: '2027-01-05', next_on: '2026-12-30' });
  assert.deepEqual(plan(week(5), '2026-11-06', '2026-12-28'), { next_due: '2027-01-01', next_on: '2026-12-26' });
});

test('a schedule is checked', () => {
  assert.deepEqual(readSchedule({ frequency: 'WEEK', weekdays: [5, 1, 5] }, '2026-12-25').value, week(1, 5));
  assert.deepEqual(readSchedule({ frequency: 'MONTH' }, '2026-12-31').value, month(31));
  for (const bad of [null, {}, { frequency: 'DAY' }, { frequency: 'WEEK' }, { frequency: 'WEEK', weekdays: [] }, { frequency: 'WEEK', weekdays: [0] }, { frequency: 'WEEK', weekdays: ['1'] }]) {
    assert.ok(readSchedule(bad, '2026-12-25').error);
  }
});

test('creating a repeating task makes the first one and plans the next', async () => {
  const { today } = clock();
  const body = { projectId: PROJECT, assignedTo: ANA, title: 'Report', priority: 'HIGH', deadline: today, repeat: { frequency: 'WEEK', weekdays: [1, 2, 3, 4, 5, 6, 7] } };
  assert.equal((await call(createTask, { body: { ...body, deadline: '' } })).code, 400);
  assert.equal((await call(createTask, { body: { ...body, repeat: { frequency: 'WEEK', weekdays: [] } } })).code, 400);
  assert.equal(db.task_repeats.length, 0);
  assert.equal((await call(createTask, { body })).code, 201);
  const [repeat] = db.task_repeats;
  assert.deepEqual([repeat.next_due, repeat.next_on, repeat.priority, repeat.created_by], [addDays(today, 1), addDays(today, 1), 'high', OWNER]);
  assert.deepEqual([db.tasks[0].repeat_id, db.tasks[0].repeat_on], [repeat.id, today]);
  assert.equal((await call(createTask, { body: { ...body, repeat: null, deadline: '' } })).code, 201);
  assert.equal(db.task_repeats.length, 1);
  failOn = 'insert tasks';
  assert.equal((await call(createTask, { body })).code, 500);
  assert.equal(db.task_repeats.length, 1); // no repeat without its first task
});

test('a task can be for a customer and without a project, also when it repeats', async () => {
  const { today } = clock();
  const body = { assignedTo: ANA, title: 'Clean the filters', deadline: today, customer: ' Sharma Clinic ', repeat: { frequency: 'WEEK', weekdays: [1, 2, 3, 4, 5, 6, 7] } };
  assert.equal((await call(createTask, { body })).code, 201);
  assert.deepEqual([db.tasks[0].customer, db.tasks[0].project_id], ['Sharma Clinic', null]);
  assert.match(db.notifications[0].message, /gave you 'Clean the filters' for Sharma Clinic\.$/);
  await makeRepeatingTasks(null, at(addDays(today, 1)));
  assert.deepEqual(db.tasks.map((t) => [t.customer, t.project_id]), [['Sharma Clinic', null], ['Sharma Clinic', null]]);
  assert.equal(db.project_members.length, 0);
  assert.equal((await call(createTask, { body: { ...body, customer: 'x'.repeat(81) } })).code, 400);
  assert.equal((await call(createTask, { body: { ...body, projectId: GOAL } })).code, 404, 'a project that is not there');
});

test('whoever does a task cannot rewrite it, unless allowed', async () => {
  const make = async (permissions) => (await call(createTask, { body: { assignedTo: ANA, title: 'Clean 10', permissions } })).body.task;
  const rename = async (task) => (await call(updateTaskStatus, { user: ANA, role: 'EMPLOYEE', params: { taskId: task.id }, body: { title: 'Clean 5' } })).code;
  assert.equal(await rename(await make()), 403);
  assert.equal(db.tasks[0].title, 'Clean 10');
  assert.equal(await rename(await make({ can_edit_task: true })), 200);
});

test('a manager corrects a task, and whoever has it is told', async () => {
  const task = (await call(createTask, { body: { assignedTo: ANA, title: 'Fix fan', deadline: '2027-01-05' } })).body.task;
  const edit = (body, who = {}) => call(updateTaskStatus, { params: { taskId: task.id }, body, ...who });
  const told = () => db.notifications.splice(0).map((n) => [n.user_id, n.title, n.message]);
  told();
  assert.equal((await edit({ title: ' Fix the fan ', deadline: '', customer: 'Green Cafe', projectId: PROJECT })).code, 200);
  assert.deepEqual([db.tasks[0].title, db.tasks[0].deadline, db.tasks[0].customer, db.tasks[0].project_id], ['Fix the fan', null, 'Green Cafe', PROJECT]);
  assert.deepEqual(told(), [[ANA, 'Task changed', "Someone changed the title, due date and customer of 'Fix the fan'."]]);
  assert.deepEqual(db.project_members.map((m) => m.user_id), [ANA]);
  await edit({ priority: 'HIGH' });
  assert.deepEqual(told(), []);
  await edit({ assignedTo: BEN });
  assert.deepEqual(told().map(([user, title]) => [user, title]), [[BEN, 'New task'], [ANA, 'Task given to someone else']]);
  assert.equal((await edit({ title: ' ' })).code, 400);
  assert.equal((await edit({ projectId: GOAL })).code, 404);
  const ben = { user: BEN, role: 'EMPLOYEE' };
  for (const body of [{ customer: 'Other' }, { projectId: '' }, { deadline: '2027-02-01' }]) assert.equal((await edit(body, ben)).code, 403);
  const lead = { user: LEAD, role: 'EMPLOYEE', team: [BEN] };
  assert.equal((await edit({ customer: 'Metro' }, lead)).code, 200);
  assert.equal((await edit({ assignedTo: ANA }, lead)).code, 403);
});

test('the next task is made once, in time, with the steps of the last one', async () => {
  repeats({ objective_id: GOAL, priority: 'high' });
  db.tasks.push({ id: 'old', repeat_id: REPEAT, repeat_on: '2026-12-25', deadline: '2026-12-25' });
  db.subtasks.push({ task_id: 'old', title: 'Second', created_at: '2', status: 'TODO' }, { task_id: 'old', title: 'First', created_at: '1', status: 'COMPLETED' });
  assert.equal(await makeRepeatingTasks(null, at('2026-12-25')), 0); // the day before it appears
  assert.equal(await makeRepeatingTasks(null, at('2026-12-26', '03:29')), 0); // 8:59
  const heard = [];
  const io = { to: (room) => ({ emit: (event) => heard.push([room, event]) }) };
  assert.equal(await makeRepeatingTasks(io, at('2026-12-26', '03:30')), 1);
  assert.equal(await makeRepeatingTasks(io, at('2026-12-26', '03:35')), 0);
  const task = db.tasks[1];
  assert.deepEqual([task.title, task.deadline, task.status, task.priority, task.assigned_to, task.objective_id], ['Report', '2027-01-01', 'TODO', 'high', ANA, GOAL]);
  assert.deepEqual(db.subtasks.slice(2).map((s) => [s.task_id, s.title, s.status]), [[task.id, 'First', 'TODO'], [task.id, 'Second', 'TODO']]);
  assert.deepEqual([db.task_repeats[0].next_due, db.task_repeats[0].next_on], ['2027-01-08', '2027-01-02']);
  assert.deepEqual([db.notifications.length, db.notifications[0].message, db.notifications[0].user_id], [1, "'Report' is due Friday 1 January.", ANA]);
  assert.deepEqual(heard, [[`user_${ANA}`, 'notification'], [`company_${COMPANY}`, 'company_changed']]);
  assert.equal(db.project_members[0].user_id, ANA);
});

test('a daily task comes every day, and one alert covers several', async () => {
  repeats({ ...week(1, 2, 3, 4, 5, 6, 7), next_due: '2026-12-28', next_on: '2026-12-28' });
  repeats({ id: id('a'), title: 'Clean', ...week(1, 2), next_due: '2026-12-28', next_on: '2026-12-28' });
  assert.deepEqual([await makeRepeatingTasks(null, at('2026-12-28')), await makeRepeatingTasks(null, at('2026-12-29')), await makeRepeatingTasks(null, at('2026-12-30'))], [2, 2, 2]);
  assert.deepEqual(db.notifications.map((n) => [n.title, n.message]), [
    ['2 new tasks', "'Report' and 'Clean'."], ['2 new tasks', "'Report' and 'Clean'."], ['2 new tasks', "'Report' and 'Clean'."],
  ]);
  assert.equal(await makeRepeatingTasks(null, at('2026-12-31')), 1); // Clean is already there for Monday
  assert.equal(db.notifications.at(-1).message, "'Report' is due today.");
});

test('missed days are skipped', async () => {
  repeats({ next_due: '2026-11-06', next_on: '2026-10-31' });
  repeats({ id: id('b'), ...month(5), next_due: '2026-11-05', next_on: '2026-10-30' });
  assert.equal(await makeRepeatingTasks(null, at('2026-12-28')), 1);
  assert.deepEqual(dues(), ['2027-01-01']);
  assert.deepEqual([db.task_repeats[1].next_due, db.task_repeats[1].next_on], ['2027-01-05', '2026-12-30']); // not its time yet
});

test('a task that is already there is not made or announced again', async () => {
  repeats();
  db.tasks.push({ id: 'x', repeat_id: REPEAT, repeat_on: '2027-01-01', deadline: '2027-01-01' });
  assert.equal(await makeRepeatingTasks(null, at('2026-12-28')), 0);
  assert.deepEqual([db.tasks.length, db.notifications.length, db.task_repeats[0].next_due], [1, 0, '2027-01-08']);
});

test('a failure is tried again', async () => {
  repeats();
  failOn = 'insert tasks';
  assert.equal(await makeRepeatingTasks(null, at('2026-12-28')), 0);
  assert.equal(db.task_repeats[0].next_due, '2027-01-01');
  failOn = null;
  assert.equal(await makeRepeatingTasks(null, at('2026-12-28')), 1);
});

test('someone who left: it pauses and the one who set it up is told once', async () => {
  repeats();
  db.company_members.find((m) => m.user_id === ANA).status = 'INACTIVE';
  await makeRepeatingTasks(null, at('2026-12-28'));
  await makeRepeatingTasks(null, at('2026-12-28'));
  assert.deepEqual([db.tasks.length, db.task_repeats[0].paused, db.notifications.map((n) => [n.user_id, n.type])], [0, true, [[OWNER, 'TASK_REPEAT_PAUSED']]]);
});

test('paused repeats and suspended companies make nothing, and a closed goal is left out', async () => {
  repeats({ paused: true });
  assert.equal(await makeRepeatingTasks(null, at('2026-12-28')), 0);
  Object.assign(db.task_repeats[0], { paused: false, objective_id: GOAL });
  db.companies[0].status = 'SUSPENDED';
  assert.equal(await makeRepeatingTasks(null, at('2026-12-28')), 0);
  db.companies[0].status = 'ACTIVE';
  db.okr_cycles[0].status = 'CLOSED';
  assert.equal(await makeRepeatingTasks(null, at('2026-12-28')), 1);
  assert.equal(db.tasks[0].objective_id, null);
});

test('changing a repeat', async () => {
  const { today } = clock();
  const far = addDays(today, 40);
  repeats({ next_due: far, next_on: addDays(far, -6) });
  const change = (body, more) => call(updateRepeat, { params: { repeatId: REPEAT }, body, ...more });
  const row = () => db.task_repeats[0];
  assert.equal((await change({ title: ' Weekly report ', priority: 'HIGH', assignedTo: BEN })).code, 200);
  assert.deepEqual([row().title, row().priority, row().assigned_to, row().next_due], ['Weekly report', 'high', BEN, far]);
  for (const bad of [{}, { title: ' ' }, { priority: 'x' }, { assignedTo: id(0) }, { nextDue: addDays(today, -1) }, { nextDue: 'x' }, { schedule: {} }, { paused: 'yes' }]) assert.equal((await change(bad)).code, 400);

  db.tasks.push({ id: 'x', repeat_id: REPEAT, repeat_on: today, deadline: today });
  assert.equal((await change({ nextDue: today })).code, 400);
  await change({ schedule: { frequency: 'WEEK', weekdays: [1, 2, 3, 4, 5, 6, 7] } });
  assert.deepEqual([row().next_due, row().next_on], [addDays(today, 1), addDays(today, 1)]);
  await change({ schedule: { frequency: 'MONTH' }, nextDue: far });
  assert.deepEqual([row().month_day, row().weekdays, row().next_due], [Number(far.slice(8)), null, far]);
  await change({ nextDue: addDays(far, 1) });
  assert.equal(row().month_day, Number(addDays(far, 1).slice(8)));

  await change({ paused: true });
  assert.deepEqual([row().paused, row().next_due], [true, addDays(far, 1)]);
  await change({ paused: false });
  assert.deepEqual([row().paused, row().next_due], [false, addDays(far, 1)]); // still to come, so it stays
  Object.assign(row(), { paused: true, assigned_to: null });
  assert.equal((await change({ paused: false })).code, 400);
  Object.assign(row(), { ...week(1, 2, 3, 4, 5, 6, 7), next_due: '2026-01-01', next_on: '2026-01-01' });
  assert.equal((await change({ paused: false, assignedTo: ANA })).code, 200);
  assert.equal(row().next_due, addDays(today, 1)); // the days it was paused are skipped
});

test('a department manager reaches only the repeats they made', async () => {
  repeats();
  const lead = { user: LEAD, role: 'EMPLOYEE', team: [ANA], params: { repeatId: REPEAT } };
  assert.equal((await call(getRepeats, lead)).body.repeats.length, 0);
  assert.equal((await call(updateRepeat, { ...lead, body: { title: 'x' } })).code, 404);
  assert.equal((await call(deleteRepeat, lead)).code, 404);
  db.task_repeats[0].created_by = LEAD;
  assert.equal((await call(getRepeats, lead)).body.repeats[0].assignee.name, 'Ana');
  assert.equal((await call(updateRepeat, { ...lead, body: { assignedTo: BEN } })).code, 403);
  assert.equal((await call(deleteRepeat, lead)).code, 200);
  assert.equal(db.task_repeats.length, 0);
});

test('a task of several days a week is left out on a closed day, a weekly or monthly one is not', async () => {
  db.holidays = [{ company_id: COMPANY, day: '2026-12-25' }];
  const daily = [1, 2, 3, 4, 5, 6, 7];
  repeats({ weekdays: daily, next_due: '2026-12-25', next_on: '2026-12-25' });
  assert.equal(await makeRepeatingTasks(null, at('2026-12-25')), 0);
  assert.deepEqual([db.task_repeats[0].next_due, db.task_repeats[0].next_on], ['2026-12-26', '2026-12-26']);
  assert.equal(await makeRepeatingTasks(null, at('2026-12-26')), 1);
  db.task_repeats = [];
  repeats({ id: id(8), next_due: '2026-12-25', next_on: '2026-12-25' });
  repeats({ id: id(9), ...month(25), next_due: '2026-12-25', next_on: '2026-12-25' });
  assert.equal(await makeRepeatingTasks(null, at('2026-12-25')), 2);
});
