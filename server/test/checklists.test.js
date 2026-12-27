const test = require('node:test');
const assert = require('node:assert/strict');

const db = {};
let failSteps = false;
let n = 0;
const query = (table) => {
  const filters = []; let one = false; let action = 'select'; let payload; let sort = null;
  const filter = (f) => { filters.push(f); return b; };
  const b = {
    select: () => b, limit: () => b,
    order: (k) => { sort = k; return b; },
    eq: (k, v) => filter((r) => r[k] === v),
    neq: (k, v) => filter((r) => r[k] !== v),
    in: (k, v) => filter((r) => v.includes(r[k])),
    single: () => { one = true; return b; },
    maybeSingle: () => { one = true; return b; },
    insert: (p) => { action = 'insert'; payload = [].concat(p); return b; },
    update: (p) => { action = 'update'; payload = p; return b; },
    delete: () => { action = 'delete'; return b; },
    then: (ok, fail) => {
      db[table] ||= [];
      let rows;
      if (action === 'insert') {
        if (failSteps && table === 'subtasks') return Promise.resolve({ data: null, error: { message: 'down' } }).then(ok, fail);
        rows = payload.map((p) => ({ id: `${String((n += 1)).padStart(8, '0')}-0000-4000-8000-000000000000`, ...p }));
        db[table].push(...rows);
      } else {
        rows = db[table].filter((r) => filters.every((f) => f(r)));
        if (action === 'update') rows.forEach((r) => Object.assign(r, payload));
        if (action === 'delete') db[table] = db[table].filter((r) => !rows.includes(r));
        if (sort) rows = [...rows].sort((x, y) => String(x[sort]).localeCompare(String(y[sort])));
      }
      return Promise.resolve({ data: one ? rows[0] || null : rows, count: rows.length, error: null }).then(ok, fail);
    },
  };
  return b;
};
const supabasePath = require.resolve('../config/supabase');
require.cache[supabasePath] = { id: supabasePath, filename: supabasePath, loaded: true, exports: { supabaseAdmin: { from: query } } };

const lists = require('../controllers/checklist.controller');
const tasks = require('../controllers/task.controller');
const { readSteps, inOrder } = require('../utils/steps');

const id = (k) => `${String(k).repeat(8)}-0000-4000-8000-000000000000`;
const [C, OWN, LEAD, ANA, TASK] = ['c', 1, 2, 3, 4].map(id);
const call = async (handler, { user = OWN, role = 'OWNER', team = [], params = {}, body = {} } = {}) => {
  const res = { code: 200, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
  await handler({ user: { id: user }, membership: { role }, seniors: new Set(), company: { id: C }, team: { userIds: new Set(team), departmentIds: new Set() }, query: {}, params, body }, res);
  return res;
};
const lead = { user: LEAD, role: 'EMPLOYEE', team: [ANA] };
const ana = { user: ANA, role: 'EMPLOYEE' };
const setUp = (permissions = { requires_steps: true }, more = {}) => {
  db.tasks = [{ id: TASK, company_id: C, title: 'Service', status: 'IN_PROGRESS', assigned_to: ANA, created_by: OWN, permissions, ...more }];
  db.subtasks = ['one', 'two'].map((title, i) => ({ id: id(i + 5), task_id: TASK, company_id: C, title, status: 'TODO', created_by: OWN, created_at: `2026-01-0${i + 1}` }));
};
const tick = (which, status = 'COMPLETED', who = ana) => call(tasks.updateSubtask, { ...who, params: { subtaskId: id(which) }, body: { status } });
const send = (who = ana) => call(tasks.updateTaskStatus, { ...who, params: { taskId: TASK }, body: { status: 'REVIEW' } });

test.beforeEach(() => {
  Object.keys(db).forEach((k) => delete db[k]);
  failSteps = false;
  db.companies = [{ id: C, name: 'Acme' }];
  db.company_members = [[OWN, 'OWNER'], [LEAD, 'EMPLOYEE'], [ANA, 'EMPLOYEE']].map(([user_id, role]) => ({ company_id: C, user_id, role, status: 'ACTIVE' }));
  setUp();
});

test('steps are cleaned and limited, and keep their order', () => {
  assert.deepEqual(readSteps([' a ', '', 'b']).value, ['a', 'b']);
  assert.deepEqual(readSteps(undefined).value, []);
  for (const bad of ['a', [1], Array(31).fill('x'), ['x'.repeat(161)]]) assert.ok(readSteps(bad).error);
  assert.deepEqual(inOrder([{ created_at: '2026-01-02' }, { created_at: '2026-01-01' }]).map((s) => s.created_at), ['2026-01-01', '2026-01-02']);
});

test('a checklist can be made, changed and deleted, by the right people', async () => {
  assert.equal((await call(lists.createChecklist, { body: { name: 'x', steps: [' '] } })).code, 400);
  assert.equal((await call(lists.createChecklist, { body: { name: ' ', steps: ['a'] } })).code, 400);
  const { checklist } = (await call(lists.createChecklist, { body: { name: 'AC service', steps: ['Filter', ''] } })).body;
  assert.deepEqual(checklist.steps, ['Filter']);
  const params = { checklistId: checklist.id };
  assert.deepEqual((await call(lists.getChecklists, lead)).body.checklists.map((c) => [c.name, c.can_change]), [['AC service', false]]);
  assert.equal((await call(lists.updateChecklist, { ...lead, params, body: { name: 'Mine', steps: ['a'] } })).code, 404);
  assert.equal((await call(lists.deleteChecklist, { ...lead, params })).code, 404);
  assert.equal((await call(lists.updateChecklist, { params, body: { name: 'AC', steps: ['a', 'b'] } })).code, 200);
  assert.equal(db.checklists[0].name, 'AC');
  db.checklists[0].company_id = id(9);
  assert.equal((await call(lists.deleteChecklist, { params })).code, 404, 'not of another company');
  db.checklists[0].company_id = C;
  assert.equal((await call(lists.deleteChecklist, { params })).code, 200);
  assert.equal(db.checklists.length, 0);
});

test('a new task gets the steps, and none is left behind without them', async () => {
  db.tasks = []; db.subtasks = [];
  const body = { title: 'AC', assignedTo: ANA, steps: ['Filter', 'Gas'], permissions: { requires_steps: true } };
  assert.equal((await call(tasks.createTask, { body })).code, 201);
  assert.deepEqual(inOrder(db.subtasks).map((s) => [s.title, s.status, s.task_id]), [['Filter', 'TODO', db.tasks[0].id], ['Gas', 'TODO', db.tasks[0].id]]);
  assert.equal((await call(tasks.createTask, { body: { ...body, steps: 'Filter' } })).code, 400);
  failSteps = true;
  assert.equal((await call(tasks.createTask, { body })).code, 500);
  assert.equal(db.tasks.length, 1);
});

test('the work cannot be sent before every step is ticked, with a photo or without', async () => {
  assert.equal((await send()).body.message, 'Tick the other 2 steps first.');
  await tick(5);
  assert.equal((await send()).body.message, 'Tick the last step first.');
  const verify = await call(tasks.submitTaskVerification, { ...ana, params: { taskId: TASK } });
  assert.deepEqual([verify.code, verify.body.message], [400, 'Tick the last step first.']);
  await tick(6);
  assert.equal(db.tasks[0].status, 'IN_PROGRESS', 'the last tick does not send it');
  assert.equal((await send()).code, 200);
  assert.equal(db.tasks[0].status, 'REVIEW');
  const late = await tick(5, 'TODO');
  assert.deepEqual([late.code, db.subtasks[0].status], [409, 'COMPLETED']);
});

test('who ticked a step and when is kept, and goes when it is unticked', async () => {
  await tick(5);
  assert.equal(db.subtasks[0].done_by, ANA);
  const at = db.subtasks[0].done_at;
  assert.ok(at);
  await tick(5, 'COMPLETED', {});
  assert.deepEqual([db.subtasks[0].done_by, db.subtasks[0].done_at], [ANA, at], 'ticking twice changes nothing');
  await tick(5, 'TODO');
  assert.deepEqual([db.subtasks[0].done_by, db.subtasks[0].done_at], [null, null]);
});

test('the person doing it cannot reword or remove a step that is not theirs', async () => {
  const rename = (who) => call(tasks.updateSubtask, { ...who, params: { subtaskId: id(5) }, body: { title: 'Easier' } });
  assert.equal((await rename(ana)).code, 403);
  assert.equal((await call(tasks.deleteSubtask, { ...ana, params: { subtaskId: id(5) } })).code, 403);
  assert.equal((await rename({})).code, 200);
});

test('a task without the rule works as before: the last tick sends it', async () => {
  setUp({});
  assert.equal((await send()).code, 200);
  setUp({});
  await tick(5);
  await tick(6);
  assert.equal(db.tasks[0].status, 'REVIEW');
});

test('a manager may still mark it done', async () => {
  assert.equal((await call(tasks.updateTaskStatus, { params: { taskId: TASK }, body: { status: 'COMPLETED' } })).code, 200);
  assert.equal(db.tasks[0].status, 'COMPLETED');
});
