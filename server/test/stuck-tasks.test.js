const test = require('node:test');
const assert = require('node:assert/strict');

const db = {};
const query = (table) => {
  const filters = []; let one = false; let write = null; let change = null;
  const b = {
    select: () => b,
    eq: (k, v) => { filters.push((r) => r[k] === v); return b; },
    in: (k, v) => { filters.push((r) => v.includes(r[k])); return b; },
    maybeSingle: () => { one = true; return b; },
    single: () => { one = true; return b; },
    insert: (rows) => { write = [].concat(rows); db[table].push(...write); return b; },
    update: (values) => { change = values; return b; },
    then: (ok, fail) => {
      const rows = write || db[table].filter((r) => filters.every((f) => f(r)));
      const copies = rows.map((r) => ({ ...(change ? Object.assign(r, change) : r) }));
      return Promise.resolve({ data: one ? copies[0] || null : copies, error: null }).then(ok, fail);
    },
  };
  return b;
};
const stub = (path, exports) => { const file = require.resolve(path); require.cache[file] = { id: file, filename: file, loaded: true, exports }; };
const pushed = [];
stub('../config/supabase', { supabaseAdmin: { from: query } });
stub('../utils/push', { pushTo: (ids, alert) => pushed.push({ ids, alert }) });
const { setStuck, clearStuck } = require('../controllers/stuck.controller');
const { stripProof } = require('../utils/storage');

const [OWN, MAN, LEAD, RAVI, MIA] = [1, 2, 3, 4, 5].map((n) => `00000000-0000-4000-8000-00000000000${n}`);
const TASK = '00000000-0000-4000-8000-0000000000aa';
const call = async (handler, user, body = {}, { company = 'c', role = 'EMPLOYEE' } = {}) => {
  const res = { status(c) { this.code = c; return this; }, json(b) { this.body = b; } };
  await handler({ user: { id: user }, membership: { role }, seniors: new Set(), company: { id: company }, team: { userIds: new Set() }, params: { taskId: TASK }, body }, res);
  return res;
};
const told = () => db.notifications.map((n) => n.user_id).sort();

test.beforeEach(() => {
  pushed.length = 0;
  const member = (user_id, role = 'EMPLOYEE', department_id = null, status = 'ACTIVE') => ({ company_id: 'c', user_id, role, department_id, status });
  Object.assign(db, {
    company_members: [member(OWN, 'OWNER'), member(MAN, 'MANAGER'), member(LEAD, 'EMPLOYEE', 'd'), member(RAVI, 'EMPLOYEE', 'd'), member(MIA)],
    departments: [{ id: 'd', company_id: 'c', manager_id: LEAD }],
    profiles: [{ id: RAVI, name: 'Ravi' }],
    tasks: [{ id: TASK, company_id: 'c', title: 'Repair the AC', assigned_to: RAVI, created_by: MAN, status: 'TODO', stuck_reason: null, stuck_note: null, stuck_at: null }],
    notifications: [],
  });
});

test('the department manager and whoever gave the task are told, once each', async () => {
  assert.equal((await call(setStuck, RAVI, { reason: 'CUSTOMER', note: 'ignored' })).code, 200);
  assert.deepEqual(told(), [MAN, LEAD]);
  assert.equal(db.notifications[0].title, 'Ravi is stuck');
  assert.equal(db.notifications[0].message, "Ravi is stuck on 'Repair the AC': The customer is not there");
  assert.deepEqual(pushed.map((p) => p.ids.sort()), [[MAN, LEAD]]);
  assert.equal(db.tasks[0].stuck_reason, 'CUSTOMER');
  assert.equal(db.tasks[0].stuck_note, null);

  db.notifications = []; db.tasks[0].created_by = LEAD;
  await call(clearStuck, RAVI); await call(setStuck, RAVI, { reason: 'HELP' });
  assert.deepEqual(told(), [LEAD]);
});

test('the Owner is told when nobody nearer can be', async () => {
  db.departments = [];
  for (const giver of [RAVI, null, MAN]) {
    db.company_members.find((m) => m.user_id === MAN).status = 'INACTIVE';
    Object.assign(db.tasks[0], { created_by: giver, stuck_reason: null, stuck_at: null });
    db.notifications = [];
    await call(setStuck, RAVI, { reason: 'TIME' });
    assert.deepEqual(told(), [OWN]);
  }
});

test('changing the reason keeps the time and does not alert again', async () => {
  await call(setStuck, RAVI, { reason: 'HELP' });
  const since = db.tasks[0].stuck_at;
  const res = await call(setStuck, RAVI, { reason: 'OTHER', note: '  The gate is locked ' });
  assert.equal(res.code, 200);
  assert.equal(db.tasks[0].stuck_note, 'The gate is locked');
  assert.equal(db.tasks[0].stuck_at, since);
  assert.equal(db.notifications.length, 2);
});

test('going on clears it', async () => {
  await call(setStuck, RAVI, { reason: 'OTHER', note: 'x' });
  assert.equal((await call(clearStuck, RAVI)).code, 200);
  assert.deepEqual([db.tasks[0].stuck_reason, db.tasks[0].stuck_note, db.tasks[0].stuck_at], [null, null, null]);
});

test('only the person doing it may say so, and nobody else learns that it exists', async () => {
  assert.equal((await call(setStuck, MAN, { reason: 'HELP' }, { role: 'MANAGER' })).code, 403);
  assert.equal((await call(clearStuck, MAN, {}, { role: 'MANAGER' })).code, 403);
  assert.equal((await call(setStuck, MIA, { reason: 'HELP' })).code, 404);
  assert.equal((await call(setStuck, RAVI, { reason: 'HELP' }, { company: 'other' })).code, 404);
  assert.equal(db.tasks[0].stuck_reason, null);
});

test('finished work cannot be stuck, and a reason must be a real one', async () => {
  for (const body of [{}, { reason: 'toString' }, { reason: ['HELP'] }, { reason: 'OTHER' }, { reason: 'OTHER', note: '   ' }, { reason: 'OTHER', note: 'a'.repeat(201) }]) {
    assert.equal((await call(setStuck, RAVI, body)).code, 400);
  }
  for (const status of ['REVIEW', 'COMPLETED']) {
    db.tasks[0].status = status;
    assert.equal((await call(setStuck, RAVI, { reason: 'HELP' })).code, 409);
  }
  assert.equal(db.notifications.length, 0);
});

test('what someone wrote is not sent to the whole company', () => {
  assert.deepEqual(stripProof({ id: 1, stuck_reason: 'OTHER', stuck_note: 'private' }), { id: 1, stuck_reason: 'OTHER' });
});
