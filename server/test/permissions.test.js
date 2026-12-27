const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const id = (n) => `${String(n).repeat(8)}-0000-4000-8000-000000000000`;
const C = id(9);
// Two of each step, a department manager, their person, and someone outside the department.
const [OWNER, ADMIN, ADMIN2, MANAGER, MANAGER2, LEAD, MINE, OTHER] = [1, 2, 3, 4, 5, 6, 7, 8].map(id);
const ROLES = { [OWNER]: 'OWNER', [ADMIN]: 'ADMIN', [ADMIN2]: 'ADMIN', [MANAGER]: 'MANAGER', [MANAGER2]: 'MANAGER', [LEAD]: 'EMPLOYEE', [MINE]: 'EMPLOYEE', [OTHER]: 'EMPLOYEE' };
const DESIGN = id('a');
const TASK = id('b');
const STEP = id('c');
const LEAVE = id('d');

const db = {};
const told = [];
const copy = (rows) => rows.map((r) => ({ ...r }));
const query = (table) => {
  const filters = []; let one = false; let patch = null; let added = null; let gone = false;
  const b = {
    select: () => b, order: () => b, limit: () => b, range: () => b, single: () => { one = true; return b; }, maybeSingle: () => { one = true; return b; },
    eq: (k, v) => { filters.push((r) => r[k] === v); return b; }, neq: (k, v) => { filters.push((r) => r[k] !== v); return b; },
    in: (k, v) => { filters.push((r) => [...v].includes(r[k])); return b; },
    insert: (rows) => { added = [].concat(rows).map((r) => ({ id: id('e'), ...r })); (db[table] ||= []).push(...added); return b; },
    update: (row) => { patch = row; return b; }, delete: () => { gone = true; return b; },
    then: (ok, fail) => {
      const rows = added || (db[table] || []).filter((r) => filters.every((f) => f(r)));
      if (patch) rows.forEach((r) => Object.assign(r, patch));
      if (gone) db[table] = db[table].filter((r) => !rows.includes(r));
      return Promise.resolve({ data: one ? copy(rows)[0] || null : copy(rows), count: rows.length, error: null }).then(ok, fail);
    },
  };
  return b;
};
const stub = (file, exports) => { const full = require.resolve(file); require.cache[full] = { id: full, filename: full, loaded: true, exports }; };
stub('../config/supabase', { supabaseAdmin: { from: query } });
stub('../utils/notify', { tell: async (_, people, notice) => told.push({ people, ...notice }) });
stub('../utils/push', { pushTo: () => {}, pushNotification: () => {} });

const { PERMISSIONS, LADDER, roleHas, changed } = require('../config/permissions');
const { canFor, allow, allowLead, decidersFor } = require('../utils/permissions');
const { withTeam } = require('../utils/departments');
const tasks = require('../controllers/task.controller');
const attendance = require('../controllers/attendance.controller');
const company = require('../controllers/company.controller');
const { clock } = require('../utils/clock');

test.beforeEach(() => {
  Object.keys(db).forEach((k) => delete db[k]);
  told.length = 0;
  Object.assign(db, {
    companies: [{ id: C, permissions: {} }],
    company_members: Object.entries(ROLES).map(([user_id, role]) => ({ company_id: C, user_id, role, status: 'ACTIVE', department_id: [LEAD, MINE].includes(user_id) ? DESIGN : null })),
    departments: [{ id: DESIGN, company_id: C, manager_id: LEAD }],
    tasks: [], subtasks: [], leaves: [], attendance: [], profiles: [], holidays: [],
  });
});

const res = () => ({ code: 200, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } });
const reqAs = async (user, { permissions = {}, ...more } = {}) => {
  const req = { user: { id: user, name: 'Someone' }, membership: { role: ROLES[user] }, company: { id: C, permissions }, params: {}, body: {}, query: {}, ...more };
  await withTeam(req, res(), () => {});
  return req;
};
const call = async (handler, user, more) => { const r = res(); await handler(await reqAs(user, more), r); return r; };
const passes = async (guard, user, permissions) => { let ok = false; guard(await reqAs(user, { permissions }), res(), () => { ok = true; }); return ok; };

test('the server and the screens have the same list', async () => {
  const client = await import(pathToFileURL(path.join(__dirname, '../../client/src/utils/permissions.js')));
  const listed = Object.fromEntries(client.PERMISSION_GROUPS.flatMap((g) => g.items).map(({ id: key, usual, choices }) => [key, { usual, choices }]));
  assert.deepEqual(listed, PERMISSIONS);
  for (const { usual, choices } of Object.values(PERMISSIONS)) assert.ok(choices.includes(usual) && choices[0] === 'OWNER' && choices.every((c) => LADDER.includes(c)));
  for (const key of Object.keys(PERMISSIONS)) for (const role of ['OWNER', 'ADMIN', 'MANAGER', 'EMPLOYEE']) assert.equal(client.roleHas({}, role, key), roleHas({}, role, key));
});

test('every answer gives a permission to that step and above, and to nobody below', async () => {
  const people = { OWNER, ADMIN, MANAGER, LEAD, EMPLOYEE: MINE };
  for (const [key, { choices }] of Object.entries(PERMISSIONS)) {
    for (const level of choices) {
      for (const [step, user] of Object.entries(people)) {
        const enough = LADDER.indexOf(step) >= LADDER.indexOf(level);
        assert.equal(await passes(allowLead(key), user, { [key]: level }), enough, `${key} ${level}: ${step}`);
        assert.equal(await passes(allow(key), user, { [key]: level }), enough && !(level === 'LEAD' && step === 'LEAD'), `${key} ${level} whole company: ${step}`);
      }
    }
  }
});

test('what a company cannot choose counts as the usual answer', () => {
  assert.equal(roleHas({ permissions: { PEOPLE_MANAGE: 'EMPLOYEE' } }, 'EMPLOYEE', 'PEOPLE_MANAGE'), false);
  assert.equal(roleHas({ permissions: null }, 'ADMIN', 'PEOPLE_MANAGE'), true);
  assert.ok(changed({}, { NOPE: 'OWNER' }).error);
  assert.ok(changed({}, { constructor: 'OWNER' }).error);
  assert.ok(changed({}, { PEOPLE_MANAGE: 'MANAGER' }).error);
  for (const bad of [undefined, null, {}, [], 'x']) assert.ok(changed({}, bad).error);
  assert.deepEqual(changed({ permissions: { HOLIDAYS: 'ADMIN' } }, { LEAVE_RULES: 'ADMIN' }).value, { HOLIDAYS: 'ADMIN', LEAVE_RULES: 'ADMIN' });
  assert.deepEqual(changed({ permissions: { HOLIDAYS: 'ADMIN' } }, { HOLIDAYS: 'OWNER' }).value, {}); // back to usual
});

test('saving keeps the other answers, and the route is for the Owner', async () => {
  const r = await call(company.updatePermissions, OWNER, { permissions: { HOLIDAYS: 'ADMIN' }, body: { changes: { TASKS_GIVE: 'MANAGER' } } });
  assert.equal(r.code, 200);
  assert.deepEqual(db.companies[0].permissions, { HOLIDAYS: 'ADMIN', TASKS_GIVE: 'MANAGER' });
  assert.equal((await call(company.updatePermissions, OWNER, { body: { changes: { TASKS_GIVE: 'EMPLOYEE' } } })).code, 400);
  const { route } = require('../routes/company.routes').stack.find((l) => l.route?.path === '/:companyId/permissions');
  for (const user of [ADMIN, MANAGER, LEAD, MINE]) assert.equal(await passes(route.stack[2].handle, user, {}), false);
  assert.equal(await passes(route.stack[2].handle, OWNER, {}), true);
});

test('you decide only about people below you', async () => {
  const may = async (user) => { const req = await reqAs(user); return [OWNER, ADMIN2, MANAGER2, LEAD, MINE, OTHER, user].map((who) => canFor(req, 'LEAVE_DECIDE', who)); };
  assert.deepEqual(await may(OWNER), [true, true, true, true, true, true, true]);
  assert.deepEqual(await may(ADMIN), [false, false, true, true, true, true, false]);
  assert.deepEqual(await may(MANAGER), [false, false, false, true, true, true, false]);
  assert.deepEqual(await may(LEAD), [false, false, false, false, true, false, false]);
  assert.deepEqual(await may(MINE), [false, false, false, false, false, false, false]);
  // When it is not known who is above them, the answer is no.
  assert.equal(canFor({ user: { id: MANAGER }, membership: { role: 'MANAGER' }, company: {} }, 'LEAVE_DECIDE', MINE), false);
});

test('marking someone else present: the Owner, unless they gave it to others, and never for someone above', async () => {
  const today = clock().today;
  const mark = (user, userId, permissions) => { db.attendance = []; return call(attendance.addMissedDay, user, { permissions, body: { userId, date: today } }).then((r) => r.code); };
  assert.equal(await mark(OWNER, MINE), 201);
  for (const user of [ADMIN, MANAGER, LEAD, MINE]) for (const who of [OTHER, OWNER, user]) assert.equal(await mark(user, who), 403);
  const given = { ATTENDANCE_MARK: 'LEAD' };
  assert.equal(await mark(MANAGER, OTHER, given), 201);
  assert.equal(await mark(LEAD, MINE, given), 201);
  for (const [user, who] of [[LEAD, OTHER], [LEAD, LEAD], [MANAGER, OWNER], [MANAGER, MANAGER2], [MANAGER, MANAGER], [MINE, OTHER]]) assert.equal(await mark(user, who, given), 403);
  // The same for taking a mark back.
  db.attendance = [{ id: id('f'), company_id: C, user_id: OWNER, date: today, clock_in: null }];
  assert.equal((await call(attendance.removeMissedDay, MANAGER, { permissions: given, params: { attendanceId: id('f') } })).code, 403);
  assert.equal(db.attendance.length, 1);
});

test('leave: a manager does not decide about another manager, and only those who can are asked', async () => {
  const review = (user, who) => { db.leaves = [{ id: LEAVE, company_id: C, user_id: who, status: 'PENDING', start_date: '2027-01-04', end_date: '2027-01-04' }]; return call(attendance.reviewLeave, user, { params: { leaveId: LEAVE }, body: { status: 'APPROVED' } }).then((r) => r.code); };
  assert.equal(await review(MANAGER, MANAGER2), 403);
  assert.equal(await review(ADMIN, ADMIN2), 403);
  assert.equal(await review(MANAGER, MANAGER), 403);
  assert.equal(await review(ADMIN, MANAGER), 200);
  assert.equal(await review(LEAD, OTHER), 404);
  assert.equal(await review(LEAD, MINE), 200);
  const asked = async (who, permissions = {}) => (await decidersFor({ id: C, permissions }, 'LEAVE_DECIDE', who)).sort();
  assert.deepEqual(await asked(MANAGER), [OWNER, ADMIN, ADMIN2].sort());
  assert.deepEqual(await asked(ADMIN), [OWNER]);
  assert.deepEqual(await asked(MINE), [OWNER, ADMIN, ADMIN2, MANAGER, MANAGER2, LEAD].sort());
  assert.deepEqual(await asked(MINE, { LEAVE_DECIDE: 'ADMIN' }), [OWNER, ADMIN, ADMIN2].sort());
});

const task = (more) => { db.tasks = [{ id: TASK, company_id: C, title: 'Fix fan', status: 'IN_PROGRESS', assigned_to: MINE, created_by: OWNER, permissions: { requires_proof_of_work: true }, ...more }]; return db.tasks[0]; };
const change = (user, body, permissions) => call(tasks.updateTaskStatus, user, { permissions, params: { taskId: TASK }, body });

test('a manager with work from the Owner is the one who does it, not the one who decides', async () => {
  task({ assigned_to: MANAGER });
  assert.equal((await change(MANAGER, { deadline: '2027-05-01' })).code, 403);
  assert.equal((await change(MANAGER, { permissions: { requires_proof_of_work: false } })).code, 403);
  const sent = await change(MANAGER, { status: 'COMPLETED' });
  assert.deepEqual([sent.code, sent.body.requiresProof], [400, true]);
  assert.equal((await call(tasks.deleteTask, MANAGER, { params: { taskId: TASK } })).code, 403);
  assert.equal((await change(MANAGER2, { status: 'TODO' })).code, 403, 'nor someone on the same step');
  assert.equal((await change(ADMIN, { deadline: '2027-05-01' })).code, 200);
  // What they gave themselves they may change, but not approve.
  task({ assigned_to: MANAGER, created_by: MANAGER, permissions: {} });
  assert.equal((await change(MANAGER, { deadline: '2027-05-01' })).code, 200);
  await change(MANAGER, { status: 'COMPLETED' });
  assert.equal(db.tasks[0].status, 'REVIEW');
  assert.deepEqual(told.at(-1).people.sort(), [OWNER, ADMIN, ADMIN2].sort());
});

test('approving: people below you, and whoever you gave the work to', async () => {
  const review = (user, more) => { task({ status: 'REVIEW', ...more }); return call(tasks.reviewTaskVerification, user, { params: { taskId: TASK }, body: { action: 'APPROVE' } }).then((r) => r.code); };
  assert.equal(await review(MANAGER, { assigned_to: ADMIN }), 403);
  assert.equal(await review(MANAGER, { assigned_to: MANAGER2 }), 403);
  assert.equal(await review(MANAGER, { assigned_to: MANAGER2, created_by: MANAGER }), 200);
  assert.equal(await review(MANAGER, { assigned_to: MANAGER, created_by: MANAGER }), 403);
  assert.equal(await review(MANAGER, {}), 200);
  assert.equal(await review(OWNER, { assigned_to: OWNER }), 200);
  task({ status: 'REVIEW', assigned_to: MANAGER2 });
  assert.deepEqual((await call(tasks.getPendingVerifications, MANAGER)).body.verifications, []);
  assert.equal((await call(tasks.getPendingVerifications, ADMIN)).body.verifications[0].can_decide, true);
});

test('approved work stays approved', async () => {
  task({ status: 'COMPLETED' });
  db.subtasks = [{ id: STEP, company_id: C, task_id: TASK, title: 'Clean', status: 'COMPLETED', assigned_to: MINE, created_by: OWNER }];
  for (const status of ['TODO', 'REVIEW']) assert.equal((await change(MINE, { status })).code, 403);
  const tick = (user) => call(tasks.updateSubtask, user, { params: { subtaskId: STEP }, body: { status: 'TODO' } }).then((r) => r.code);
  assert.equal(await tick(MINE), 409);
  assert.equal(db.tasks[0].status, 'COMPLETED');
  assert.equal((await change(LEAD, { status: 'IN_PROGRESS' })).code, 200);
  // A step someone else wrote is not theirs to delete.
  const drop = (user) => call(tasks.deleteSubtask, user, { params: { subtaskId: STEP } }).then((r) => r.code);
  assert.equal(await drop(MINE), 403);
  assert.equal(await drop(OTHER), 403);
  assert.equal(await drop(LEAD), 200);
});

test('nobody makes a task that is already approved, and a stricter company is obeyed', async () => {
  const make = (user, body, permissions) => call(tasks.createTask, user, { permissions, body: { title: 'Fan', ...body } }).then((r) => r.code);
  assert.equal(await make(MANAGER, { assignedTo: MANAGER, status: 'COMPLETED' }), 400);
  assert.equal(await make(LEAD, { assignedTo: OTHER }), 403);
  // Approving can be kept to admins while managers still give out work.
  task({ status: 'REVIEW' });
  const strict = { TASKS_APPROVE: 'ADMIN' };
  await change(MANAGER, { status: 'COMPLETED' }, strict);
  assert.equal(db.tasks[0].status, 'REVIEW');
  assert.equal((await call(tasks.getPendingVerifications, MANAGER, { permissions: strict })).body.verifications.length, 0);
});
