const test = require('node:test');
const assert = require('node:assert/strict');

const db = {}; const bucket = new Set(); let serial = 0;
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
    contains: (k, v) => { filters.push((r) => v.every((x) => r[k].includes(x))); return b; },
    in: (k, v) => { filters.push((r) => v.includes(r[k])); return b; },
    or: (text) => {
      const week = text.match(/answered_at\.gte\.([^,]+)/)[1];
      filters.push((r) => r.answered_at >= week || (r.answer === 'WRONG' && !r.settled_at)); return b;
    },
    maybeSingle: () => { one = true; return b; }, single: () => { one = true; return b; },
    insert: (values) => { rows = [].concat(values).map((v) => ({ id: uuid(900 + (serial += 1)), created_at: new Date().toISOString(), ...v })); db[table].push(...rows); return b; },
    update: (values) => { change = values; return b; },
    delete: () => { gone = true; return b; },
    then: (ok, fail) => {
      let hit = rows || db[table].filter((r) => filters.every((f) => f(r)));
      for (const [k, way] of order) hit = [...hit].sort((x, y) => way * String(x[k]).localeCompare(String(y[k])));
      hit = hit.slice(0, limit);
      if (gone) db[table] = db[table].filter((r) => !hit.includes(r));
      const out = hit.map((r) => ({ ...(change ? Object.assign(r, change) : r), companies: db.companies.find((c) => c.id === r.company_id), task: db.tasks.find((t) => t.id === r.task_id) }));
      return Promise.resolve({ data: one ? out[0] || null : out, error: null }).then(ok, fail);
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
const photo = require('../controllers/photo.controller');
const receipt = require('../controllers/receipt.controller');
const task = require('../controllers/task.controller');
const { isLate } = require('../utils/due');

const [OWN, MAN, RAVI, MIA, LEAD] = [1, 2, 3, 4, 5].map(uuid);
const T = uuid(50);
const ROLES = { [OWN]: 'OWNER', [MAN]: 'MANAGER' };
const call = async (handler, user, { params = {}, body = {}, file, query: q = {}, company = 'c', team = [] } = {}) => {
  const res = { status(c) { this.code = c; return this; }, json(b) { this.body = b; } };
  await handler({ user: { id: user }, membership: { role: ROLES[user] || 'EMPLOYEE' }, seniors: new Set(), team: { userIds: new Set(team) }, company: { id: company, name: 'Acme' }, params: { taskId: T, ...params }, body, query: q, file }, res);
  return res;
};
const FILE = { originalname: 'Photo.jpg', mimetype: 'image/jpeg', size: 3, buffer: Buffer.from('abc') };
const snap = (user = RAVI, body = {}) => call(photo.addPhoto, user, { file: FILE, body: { kind: 'AFTER', inApp: 'true', age: '900', ...body } });
const row = () => db.tasks[0];
const make = (body = {}, user = MAN, extra = {}) => call(receipt.makeReceipt, user, { body: { customer: ' Sharma Clinic ', title: 'AC repaired', message: '', ...body }, ...extra });
const done = async () => { await snap(); await call(task.submitTaskVerification, RAVI); await call(task.reviewTaskVerification, MAN, { body: { action: 'APPROVE' } }); };
const open = (token, preview) => call(receipt.openReceipt, null, { params: { token }, query: preview ? { preview: '1' } : {} });
const answer = (token, body) => call(receipt.answerReceipt, null, { params: { token }, body });

test.beforeEach(() => {
  pushed.length = 0; bucket.clear();
  Object.assign(db, {
    companies: [{ id: 'c', name: 'Acme', status: 'ACTIVE' }],
    company_members: [[OWN, 'OWNER'], [MAN, 'MANAGER'], [RAVI, 'EMPLOYEE']].map(([user_id, role]) => ({ company_id: 'c', user_id, role, status: 'ACTIVE' })),
    profiles: [{ id: OWN, name: 'Meera' }, { id: MAN, name: 'Arjun' }, { id: RAVI, name: 'Ravi' }], departments: [],
    tasks: [{ id: T, company_id: 'c', title: 'Repair the AC', status: 'TODO', assigned_to: RAVI, created_by: OWN, permissions: { requires_proof_of_work: true }, verification_status: 'NONE' }],
    task_photos: [], receipts: [], day_pages: [], notifications: [], task_comments: [], task_rejections: [], subtasks: [],
  });
});

test('a photo taken in the app has our time; a late or chosen one only claims it', async () => {
  const good = (await snap()).body.photo;
  assert.deepEqual([good.time_known, good.in_app, good.kind, 'path' in good], [true, true, 'AFTER', false]);
  assert.ok(Math.abs(Date.parse(good.taken_at) - (Date.now() - 900)) < 200);
  assert.equal((await snap(RAVI, { age: String(3 * 60000) })).body.photo.time_known, false);
  const chosen = (await snap(RAVI, { inApp: 'false', kind: 'BEFORE' })).body.photo;
  assert.deepEqual([chosen.time_known, chosen.in_app, chosen.kind], [false, false, 'BEFORE']);
  // A phone cannot place a photo in the future.
  assert.ok(Date.parse((await snap(RAVI, { age: '-99999999' })).body.photo.taken_at) <= Date.now());
  assert.equal((await snap(RAVI, { kind: 'X' })).code, 400);
});

test('five photos, your own can go, and nothing changes after sending', async () => {
  for (let i = 0; i < 5; i += 1) assert.equal((await snap()).code, 201);
  assert.equal((await snap()).code, 409);
  assert.equal(bucket.size, 5);
  const id = db.task_photos[0].id;
  assert.equal((await call(photo.removePhoto, MAN, { params: { photoId: id } })).code, 404);
  assert.equal((await call(photo.removePhoto, RAVI, { params: { photoId: id } })).code, 200);
  assert.deepEqual([bucket.size, db.task_photos.length], [4, 4]);
  assert.equal((await call(photo.removePhoto, RAVI, { params: { photoId: 'x' } })).code, 404);
  await call(task.submitTaskVerification, RAVI);
  assert.equal((await snap()).code, 409);
  assert.equal((await call(photo.removePhoto, RAVI, { params: { photoId: db.task_photos[0].id } })).code, 409);
});

test('people outside the task cannot see or add photos', async () => {
  assert.equal((await snap(MIA)).code, 404);
  assert.equal((await call(photo.getPhotos, MIA)).code, 404);
  assert.equal((await call(photo.getPhotos, RAVI, { company: 'other' })).code, 404);
  assert.equal(bucket.size, 0);
});

test('sending needs a photo of the finished work, and records when it was sent', async () => {
  await snap(RAVI, { kind: 'BEFORE' });
  assert.equal((await call(task.submitTaskVerification, RAVI)).code, 400);
  await snap();
  assert.equal((await call(task.submitTaskVerification, RAVI, { body: { note: ' ok ' } })).code, 200);
  assert.deepEqual([row().status, row().verification_status, row().verification_note, row().is_late], ['REVIEW', 'PENDING', 'ok', false]);
  assert.ok(Date.parse(row().submitted_at) > Date.now() - 1000);
  assert.equal(row().verification_image_url, db.task_photos[1].path);
  assert.equal((await call(task.submitTaskVerification, RAVI)).code, 409); // already with the manager
  const waiting = (await call(task.getPendingVerifications, MAN)).body.verifications;
  assert.deepEqual(waiting[0].photos.map((p) => [p.kind, Boolean(p.url)]), [['BEFORE', true], ['AFTER', true]]);
});

test('an app from before, which sends one file, still works', async () => {
  assert.equal((await call(task.submitTaskVerification, RAVI, { file: FILE })).code, 200);
  assert.deepEqual([db.task_photos.length, db.task_photos[0].in_app, row().status], [1, undefined, 'REVIEW']);
});

test('a deadline is the whole day in India', () => {
  const due = { deadline: '2026-12-25T00:00:00+00:00' };
  assert.equal(isLate(due, new Date('2026-12-25T18:29:00Z')), false); // 23:59 in India
  assert.equal(isLate(due, new Date('2026-12-25T18:31:00Z')), true);
  assert.equal(isLate({ deadline: null }), false);
});

test('a receipt needs approved work, and someone who may approve it', async () => {
  assert.equal((await make()).code, 409);
  await done();
  assert.equal((await make({}, RAVI)).code, 404);
  assert.equal((await make({}, LEAD)).code, 404);
  assert.equal((await make({}, LEAD, { team: [RAVI] })).code, 201);
  assert.equal((await make({ customer: ' ' })).code, 400);
  assert.equal((await make({ title: 'x'.repeat(121) })).code, 400);
  assert.equal((await make({ photoIds: [uuid(77)] })).code, 400);
  assert.equal((await make({ photoIds: 'all' })).code, 400);
});

test('the customer sees only what was chosen', async () => {
  await snap(RAVI, { kind: 'BEFORE' }); await done();
  const [before, after] = db.task_photos;
  after.time_known = false;
  const { token } = (await make({ photoIds: [after.id] })).body.receipt;
  assert.match(token, /^[\w-]{24}$/);
  assert.equal((await open(token, true)).code, 200);
  assert.equal(db.receipts[0].opened_at, undefined); // the company was looking
  const page = (await open(token)).body.receipt;
  assert.ok(db.receipts[0].opened_at);
  assert.deepEqual(Object.keys(page).sort(), ['answer', 'checked_by', 'company', 'customer', 'date', 'done_by', 'message', 'photos', 'title']);
  assert.deepEqual([page.customer, page.done_by, page.checked_by, page.photos.length, page.photos[0].taken_at], ['Sharma Clinic', 'Ravi', 'Arjun', 1, null]);
  assert.ok(!JSON.stringify(page).includes(before.id) && !JSON.stringify(page).includes(RAVI));
});

test('the page stops after 90 days, when turned off, when replaced and when the company is suspended', async () => {
  await done();
  const works = async (token) => { const codes = [(await open(token)).code, (await answer(token, { answer: 'WRONG', note: 'x' })).code]; return codes.every((c) => c === 404) ? false : codes; };
  const first = (await make()).body.receipt.token;
  const days = (Date.parse(db.receipts[0].expires_at) - Date.now()) / 86400000;
  assert.ok(days > 89.9 && days <= 90);
  const second = (await make()).body.receipt.token;
  assert.equal(await works(first), false);
  db.receipts[1].expires_at = new Date(Date.now() - 1).toISOString();
  assert.equal(await works(second), false);
  const third = (await make()).body.receipt.token;
  db.companies[0].status = 'SUSPENDED';
  assert.equal(await works(third), false);
  db.companies[0].status = 'ACTIVE';
  await call(receipt.turnOffReceipt, MAN);
  assert.equal(await works(third), false);
  assert.equal(await works('short'), false);
});

test('a happy customer: once, and the person who did it hears it', async () => {
  await done(); db.notifications.length = 0; pushed.length = 0;
  const { token } = (await make()).body.receipt;
  assert.equal((await answer(token, { answer: 'X' })).code, 400);
  assert.equal((await answer(token, { answer: 'GOOD' })).code, 200);
  assert.equal((await answer(token, { answer: 'WRONG', note: 'no' })).code, 409);
  assert.deepEqual(db.notifications.map((n) => [n.user_id, n.type]).sort(), [[MAN, 'CUSTOMER_GOOD'], [RAVI, 'CUSTOMER_GOOD']].sort());
  const home = (await call(receipt.getAnswers, OWN)).body;
  assert.deepEqual([home.good.length, home.wrong.length, home.good[0].person], [1, 0, 'Ravi']);
  assert.equal((await call(receipt.getAnswers, LEAD, { team: [MIA] })).body.good.length, 0);
});

test('something is wrong: the manager and the owner hear it, and giving it back reopens the task once', async () => {
  await done(); db.notifications.length = 0; pushed.length = 0;
  const shown = db.task_photos[0].id;
  const { token } = (await make({ photoIds: [shown] })).body.receipt;
  assert.equal((await answer(token, { answer: 'WRONG', note: ' ' })).code, 400);
  await answer(token, { answer: 'WRONG', note: 'Water is still dripping' });
  assert.deepEqual(db.notifications.map((n) => n.user_id).sort(), [OWN, MAN].sort());
  assert.deepEqual([pushed[0].alert.urgency, 'urgency' in db.notifications[0]], ['high', false]);
  assert.equal(row().status, 'COMPLETED');
  assert.equal((await call(receipt.getAnswers, OWN)).body.wrong[0].answer_note, 'Water is still dripping');
  assert.equal((await call(receipt.settle, RAVI, { body: { giveBack: true } })).code, 404);
  assert.equal((await call(receipt.settle, MAN, { body: { giveBack: true } })).code, 200);
  assert.deepEqual([row().status, row().verification_status], ['IN_PROGRESS', 'REJECTED']);
  assert.equal(db.notifications.at(-1).user_id, RAVI);
  assert.equal((await call(receipt.settle, MAN, { body: { giveBack: true } })).code, 409);
  assert.equal((await call(receipt.getAnswers, OWN)).body.wrong.length, 0);
  // What the customer saw stays, and does not use up the five.
  assert.equal((await call(photo.removePhoto, RAVI, { params: { photoId: shown } })).code, 409);
  // The old photo does not prove that it is right now.
  row().submitted_at = new Date().toISOString();
  assert.equal((await call(photo.getPhotos, RAVI)).body.photos[0].stale, true);
  assert.equal((await call(task.submitTaskVerification, RAVI)).code, 400);
  row().submitted_at = new Date(Date.now() - 1000).toISOString();
  for (let i = 0; i < 5; i += 1) assert.equal((await snap()).code, 201);
  assert.equal((await snap()).code, 409);
  assert.equal((await call(task.submitTaskVerification, RAVI)).code, 200);
});

test('solved without giving it back leaves the task done', async () => {
  await done();
  const { token } = (await make()).body.receipt;
  await answer(token, { answer: 'WRONG', note: 'Call me' });
  assert.equal((await call(receipt.settle, MAN, { body: {} })).code, 400);
  assert.equal((await call(receipt.settle, MAN, { body: { giveBack: false } })).code, 200);
  assert.equal(row().status, 'COMPLETED');
});
