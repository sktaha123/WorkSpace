const test = require('node:test');
const assert = require('node:assert/strict');

const db = {}; let failing = null; const bucket = new Set(); let serial = 0; let full = false;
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
stub('../config/supabase', { supabaseAdmin: { from: query, storage: { from: () => ({ download: async (path) => (bucket.has(path) ? { data: new Blob(['abc']) } : { error: { message: 'gone' } }) }) } } });
stub('../utils/push', { pushTo: (ids, alert) => pushed.push({ ids, alert }), pushNotification: () => {} });
stub('../utils/company-files', {
  storeFiles: async (_, files) => { if (full) throw Object.assign(new Error('full'), { status: 413 }); files.forEach((f) => bucket.add(f.path)); }, dropFiles: async (paths) => paths.forEach((p) => bucket.delete(p)),
  taskFiles: async () => [], answerRefusal: () => false,
});
stub('../utils/storage', {
  PRIVATE_BUCKET: 'b', isLegacyUrl: (v) => v.startsWith('http'),
  privatePath: (kind, c, t, name) => `${kind}/${c}/${t}/${serial += 1}_${name}`, signPath: async (p) => `https://signed/${p}`,
  signMany: async (paths) => Object.fromEntries(paths.map((p) => [p, `https://signed/${p}`])), signTaskProofs: async (t) => t, stripProof: (t) => t,
});
const { createTask } = require('../controllers/task.controller');

const [OWN, MAN, RAVI, LEAD, ALL, PRIVATE, ELSEWHERE, TEXT, SECRET, GONE, FOREIGN, PHOTO] = Array.from({ length: 12 }, (_, i) => uuid(i + 1));
const ROLES = { [OWN]: 'OWNER', [MAN]: 'MANAGER' };
const sent = [];
const make = async (user, messageId, more) => {
  const res = { status(c) { this.code = c; return this; }, json(b) { this.body = b; } };
  const io = { to: (room) => ({ emit: (event, data) => sent.push([room, event, data]) }) };
  await createTask({
    io, user: { id: user }, membership: { role: ROLES[user] || 'EMPLOYEE' }, seniors: new Set(), team: { userIds: new Set(user === LEAD ? [RAVI] : []), departmentIds: new Set() },
    company: { id: 'c', name: 'Acme' }, params: {}, query: {}, body: { title: 'Repair the AC at Sharma Clinic', assignedTo: RAVI, messageId, ...more },
  }, res);
  return res;
};
const message = (id, chat_id, more) => ({ id, chat_id, sender_id: RAVI, content: 'ac leaking', created_at: '2026-01-01T00:00:00Z', task_id: null, ...more });

test.beforeEach(() => {
  failing = null; full = false; sent.length = 0; bucket.clear(); bucket.add('chat/p.jpg');
  Object.assign(db, {
    companies: [{ id: 'c', name: 'Acme' }],
    company_members: [OWN, MAN, RAVI, LEAD].map((user_id) => ({ company_id: 'c', user_id, role: ROLES[user_id] || 'EMPLOYEE', status: 'ACTIVE' })),
    departments: [], profiles: [], tasks: [], task_photos: [], task_suggestions: [], task_repeats: [], notifications: [],
    chats: [{ id: ALL, company_id: 'c', type: 'COMPANY' }, { id: PRIVATE, company_id: 'c', type: 'DIRECT', initiator_user_id: MAN, recipient_user_id: RAVI }, { id: ELSEWHERE, company_id: 'd', type: 'COMPANY' }],
    messages: [message(TEXT, ALL), message(SECRET, PRIVATE), message(GONE, ALL, { deleted_at: '2026-01-02' }), message(FOREIGN, ELSEWHERE),
      message(PHOTO, ALL, { file_url: 'chat/p.jpg', file_meta: { type: 'image/jpeg' } })],
  });
});

test('a manager makes a task in their own words, and the message is marked for everyone in the chat', async () => {
  assert.equal((await make(MAN, TEXT)).code, 201);
  const [task] = db.tasks;
  assert.deepEqual([task.title, db.messages[0].content, db.messages[0].task_id], ['Repair the AC at Sharma Clinic', 'ac leaking', task.id]);
  assert.deepEqual(sent.find(([, event]) => event === 'message_task'), [`chat_${ALL}`, 'message_task', { id: TEXT, chat_id: ALL, task_id: task.id }]);
  assert.deepEqual(db.notifications.map((n) => [n.user_id, n.type]), [[RAVI, 'TASK_ASSIGNED']]);
});

test('no employee can, a department manager included', async () => {
  for (const user of [RAVI, LEAD]) assert.equal((await make(user, TEXT)).code, 403);
  assert.deepEqual([db.tasks.length, db.messages[0].task_id], [0, null]);
});

test('only from a message this person can read', async () => {
  for (const id of [SECRET, GONE, FOREIGN, uuid(99), 'x']) assert.equal((await make(OWN, id)).code, 404, id);
  assert.equal(db.tasks.length, 0);
  assert.equal((await make(MAN, SECRET)).code, 201);
});

test('one message becomes one task, also when two managers tap at the same moment', async () => {
  const codes = (await Promise.all([make(MAN, TEXT), make(OWN, TEXT)])).map((r) => r.code).sort();
  assert.deepEqual(codes, [201, 409]);
  assert.deepEqual([db.tasks.length, db.notifications.length], [1, 1]);
  assert.equal((await make(OWN, TEXT)).code, 409);
});

test('the photo goes with the task as a copy, only when asked, and a full company still gets its task', async () => {
  assert.equal((await make(MAN, PHOTO, { withPhoto: true })).body.note, undefined);
  const [photo] = db.task_photos;
  assert.deepEqual([photo.kind, photo.taken_by, photo.time_known, bucket.has(photo.path), bucket.has('chat/p.jpg')], ['BEFORE', RAVI, false, true, true]);
  db.messages.at(-1).task_id = null;
  await make(MAN, PHOTO);
  db.messages.at(-1).task_id = null; full = true;
  const res = await make(MAN, PHOTO, { withPhoto: true });
  assert.deepEqual([res.code, /no file space/.test(res.body.note), db.task_photos.length], [201, true, 1]);
});
