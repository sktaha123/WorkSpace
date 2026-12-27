const test = require('node:test');
const assert = require('node:assert/strict');

const db = {}; let failing = null; const bucket = new Set(); let serial = 0;
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const query = (table) => {
  const filters = []; let one = false; let rows = null; let change = null; let gone = false; let limit = Infinity; const order = [];
  const b = {
    select: () => b,
    order: (k, { ascending = true } = {}) => { order.push([k, ascending ? 1 : -1]); return b; },
    limit: (n) => { limit = n; return b; },
    eq: (k, v) => { filters.push((r) => r[k] === v); return b; },
    is: (k, v) => { filters.push((r) => (r[k] ?? null) === v); return b; },
    not: (k) => { filters.push((r) => r[k] != null); return b; },
    in: (k, v) => { filters.push((r) => v.includes(r[k])); return b; },
    maybeSingle: () => { one = true; return b; }, single: () => { one = true; return b; },
    insert: (values) => { rows = [].concat(values).map((v) => ({ id: uuid(900 + (serial += 1)), created_at: new Date().toISOString(), ...(table === 'task_suggestions' && { status: 'PENDING' }), ...v })); db[table].push(...rows); return b; },
    update: (values) => { change = values; return b; },
    delete: () => { gone = true; return b; },
    then: (ok, fail) => {
      if (failing === table && rows) { db[table] = db[table].filter((r) => !rows.includes(r)); return Promise.resolve({ data: null, error: { message: 'down' } }).then(ok, fail); }
      let hit = rows || db[table].filter((r) => filters.every((f) => f(r)));
      for (const [k, way] of order) hit = [...hit].sort((x, y) => way * String(x[k]).localeCompare(String(y[k])));
      hit = hit.slice(0, limit);
      if (gone) db[table] = db[table].filter((r) => !hit.includes(r));
      const out = hit.map((r) => ({ ...(change ? Object.assign(r, change) : r), companies: db.companies.find((c) => c.id === r.company_id), task: db.tasks.find((t) => t.id === r.task_id) }));
      return Promise.resolve({ data: one ? out[0] || null : out, count: out.length, error: null }).then(ok, fail);
    },
  };
  return b;
};
const stub = (path, exports) => { const file = require.resolve(path); require.cache[file] = { id: file, filename: file, loaded: true, exports }; };
const pushed = [];
stub('../config/supabase', { supabaseAdmin: { from: query } });
stub('../utils/push', { pushTo: (ids, alert) => pushed.push({ ids, alert }), pushNotification: () => {} });
stub('../utils/company-files', {
  storeFiles: async (_, files) => files.forEach((f) => bucket.add(f.path)), dropFiles: async (paths) => paths.forEach((p) => bucket.delete(p)),
  taskFiles: async () => [], answerRefusal: () => false,
});
stub('../utils/storage', {
  privatePath: (kind, c, t, name) => `${kind}/${c}/${t}/${serial += 1}_${name}`, signPath: async (p) => `https://signed/${p}`,
  signMany: async (paths) => Object.fromEntries(paths.map((p) => [p, `https://signed/${p}`])), signTaskProofs: async (t) => t, stripProof: (t) => t,
});
const { getSuggestions, suggest, withdraw, decline } = require('../controllers/suggestion.controller');
const { createTask } = require('../controllers/task.controller');

const [OWN, MAN, RAVI, MIA, LEAD] = [1, 2, 3, 4, 5].map(uuid);
const ROLES = { [OWN]: 'OWNER', [MAN]: 'MANAGER' };
const call = async (handler, user, { params = {}, body = {}, file, company = 'c' } = {}) => {
  const res = { status(c) { this.code = c; return this; }, json(b) { this.body = b; } };
  await handler({
    user: { id: user }, membership: { role: ROLES[user] || 'EMPLOYEE' }, seniors: new Set(), team: { userIds: new Set(user === LEAD ? [RAVI] : []), departmentIds: new Set() },
    company: { id: company, name: 'Acme' }, params, body, query: {}, file,
  }, res);
  return res;
};
const FILE = { originalname: 'Photo.jpg', mimetype: 'image/jpeg', size: 3, buffer: Buffer.from('abc') };
const idea = async (user = RAVI, more = {}) => {
  assert.equal((await call(suggest, user, { body: { title: 'Fix the pump', customer: 'Sharma Clinic', note: 'Room 4', inApp: 'true', age: '500' }, ...more })).code, 201);
  return db.task_suggestions.at(-1);
};
const accept = (user, suggestionId, more) => call(createTask, user, { body: { title: 'Fix the pump', assignedTo: RAVI, suggestionId, ...more } });
const heard = () => db.notifications.map((n) => [n.user_id, n.type]);

test.beforeEach(() => {
  failing = null; pushed.length = 0; bucket.clear();
  Object.assign(db, {
    companies: [{ id: 'c', name: 'Acme' }],
    company_members: [OWN, MAN, RAVI, MIA, LEAD].map((user_id) => ({ company_id: 'c', user_id, role: ROLES[user_id] || 'EMPLOYEE', status: 'ACTIVE', department_id: user_id === RAVI ? 'd' : null })),
    departments: [{ id: 'd', company_id: 'c', manager_id: LEAD }],
    profiles: [OWN, MAN, RAVI, MIA, LEAD].map((id, i) => ({ id, name: ['Owen', 'Mandy', 'Ravi', 'Mia', 'Lena'][i] })),
    tasks: [], task_photos: [], task_suggestions: [], task_repeats: [], notifications: [],
  });
});

test('a suggestion is not a task, and reaches the department manager or else the Owner', async () => {
  const s = await idea(RAVI, { file: FILE });
  assert.deepEqual([db.tasks.length, s.status, s.photo.in_app, s.photo.time_known, bucket.size], [0, 'PENDING', true, true, 1]);
  assert.deepEqual(heard(), [[LEAD, 'TASK_SUGGESTED']]);
  await idea(MIA);
  assert.deepEqual(heard().at(-1), [OWN, 'TASK_SUGGESTED']);
});

test('a suggestion needs words, not too many of them, and not too many suggestions', async () => {
  for (const body of [{}, { title: '  ' }, { title: 'x'.repeat(121) }, { title: 'x', note: 'x'.repeat(501) }, { title: 'x', customer: 'x'.repeat(81) }]) {
    assert.equal((await call(suggest, RAVI, { body })).code, 400);
  }
  assert.equal((await call(suggest, MAN, { body: { title: 'x' } })).code, 403);
  for (let i = 0; i < 10; i += 1) await idea();
  assert.equal((await call(suggest, RAVI, { body: { title: 'one more' }, file: FILE })).code, 409);
  assert.equal(bucket.size, 0);
});

test('everyone sees what is theirs to decide', async () => {
  await idea(RAVI, { file: FILE }); await idea(MIA);
  db.task_suggestions.push({ ...db.task_suggestions[0], id: uuid(800), company_id: 'x' });
  const seen = async (user) => { const { body } = await call(getSuggestions, user); return [body.toDecide.map((s) => s.person.name), body.mine.length]; };
  assert.deepEqual(await seen(OWN), [['Ravi', 'Mia'], 0]);
  assert.deepEqual(await seen(LEAD), [['Ravi'], 0]);
  assert.deepEqual(await seen(RAVI), [[], 1]);
  const { body } = await call(getSuggestions, OWN);
  assert.match(body.toDecide[0].photo_url, /^https:\/\/signed/);
  assert.equal(body.toDecide[0].photo, undefined, 'the path stays on the server');
});

test('accepting makes the task, once, with the photo as Before', async () => {
  const s = await idea(RAVI, { file: FILE });
  const { path } = s.photo;
  assert.equal((await accept(LEAD, s.id)).code, 201);
  assert.equal((await accept(OWN, s.id)).code, 409);
  assert.equal(db.tasks.length, 1);
  assert.deepEqual(db.task_photos.map((p) => [p.kind, p.path, p.taken_by, p.task_id]), [['BEFORE', path, RAVI, db.tasks[0].id]]);
  assert.deepEqual([s.status, s.photo, s.task_id, s.decided_by], ['ACCEPTED', null, db.tasks[0].id, LEAD]);
  assert.equal(heard().filter(([id]) => id === RAVI).length, 1, 'they got the task, so one notice');
  const other = await idea(RAVI);
  await accept(OWN, other.id, { assignedTo: MIA });
  assert.deepEqual(heard().filter(([id]) => id === RAVI).at(-1), [RAVI, 'SUGGESTION_ACCEPTED']);
});

test('a task that cannot be made leaves the suggestion waiting', async () => {
  const s = await idea();
  assert.equal((await accept(OWN, s.id, { title: '' })).code, 400);
  assert.equal((await accept(OWN, s.id, { repeat: { frequency: 'DAILY' } })).code, 400);
  assert.equal(s.status, 'PENDING');
  failing = 'tasks';
  assert.equal((await accept(OWN, s.id)).code, 500);
  assert.deepEqual([s.status, s.decided_at, s.decided_by], ['PENDING', null, null]);
  failing = null;
  assert.equal((await accept(OWN, s.id)).code, 201);
});

test('only whoever may decide can, and never in another company', async () => {
  const s = await idea(MIA);
  for (const user of [LEAD, RAVI, MIA]) assert.equal((await call(decline, user, { params: { suggestionId: s.id } })).code, 404);
  assert.equal((await call(decline, OWN, { params: { suggestionId: s.id }, company: 'x' })).code, 404);
  assert.equal((await accept(LEAD, s.id)).code, 404);
  assert.equal((await accept(OWN, 'nonsense')).code, 404);
  assert.deepEqual([s.status, db.tasks.length], ['PENDING', 0]);
});

test('no comes with a reason and deletes the photo', async () => {
  const s = await idea(RAVI, { file: FILE });
  assert.equal((await call(decline, OWN, { params: { suggestionId: s.id }, body: { answer: 'x'.repeat(201) } })).code, 400);
  assert.equal((await call(decline, OWN, { params: { suggestionId: s.id }, body: { answer: ' Next week ' } })).code, 200);
  assert.deepEqual([s.status, s.answer, s.photo, bucket.size], ['DECLINED', 'Next week', null, 0]);
  assert.equal(db.notifications.at(-1).message, "A manager said not now to 'Fix the pump': Next week");
  assert.equal((await call(decline, MAN, { params: { suggestionId: s.id } })).code, 409);
});

test('you can take back your own until it is decided', async () => {
  const s = await idea(RAVI, { file: FILE });
  assert.equal((await call(withdraw, MIA, { params: { suggestionId: s.id } })).code, 404);
  assert.equal((await call(withdraw, RAVI, { params: { suggestionId: s.id } })).code, 200);
  assert.deepEqual([db.task_suggestions.length, bucket.size], [0, 0]);
  const late = await idea();
  await accept(OWN, late.id);
  assert.equal((await call(withdraw, RAVI, { params: { suggestionId: late.id } })).code, 404);
});
