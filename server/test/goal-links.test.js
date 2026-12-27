const test = require('node:test');
const assert = require('node:assert/strict');

// A small in-memory stand-in for the parts of the Supabase client these routes use.
const db = {};
const query = (table) => {
  const filters = [];
  let action = 'select';
  let payload;
  let one = false;
  const result = () => {
    db[table] = db[table] || [];
    if (action === 'insert' || action === 'upsert') {
      const added = [].concat(payload).map((p) => ({ id: 'new', ...p }));
      db[table].push(...added);
      return { data: one ? added[0] : added, error: null };
    }
    const rows = db[table].filter((r) => filters.every((f) => f(r)));
    if (action === 'update') rows.forEach((r) => Object.assign(r, payload));
    return { data: one ? rows[0] || null : rows, count: rows.length, error: null };
  };
  const filter = (f) => { filters.push(f); return b; };
  const b = {
    select: () => b,
    eq: (k, v) => filter((r) => r[k] === v),
    neq: (k, v) => filter((r) => r[k] !== v),
    in: (k, v) => filter((r) => v.includes(r[k])),
    is: (k, v) => filter((r) => (r[k] ?? null) === v),
    insert: (p) => { action = 'insert'; payload = p; return b; },
    upsert: (p) => { action = 'upsert'; payload = p; return b; },
    update: (p) => { action = 'update'; payload = p; return b; },
    single: () => { one = true; return b; },
    maybeSingle: () => { one = true; return b; },
    then: (ok, fail) => Promise.resolve(result()).then(ok, fail),
  };
  return b;
};
const supabasePath = require.resolve('../config/supabase');
require.cache[supabasePath] = { id: supabasePath, filename: supabasePath, loaded: true, exports: { supabaseAdmin: { from: query } } };

const { readGoalLink, withGoals, workBehind } = require('../utils/goals');
const tasks = require('../controllers/task.controller');
const projects = require('../controllers/project.controller');

const id = (n) => `${String(n).repeat(8)}-0000-4000-8000-000000000000`;
const [COMPANY, OTHER_COMPANY, OWNER, WORKER, OTHER] = [1, 2, 3, 4, 5].map(id);
const [GOAL, SECOND, ARCHIVED, CLOSED, FOREIGN] = [6, 7, 8, 9, 'a'].map(id);
const [SITE, SHOP, OPEN_CYCLE, CLOSED_CYCLE] = ['b', 'c', 'd', 'e'].map(id);
const T = Object.fromEntries(['inherits', 'own', 'elsewhere', 'moved'].map((name, i) => [name, `0000000${i}-0000-4000-8000-000000000000`]));

test.beforeEach(() => {
  Object.keys(db).forEach((k) => delete db[k]);
  db.okr_cycles = [{ id: OPEN_CYCLE, company_id: COMPANY, status: 'ACTIVE' }, { id: CLOSED_CYCLE, company_id: COMPANY, status: 'CLOSED' }];
  db.objectives = [
    { id: GOAL, company_id: COMPANY, title: 'Grow', status: 'ACTIVE', cycle_id: OPEN_CYCLE },
    { id: SECOND, company_id: COMPANY, title: 'Hire', status: 'DRAFT', cycle_id: OPEN_CYCLE },
    { id: ARCHIVED, company_id: COMPANY, title: 'Old', status: 'ARCHIVED', cycle_id: OPEN_CYCLE },
    { id: CLOSED, company_id: COMPANY, title: 'Last year', status: 'ACTIVE', cycle_id: CLOSED_CYCLE },
    { id: FOREIGN, company_id: OTHER_COMPANY, title: 'Theirs', status: 'ACTIVE', cycle_id: OPEN_CYCLE },
  ];
  db.projects = [{ id: SITE, company_id: COMPANY, name: 'Site', objective_id: GOAL }, { id: SHOP, company_id: COMPANY, name: 'Shop', objective_id: null }];
  db.project_members = [{ project_id: SHOP, user_id: WORKER }];
  db.company_members = [OWNER, WORKER, OTHER].map((user_id) => ({ id: user_id, company_id: COMPANY, user_id, status: 'ACTIVE' }));
  db.profiles = [];
  db.notifications = [];
  const task = (name, more) => ({ id: T[name], title: name, company_id: COMPANY, status: 'TODO', deadline: null, assigned_to: OTHER, project_id: SITE, objective_id: null, permissions: { can_edit_task: true }, ...more });
  db.tasks = [
    task('inherits', { deadline: '2020-01-01T00:00:00+00:00' }),
    task('own', { project_id: SHOP, objective_id: GOAL, status: 'COMPLETED', deadline: '2020-01-01T00:00:00+00:00', assigned_to: WORKER }),
    task('elsewhere', { project_id: SHOP }),
    task('moved', { objective_id: SECOND }),
  ];
});

const reqOf = (role, user, more = {}) => ({ company: { id: COMPANY }, membership: { role }, user: { id: user }, seniors: new Set(), params: {}, body: {}, query: {}, team: { departmentIds: new Set(), userIds: new Set() }, ...more });
const call = async (handler, req) => {
  const res = { code: 200, body: null, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
  await handler(req, res);
  return res;
};

test('a goal can be linked only when it is open and in this company', async () => {
  assert.deepEqual(await readGoalLink(COMPANY, GOAL), { value: GOAL });
  assert.deepEqual(await readGoalLink(COMPANY, SECOND), { value: SECOND });
  for (const wrong of [ARCHIVED, CLOSED, FOREIGN, 'nope']) assert.ok((await readGoalLink(COMPANY, wrong)).error, wrong);
  assert.deepEqual(await readGoalLink(COMPANY, ''), { value: null });
  assert.deepEqual(await readGoalLink(COMPANY, undefined), { value: undefined });
  // Saving a form again must not fail because its goal was archived meanwhile.
  assert.deepEqual(await readGoalLink(COMPANY, ARCHIVED, ARCHIVED), { value: ARCHIVED });
});

test('a task helps its own goal, else its project\'s', async () => {
  const project = { objective_id: GOAL };
  const [a, b, c] = await withGoals(reqOf('EMPLOYEE', WORKER), [{ projects: project }, { objective_id: SECOND, projects: project }, { projects: null }]);
  assert.deepEqual([a.goal?.title, b.goal?.title, c.goal], ['Grow', 'Hire', null]);
});

test('the work behind a goal counts tasks from its projects and its own, and not tasks moved to another goal', async () => {
  const work = await workBehind(reqOf('OWNER', OWNER), GOAL);
  assert.deepEqual(work.tasks.map((t) => t.title).sort(), ['inherits', 'own']);
  assert.deepEqual([work.projectCount, work.taskCount, work.doneCount, work.lateCount], [1, 2, 1, 1]); // done work is never late
  assert.deepEqual((await workBehind(reqOf('OWNER', OWNER), SECOND)).tasks.map((t) => t.title), ['moved']);
});

test('an employee gets the totals, but only the names of their own work', async () => {
  const work = await workBehind(reqOf('EMPLOYEE', WORKER), GOAL);
  assert.deepEqual([work.projectCount, work.taskCount], [1, 2]);
  assert.deepEqual(work.tasks.map((t) => t.title), ['own']);
  assert.deepEqual(work.projects, []);
  const lead = await workBehind(reqOf('EMPLOYEE', WORKER, { team: { departmentIds: new Set(['d']), userIds: new Set([OTHER]) } }), GOAL);
  assert.equal(lead.tasks.length, 2);
});

test('a project can be linked and unlinked', async () => {
  const edit = (body) => call(projects.updateProject, reqOf('MANAGER', OWNER, { params: { projectId: SHOP }, body }));
  assert.equal((await edit({ objectiveId: GOAL })).code, 200);
  assert.equal(db.projects[1].objective_id, GOAL);
  await edit({ name: 'Store' });
  assert.equal(db.projects[1].objective_id, GOAL);
  await edit({ objectiveId: '' });
  assert.equal(db.projects[1].objective_id, null);
  assert.equal((await edit({ objectiveId: FOREIGN })).code, 400);
});

test('a task link follows the rule for editing the task', async () => {
  const link = (role, user, objectiveId) => call(tasks.updateTaskStatus, reqOf(role, user, { params: { taskId: T.own }, body: { objectiveId } }));
  assert.equal((await link('EMPLOYEE', WORKER, SECOND)).code, 200);
  assert.equal(db.tasks[1].objective_id, SECOND);
  assert.equal(db.tasks[1].status, 'COMPLETED');
  db.tasks[1].permissions = { can_edit_task: false };
  assert.equal((await link('EMPLOYEE', WORKER, null)).code, 403);
  assert.equal((await link('EMPLOYEE', WORKER, SECOND)).code, 200); // unchanged
  assert.equal((await link('MANAGER', OWNER, null)).code, 200);
  assert.equal(db.tasks[1].objective_id, null);
  assert.equal((await link('MANAGER', OWNER, ARCHIVED)).code, 400);
});

test('a new task can name a goal, and not one from another company', async () => {
  const create = (objectiveId) => call(tasks.createTask, reqOf('OWNER', OWNER, { body: { projectId: SITE, title: 'New', assignedTo: OWNER, objectiveId } }));
  assert.equal((await create(SECOND)).code, 201);
  assert.equal(db.tasks.at(-1).objective_id, SECOND);
  assert.equal((await create('')).code, 201);
  assert.equal(db.tasks.at(-1).objective_id, null);
  assert.equal((await create(FOREIGN)).code, 400);
});
