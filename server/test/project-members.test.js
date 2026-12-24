const test = require('node:test');
const assert = require('node:assert/strict');

// A small in-memory stand-in for the parts of the Supabase client these routes use.
const db = {};
const query = (table) => {
  const filters = [];
  let action = 'select';
  let payload;
  let options = {};
  let one = false;
  const rows = () => db[table].filter((row) => filters.every((f) => f(row)));
  const result = () => {
    if (action === 'upsert') {
      [].concat(payload).forEach((row) => {
        const found = db[table].find((r) => r.project_id === row.project_id && r.user_id === row.user_id);
        if (!found) db[table].push({ ...row });
        else if (!options.ignoreDuplicates) Object.assign(found, row);
      });
      return { data: null, error: null };
    }
    const data = rows();
    if (action === 'delete') db[table] = db[table].filter((row) => !data.includes(row));
    return { data: one ? data[0] || null : data, count: data.length, error: null };
  };
  const b = {
    select: () => b,
    order: () => b,
    eq: (k, v) => { filters.push((r) => r[k] === v); return b; },
    neq: (k, v) => { filters.push((r) => r[k] !== v); return b; },
    in: (k, v) => { filters.push((r) => v.includes(r[k])); return b; },
    upsert: (p, o = {}) => { action = 'upsert'; payload = p; options = o; return b; },
    delete: () => { action = 'delete'; return b; },
    single: () => { one = true; return b; },
    maybeSingle: () => { one = true; return b; },
    then: (ok, fail) => Promise.resolve(result()).then(ok, fail),
  };
  return b;
};
const supabasePath = require.resolve('../config/supabase');
require.cache[supabasePath] = { id: supabasePath, filename: supabasePath, loaded: true, exports: { supabaseAdmin: { from: query } } };

const controller = require('../controllers/project.controller');
const { addProjectMembers } = require('../utils/projects');

const id = (n) => `${String(n).repeat(8)}-0000-4000-8000-000000000000`;
const COMPANY = id(1);
const OTHER_COMPANY = id(2);
const OWNER = id(3);
const WORKER = id(4);
const OUTSIDER = id(5);
const PROJECT = id(6);
const FOREIGN_PROJECT = id(7);

const reset = () => {
  db.projects = [
    { id: PROJECT, company_id: COMPANY, name: 'Site', tasks: [] },
    { id: FOREIGN_PROJECT, company_id: OTHER_COMPANY, name: 'Theirs', tasks: [] },
  ];
  db.project_members = [{ project_id: PROJECT, user_id: OWNER, role: 'LEAD' }];
  db.company_members = [OWNER, WORKER].map((user_id) => ({ id: user_id, company_id: COMPANY, user_id, status: 'ACTIVE' }));
  db.profiles = [{ id: OWNER, name: 'Olu' }, { id: WORKER, name: 'Wen' }];
  db.tasks = [];
};

const call = async (handler, { role = 'OWNER', user = OWNER, params = {}, body = {} } = {}) => {
  const res = { code: 200, body: null, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
  await handler({ company: { id: COMPANY }, membership: { role }, user: { id: user }, params, body }, res);
  return res;
};

test('adding people records them and keeps the lead as lead', async () => {
  reset();
  const res = await call(controller.addMembers, { params: { projectId: PROJECT }, body: { userIds: [WORKER, OWNER] } });
  assert.equal(res.code, 200);
  assert.deepEqual(res.body.members.map((m) => [m.user_id, m.role]), [[OWNER, 'LEAD'], [WORKER, 'MEMBER']]);
});

test('someone outside the company cannot be added', async () => {
  reset();
  const res = await call(controller.addMembers, { params: { projectId: PROJECT }, body: { userIds: [OUTSIDER] } });
  assert.equal(res.code, 400);
  assert.equal(db.project_members.length, 1);
});

test('another company\'s project cannot be changed or read', async () => {
  reset();
  const params = { projectId: FOREIGN_PROJECT, userId: OWNER };
  assert.equal((await call(controller.addMembers, { params, body: { userIds: [WORKER] } })).code, 404);
  assert.equal((await call(controller.removeMember, { params })).code, 404);
  assert.equal((await call(controller.getProjectById, { params })).code, 404);
});

test('a person with open tasks stays on the project until the tasks move', async () => {
  reset();
  await addProjectMembers(PROJECT, [WORKER]);
  db.tasks = [{ id: id(8), company_id: COMPANY, project_id: PROJECT, assigned_to: WORKER, status: 'TODO' }];
  const params = { projectId: PROJECT, userId: WORKER };

  const blocked = await call(controller.removeMember, { params });
  assert.equal(blocked.code, 409);
  assert.match(blocked.body.message, /1 open task/);

  db.tasks[0].status = 'COMPLETED';
  db.task_repeats = [{ id: id(9), project_id: PROJECT, assigned_to: WORKER, paused: false }];
  assert.match((await call(controller.removeMember, { params })).body.message, /repeating tasks/);
  db.task_repeats[0].paused = true;
  assert.equal((await call(controller.removeMember, { params })).code, 200);
  assert.deepEqual(db.project_members.map((m) => m.user_id), [OWNER]);
  assert.equal((await call(controller.removeMember, { params })).code, 404);
});

test('an employee sees only projects they are on or have open work in', async () => {
  reset();
  const asWorker = { role: 'EMPLOYEE', user: WORKER, params: { projectId: PROJECT } };
  assert.deepEqual((await call(controller.getProjects, asWorker)).body.projects, []);
  assert.equal((await call(controller.getProjectById, asWorker)).code, 404);

  db.tasks = [{ id: id(8), company_id: COMPANY, project_id: PROJECT, assigned_to: WORKER, status: 'TODO' }];
  assert.equal((await call(controller.getProjectById, asWorker)).code, 200);

  db.tasks = [];
  await addProjectMembers(PROJECT, [WORKER]);
  assert.deepEqual((await call(controller.getProjects, asWorker)).body.projects.map((p) => p.id), [PROJECT]);
});

test('managers see every project of their company', async () => {
  reset();
  const res = await call(controller.getProjects, { role: 'MANAGER', user: WORKER });
  assert.deepEqual(res.body.projects.map((p) => p.id), [PROJECT]);
});
