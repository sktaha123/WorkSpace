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
    if (action === 'insert') {
      if (table === 'attendance' && db.attendance.some((r) => r.user_id === payload.user_id && r.date === payload.date)) {
        return { data: null, error: { code: '23505', message: 'duplicate' } };
      }
      const row = { id: `new-${(next += 1)}`, ...payload };
      db[table].push(row);
      return { data: one ? row : [row], error: null };
    }
    const rows = db[table].filter((row) => filters.every((f) => f(row)));
    if (action === 'update') rows.forEach((row) => Object.assign(row, payload));
    if (action === 'delete') db[table] = db[table].filter((row) => !rows.includes(row));
    return { data: one ? rows[0] || null : rows, count: rows.length, error: null };
  };
  const filter = (f) => { filters.push(f); return b; };
  const b = {
    select: () => b,
    eq: (k, v) => filter((r) => r[k] === v),
    in: (k, v) => filter((r) => v.includes(r[k])),
    is: (k, v) => filter((r) => (r[k] ?? null) === v),
    not: (k, _op, v) => filter((r) => (r[k] ?? null) !== v),
    lt: (k, v) => filter((r) => r[k] < v),
    insert: (p) => { action = 'insert'; payload = p; return b; },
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

const projects = require('../controllers/project.controller');
const departments = require('../controllers/department.controller');
const attendance = require('../controllers/attendance.controller');
const { loadTeam } = require('../utils/departments');
const { isDay } = require('../utils/input');

const id = (n) => `${String(n).repeat(8)}-0000-4000-8000-000000000000`;
const [COMPANY, OTHER_COMPANY, OWNER, LEAD, MINE, OTHER] = [1, 2, 3, 4, 5, 6].map(id);
const [DESIGN, SALES, PROJECT, FOREIGN, LEAVE, OWN_DAY] = [7, 8, 9, 'a', 'b', 'c'].map(id);
const { clock, addDays } = require('../utils/clock');
const daysAgo = (n) => addDays(clock().today, -n);
const PAST = daysAgo(3);
const MARKED = daysAgo(4);

const reset = () => {
  Object.keys(db).forEach((k) => delete db[k]);
  db.projects = [
    { id: PROJECT, company_id: COMPANY, name: 'Site', priority: 'LOW', due_date: null, deadline: '2026-02-01', budget: 5 },
    { id: FOREIGN, company_id: OTHER_COMPANY, name: 'Theirs' },
  ];
  db.departments = [
    { id: DESIGN, company_id: COMPANY, name: 'Design', manager_id: LEAD },
    { id: SALES, company_id: COMPANY, name: 'Sales', manager_id: null },
  ];
  db.company_members = [[OWNER, null, 'OWNER'], [LEAD, DESIGN, 'EMPLOYEE'], [MINE, DESIGN, 'EMPLOYEE'], [OTHER, SALES, 'EMPLOYEE']]
    .map(([user_id, department_id, role]) => ({ id: user_id, company_id: COMPANY, user_id, department_id, role, status: 'ACTIVE' }));
  db.objectives = [];
  db.notifications = [];
  db.leaves = [{ id: LEAVE, company_id: COMPANY, user_id: MINE, status: 'PENDING' }];
  db.attendance = [{ id: OWN_DAY, company_id: COMPANY, user_id: MINE, date: MARKED, clock_in: `${MARKED}T09:00:00Z`, clock_out: null, status: 'PRESENT' }];
};
test.beforeEach(reset);

const call = async (handler, { role = 'OWNER', user = OWNER, params = {}, body = {} } = {}) => {
  const res = { code: 200, body: null, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
  const team = role === 'EMPLOYEE' ? await loadTeam(COMPANY, user) : { departmentIds: new Set(), userIds: new Set() };
  await handler({ company: { id: COMPANY }, membership: { role }, user: { id: user }, params, body, query: {}, team }, res);
  return res;
};
const member = (userId) => db.company_members.find((m) => m.user_id === userId);

test('editing a project changes only what was sent', async () => {
  const res = await call(projects.updateProject, { params: { projectId: PROJECT }, body: { name: ' Shop ', priority: 'high' } });
  assert.equal(res.code, 200);
  assert.deepEqual(db.projects[0], { id: PROJECT, company_id: COMPANY, name: 'Shop', priority: 'HIGH', due_date: null, deadline: '2026-02-01', budget: 5 });
});

test('clearing a project deadline clears both columns the screens read', async () => {
  await call(projects.updateProject, { params: { projectId: PROJECT }, body: { deadline: '' } });
  assert.equal(db.projects[0].due_date || db.projects[0].deadline, null);
});

test('a project edit refuses bad values and other companies', async () => {
  for (const body of [{ name: ' ' }, { priority: 'URGENT' }, { deadline: '2026-02-31' }, { budget: 'lots' }, { budget: -1 }, {}]) {
    assert.equal((await call(projects.updateProject, { params: { projectId: PROJECT }, body })).code, 400, JSON.stringify(body));
  }
  assert.equal((await call(projects.updateProject, { params: { projectId: FOREIGN }, body: { name: 'Mine now' } })).code, 404);
  assert.equal(db.projects[1].name, 'Theirs');
});

test('deleting a project never reaches another company', async () => {
  assert.equal((await call(projects.deleteProject, { params: { projectId: FOREIGN } })).code, 404);
  assert.equal((await call(projects.deleteProject, { params: { projectId: 'nope' } })).code, 404);
  assert.equal((await call(projects.deleteProject, { params: { projectId: PROJECT } })).code, 200);
  assert.deepEqual(db.projects.map((p) => p.id), [FOREIGN]);
});

test('a new department manager joins the department, and the earlier one stays in it', async () => {
  const res = await call(departments.updateDepartment, { params: { departmentId: DESIGN }, body: { managerId: OTHER } });
  assert.equal(res.code, 200);
  assert.equal(db.departments[0].manager_id, OTHER);
  assert.equal(member(OTHER).department_id, DESIGN);
  assert.equal(member(LEAD).department_id, DESIGN);
  assert.equal(member(OTHER).role, 'EMPLOYEE');
});

test('renaming a department does not move its manager', async () => {
  member(LEAD).department_id = SALES;
  await call(departments.updateDepartment, { params: { departmentId: DESIGN }, body: { name: 'Studio', managerId: LEAD } });
  assert.equal(db.departments[0].name, 'Studio');
  assert.equal(member(LEAD).department_id, SALES);
});

test('a department can lose its manager, and cannot get a stranger', async () => {
  assert.equal((await call(departments.updateDepartment, { params: { departmentId: DESIGN }, body: { managerId: id('f') } })).code, 400);
  await call(departments.updateDepartment, { params: { departmentId: DESIGN }, body: { managerId: '' } });
  assert.equal(db.departments[0].manager_id, null);
});

test('deleting a department keeps its people, and is refused while it has goals', async () => {
  db.objectives = [{ id: 'o', company_id: COMPANY, department_id: DESIGN }];
  const refused = await call(departments.deleteDepartment, { params: { departmentId: DESIGN } });
  assert.equal(refused.code, 409);
  assert.match(refused.body.message, /1 goal,/);
  assert.equal(member(MINE).department_id, DESIGN);
  db.objectives = [];
  assert.equal((await call(departments.deleteDepartment, { params: { departmentId: DESIGN } })).code, 200);
  assert.equal(member(MINE).department_id, null);
  assert.equal(member(OTHER).department_id, SALES);
});

test('only the person who asked can cancel a leave request, and only while it waits', async () => {
  const params = { leaveId: LEAVE };
  assert.equal((await call(attendance.cancelLeave, { params })).code, 404);
  db.leaves[0].status = 'APPROVED';
  assert.equal((await call(attendance.cancelLeave, { params, role: 'EMPLOYEE', user: MINE })).code, 409);
  db.leaves[0].status = 'PENDING';
  assert.equal((await call(attendance.cancelLeave, { params, role: 'EMPLOYEE', user: MINE })).code, 200);
  assert.equal(db.leaves.length, 0);
});

test('an Owner can mark someone present, with no made-up hours, and the person is told', async () => {
  assert.equal((await call(attendance.addMissedDay, { body: { userId: OTHER, date: PAST } })).code, 201);
  assert.equal(db.attendance[1].clock_in, null);
  assert.deepEqual(db.notifications.map((n) => n.user_id), [OTHER]);
});

test('attendance is open for today and the 7 days before it, and closed after that', async () => {
  assert.equal((await call(attendance.addMissedDay, { body: { userId: MINE, date: daysAgo(0) } })).code, 201);
  assert.equal((await call(attendance.addMissedDay, { body: { userId: MINE, date: daysAgo(7) } })).code, 201);
  assert.equal((await call(attendance.addMissedDay, { body: { userId: MINE, date: daysAgo(8) } })).code, 403);
  db.attendance.push({ id: id('d'), company_id: COMPANY, user_id: MINE, date: daysAgo(8), clock_in: null, status: 'PRESENT' });
  assert.equal((await call(attendance.removeMissedDay, { params: { attendanceId: id('d') } })).code, 403);
  assert.equal(db.attendance.length, 4);
});

test('only an Owner reaches the routes that mark other people, unless the company changed it', async () => {
  const router = require('../routes/attendance.routes');
  const layers = router.stack.filter((l) => l.route?.path.startsWith('/missed-days'));
  assert.equal(layers.length, 2);
  for (const { route } of layers) {
    const guard = route.stack[3].handle; // after authenticateToken, checkCompanyAccess and withTeam
    for (const role of ['OWNER', 'ADMIN', 'MANAGER', 'EMPLOYEE']) {
      let passed = false;
      const res = { status(c) { this.code = c; return this; }, json() {} };
      guard({ user: { id: OWNER }, membership: { role }, company: { id: COMPANY } }, res, () => { passed = true; });
      assert.equal(passed, role === 'OWNER', role);
      if (!passed) assert.equal(res.code, 403);
      passed = false;
      guard({ user: { id: OWNER }, membership: { role }, company: { id: COMPANY, permissions: { ATTENDANCE_MARK: 'MANAGER' } } }, res, () => { passed = true; });
      assert.equal(passed, role !== 'EMPLOYEE', role);
    }
  }
});

test('a missed day must be a real day that has happened, for an active member, and never replaces a record', async () => {
  for (const body of [{ userId: MINE, date: '2999-01-01' }, { userId: MINE, date: '2026-02-30' }, { userId: id('f'), date: PAST }, { date: PAST }]) {
    assert.equal((await call(attendance.addMissedDay, { body })).code, 400, JSON.stringify(body));
  }
  assert.equal((await call(attendance.addMissedDay, { body: { userId: MINE, date: MARKED } })).code, 409);
  assert.equal(db.attendance[0].clock_in, `${MARKED}T09:00:00Z`);
});

test('only a day added by hand can be taken back', async () => {
  db.attendance.push({ id: id('d'), company_id: COMPANY, user_id: MINE, date: PAST, clock_in: null, status: 'PRESENT' });
  assert.equal((await call(attendance.removeMissedDay, { params: { attendanceId: OWN_DAY } })).code, 409);
  assert.equal((await call(attendance.removeMissedDay, { params: { attendanceId: id('d') } })).code, 200);
  assert.deepEqual(db.attendance.map((a) => a.id), [OWN_DAY]);
});

test('the nightly job closes real sessions and leaves days added by hand without hours', async () => {
  db.attendance.push({ id: id('d'), company_id: COMPANY, user_id: MINE, date: PAST, clock_in: null, clock_out: null, status: 'PRESENT' });
  assert.equal(await attendance.autoClosePreviousDayAttendance(), 1);
  assert.equal(db.attendance[0].auto_closed, true);
  assert.equal(db.attendance[1].clock_out, null);
});

test('isDay accepts only real calendar days', () => {
  assert.equal(isDay('2028-02-29'), true);
  for (const bad of ['2026-02-29', '2026-1-5', '2026-01-05T00:00:00Z', null, 20260105]) assert.equal(isDay(bad), false);
});
