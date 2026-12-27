const test = require('node:test');
const assert = require('node:assert/strict');

// A small in-memory stand-in for the parts of the Supabase client these routes use.
const db = {};
let next = 0;
const query = (table) => {
  const filters = [];
  let action = 'select';
  let payload;
  let one = false;
  const result = () => {
    db[table] = db[table] || [];
    const rows = db[table].filter((row) => filters.every((f) => f(row)));
    if (action === 'insert' || action === 'upsert') {
      const added = [].concat(payload).map((row) => ({ id: `new-${(next += 1)}`, ...row }));
      db[table].push(...added);
      return { data: one ? added[0] : added, error: null };
    }
    if (action === 'update') rows.forEach((row) => Object.assign(row, payload));
    if (action === 'delete') db[table] = db[table].filter((row) => !rows.includes(row));
    return { data: one ? rows[0] || null : rows, count: rows.length, error: null };
  };
  const b = {
    select: () => b,
    order: () => b,
    limit: () => b,
    range: () => b,
    eq: (k, v) => { filters.push((r) => r[k] === v); return b; },
    neq: (k, v) => { filters.push((r) => r[k] !== v); return b; },
    in: (k, v) => { filters.push((r) => v.includes(r[k])); return b; },
    insert: (p) => { action = 'insert'; payload = p; return b; },
    upsert: (p) => { action = 'upsert'; payload = p; return b; },
    update: (p) => { action = 'update'; payload = p; return b; },
    delete: () => { action = 'delete'; return b; },
    single: () => { one = true; return b; },
    maybeSingle: () => { one = true; return b; },
    then: (ok, fail) => Promise.resolve(result()).then(ok, fail),
  };
  return b;
};
const supabasePath = require.resolve('../config/supabase');
require.cache[supabasePath] = { id: supabasePath, filename: supabasePath, loaded: true, exports: { supabaseAdmin: { from: query } } };

const tasks = require('../controllers/task.controller');
const attendance = require('../controllers/attendance.controller');
const departments = require('../controllers/department.controller');
const { loadTeam } = require('../utils/departments');
const { allowLead } = require('../utils/permissions');
const { canAccessTask } = require('../utils/access');

const id = (n) => `${String(n).repeat(8)}-0000-4000-8000-000000000000`;
const COMPANY = id(1);
const LEAD = id(2); // Employee who manages Design
const MINE = id(3); // Employee in Design
const OTHER = id(4); // Employee in another department
const DESIGN = id(5);
const SALES = id(6);
const PROJECT = id(7);
const HIDDEN = id(8); // a project the lead does not belong to

const reset = () => {
  Object.keys(db).forEach((k) => delete db[k]);
  db.departments = [
    { id: DESIGN, company_id: COMPANY, manager_id: LEAD },
    { id: SALES, company_id: COMPANY, manager_id: null },
  ];
  db.company_members = [[LEAD, DESIGN], [MINE, DESIGN], [OTHER, SALES]].map(([user_id, department_id]) => (
    { id: user_id, company_id: COMPANY, user_id, department_id, role: 'EMPLOYEE', status: 'ACTIVE' }
  ));
  db.projects = [{ id: PROJECT, company_id: COMPANY, name: 'Site' }, { id: HIDDEN, company_id: COMPANY, name: 'Secret' }];
  db.project_members = [{ project_id: PROJECT, user_id: LEAD, role: 'MEMBER' }];
  db.tasks = [
    { id: id('a'), company_id: COMPANY, title: 'Mine', assigned_to: MINE, created_by: LEAD, status: 'REVIEW', project_id: PROJECT },
    { id: id('b'), company_id: COMPANY, title: 'Other', assigned_to: OTHER, created_by: OTHER, status: 'REVIEW', project_id: PROJECT },
    { id: id('c'), company_id: COMPANY, title: 'Own', assigned_to: LEAD, created_by: OTHER, status: 'REVIEW', project_id: PROJECT },
  ];
  db.leaves = [MINE, OTHER, LEAD].map((user_id, i) => ({ id: `leave-${i}`, company_id: COMPANY, user_id, status: 'PENDING' }));
};

const call = async (handler, { role = 'EMPLOYEE', user = LEAD, params = {}, body = {} } = {}) => {
  const res = { code: 200, body: null, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
  const team = role === 'EMPLOYEE' ? await loadTeam(COMPANY, user) : { departmentIds: new Set(), userIds: new Set() };
  await handler({ company: { id: COMPANY }, membership: { role }, user: { id: user }, params, body, query: {}, team }, res);
  return res;
};
const newTask = (assignedTo, projectId = PROJECT) => ({ body: { projectId, title: 'Draw', assignedTo } });

test('a team is the members of the departments you manage, never yourself', async () => {
  reset();
  assert.deepEqual([...(await loadTeam(COMPANY, LEAD)).userIds], [MINE]);
  assert.equal((await loadTeam(COMPANY, MINE)).departmentIds.size, 0);
});

test('a department manager creates tasks only for their people, in their projects', async () => {
  reset();
  assert.equal((await call(tasks.createTask, newTask(MINE))).code, 201);
  assert.equal((await call(tasks.createTask, newTask(OTHER))).code, 403);
  assert.equal((await call(tasks.createTask, newTask(LEAD))).code, 403, 'not for themself');
  assert.equal((await call(tasks.createTask, newTask(MINE, HIDDEN))).code, 403);
  assert.equal((await call(tasks.createTask, newTask(MINE, ''))).code, 201, 'a task needs no project');
  assert.equal((await call(tasks.createTask, newTask(OTHER, ''))).code, 403);
});

test('an employee who manages nothing is refused', () => {
  let status;
  const res = { status(c) { status = c; return this; }, json() { return this; } };
  allowLead('TASKS_GIVE')({ user: {}, membership: { role: 'EMPLOYEE' }, team: { departmentIds: new Set() } }, res, () => {});
  assert.equal(status, 403);
});

test('review is limited to their people, and never their own work', async () => {
  reset();
  const review = (taskId) => call(tasks.reviewTaskVerification, { params: { taskId }, body: { action: 'APPROVE' } });
  assert.equal((await review(id('b'))).code, 404);
  assert.equal((await review(id('c'))).code, 403);
  assert.equal((await review(id('a'))).code, 200);
});

test('pending reviews list only their people', async () => {
  reset();
  const res = await call(tasks.getPendingVerifications);
  assert.deepEqual(res.body.verifications.map((t) => t.title), ['Mine']);
});

test('they see their people’s tasks, not another department’s', async () => {
  reset();
  const team = await loadTeam(COMPANY, LEAD);
  const req = { user: { id: LEAD }, membership: { role: 'EMPLOYEE' }, team };
  assert.equal(canAccessTask(req, { assigned_to: MINE }), true);
  assert.equal(canAccessTask(req, { assigned_to: OTHER }), false);
  const res = await call(tasks.getTasks);
  assert.deepEqual(res.body.tasks.map((t) => t.title).sort(), ['Mine', 'Own']);
});

test('a task cannot be handed to someone outside the department', async () => {
  reset();
  const res = await call(tasks.updateTaskStatus, { params: { taskId: id('a') }, body: { assignedTo: OTHER } });
  assert.equal(res.code, 403);
});

test('they delete only tasks they created', async () => {
  reset();
  assert.equal((await call(tasks.deleteTask, { params: { taskId: id('b') } })).code, 404);
  assert.equal((await call(tasks.deleteTask, { params: { taskId: id('a') } })).code, 200);
});

test('leave: their people only, never their own', async () => {
  reset();
  const decide = (leaveId) => call(attendance.reviewLeave, { params: { leaveId }, body: { status: 'APPROVED' } });
  assert.equal((await decide('leave-1')).code, 404);
  assert.equal((await decide('leave-2')).code, 403);
  assert.equal((await decide('leave-0')).code, 200);
  const res = await call(attendance.getLeaves);
  assert.deepEqual(res.body.leaves.map((l) => l.user_id).sort(), [LEAD, MINE]);
});

test('naming a department manager does not change their company role', async () => {
  reset();
  const res = await call(departments.createDepartment, { role: 'OWNER', user: id(9), body: { name: 'Ops', managerId: OTHER } });
  assert.equal(res.code, 201);
  const member = db.company_members.find((m) => m.user_id === OTHER);
  assert.equal(member.role, 'EMPLOYEE');
  assert.equal(member.department_id, res.body.department.id);
});
