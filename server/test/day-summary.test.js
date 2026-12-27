const test = require('node:test');
const assert = require('node:assert/strict');

// A small in-memory stand-in for the parts of the Supabase client the day uses.
const db = {};
let failInsert = false;
const time = (v) => (/^\d{4}-/.test(v) ? Date.parse(v) : v);
// Understands "a.op.x,and(b.op.y,c.op.z)".
const orFilter = (text) => {
  const one = (part) => {
    if (part.startsWith('and(')) { const all = part.slice(4, -1).split(',').map(one); return (r) => all.every((f) => f(r)); }
    const [, key, op, value] = part.match(/^(\w+)\.(is|not\.is|gte|lt)\."?([^"]+)"?$/);
    return (r) => (op === 'is' ? r[key] == null : r[key] != null && (op === 'not.is' || (op === 'gte' ? time(r[key]) >= time(value) : time(r[key]) < time(value))));
  };
  const any = text.match(/and\([^)]*\)|[^,]+/g).map(one);
  return (r) => any.some((f) => f(r));
};
const query = (table) => {
  const filters = [];
  let action = 'select';
  let payload;
  let max = Infinity;
  let sort = null;
  const run = () => {
    if (action === 'insert') {
      if (failInsert) return { data: null, error: { message: 'down' } };
      db[table].push(...payload);
      return { data: payload, error: null };
    }
    let rows = db[table].filter((r) => filters.every((f) => f(r)));
    if (action === 'update') rows.forEach((r) => Object.assign(r, payload));
    if (sort) rows = [...rows].sort((a, b) => (time(a[sort[0]]) - time(b[sort[0]])) * (sort[1] ? 1 : -1));
    return { data: rows.slice(0, max).map((r) => ({ ...r })), error: null };
  };
  const filter = (f) => { filters.push(f); return b; };
  const b = {
    select: () => b,
    order: (k, { ascending = true } = {}) => { sort = [k, ascending]; return b; },
    limit: (n) => { max = n; return b; },
    eq: (k, v) => filter((r) => r[k] === v),
    is: (k, v) => filter((r) => (r[k] ?? null) === v),
    not: (k) => filter((r) => r[k] != null),
    neq: (k, v) => filter((r) => r[k] !== v),
    in: (k, v) => filter((r) => v.includes(r[k])),
    gte: (k, v) => filter((r) => r[k] && time(r[k]) >= time(v)),
    lt: (k, v) => filter((r) => r[k] && time(r[k]) < time(v)),
    lte: (k, v) => filter((r) => r[k] && time(r[k]) <= time(v)),
    or: (text) => filter(orFilter(text)),
    insert: (p) => { action = 'insert'; payload = p; return b; },
    update: (p) => { action = 'update'; payload = p; return b; },
    then: (ok, fail) => Promise.resolve().then(run).then(ok, fail),
  };
  return b;
};
const supabasePath = require.resolve('../config/supabase');
require.cache[supabasePath] = { id: supabasePath, filename: supabasePath, loaded: true, exports: { supabaseAdmin: {
  from: query,
  storage: { from: () => ({ createSignedUrls: async (paths) => ({ data: paths.map((path) => ({ path, signedUrl: `https://files/${path}` })), error: null }) }) },
} } };

const { daySummary, withPhotos, inShort } = require('../utils/day-summary');
const { sendDaySummaries } = require('../jobs/company-alerts');
const { getDaySummary } = require('../controllers/dashboard.controller');
const { clock, addDays } = require('../utils/clock');

const EVENING = new Date('2026-12-28T13:30:00Z'); // 19:00 in India
const task = (id, more) => ({ id, title: id, company_id: 'c', assigned_to: 'ana', status: 'TODO', deadline: null, reviewed_at: null, submitted_at: null, updated_at: '2026-01-01T00:00:00Z', ...more });
const due = (id, day, more) => task(id, { deadline: `${day}T00:00:00+00:00`, ...more });
const ids = (list) => list.map((t) => t.id);

test.beforeEach(() => {
  failInsert = false;
  Object.assign(db, {
    objectives: [], companies: [{ id: 'c', name: 'Acme', status: 'ACTIVE', day_summary_on: null }],
    company_members: [['own', 'OWNER'], ['adm', 'ADMIN'], ['man', 'MANAGER'], ['ana', 'EMPLOYEE'], ['left', 'EMPLOYEE', 'REMOVED']]
      .map(([user_id, role, status = 'ACTIVE']) => ({ company_id: 'c', user_id, role, status })),
    profiles: ['own', 'adm', 'man', 'ana'].map((id) => ({ id, name: id })),
    tasks: [], notifications: [], attendance: [], leaves: [], holidays: [], receipts: [], task_photos: [], subtasks: [],
  });
});

test('finished is approved or sent on that day, in India time', async () => {
  db.tasks = [
    task('first', { status: 'COMPLETED', reviewed_at: '2026-12-27T18:30:00Z' }), task('before', { status: 'COMPLETED', reviewed_at: '2026-12-27T18:29:59Z' }),
    task('sent', { status: 'REVIEW', submitted_at: '2026-12-28T10:00:00Z' }), task('sent before', { status: 'REVIEW', submitted_at: '2026-12-27T10:00:00Z' }),
    task('approved today', { status: 'COMPLETED', reviewed_at: '2026-12-28T11:00:00Z', submitted_at: '2026-12-20T10:00:00Z' }),
    task('elsewhere', { status: 'COMPLETED', reviewed_at: '2026-12-28T11:00:00Z', company_id: 'x' }),
  ];
  const s = await daySummary('c', EVENING);
  assert.deepEqual(s.finished.map((t) => [t.id, t.waiting]), [['approved today', false], ['sent', true], ['first', false]]);
  assert.deepEqual(ids((await daySummary('c', EVENING, '2026-12-27')).finished), ['before', 'sent before']);
});

test('left is what is due by today or stuck, not what waits for approval', async () => {
  db.tasks = [due('late', '2026-12-20'), due('today', '2026-12-28'), due('tomorrow', '2026-12-29'), task('no date'),
    due('stuck', '2027-01-10', { stuck_reason: 'MATERIAL' }), due('sent', '2026-12-28', { status: 'REVIEW' })];
  const s = await daySummary('c', EVENING);
  assert.deepEqual(ids(s.left), ['late', 'today', 'stuck']);
  assert.equal(s.tomorrow.due, 1);
  const before = await daySummary('c', EVENING, '2026-12-27');
  assert.deepEqual([before.left, before.tomorrow], [[], null], 'what was open then is not known');
});

test('who was in, away and away tomorrow', async () => {
  db.attendance = [{ company_id: 'c', user_id: 'ana', date: '2026-12-28', clock_in: '2026-12-28T04:00:00Z' }, { company_id: 'c', user_id: 'man', date: '2026-12-27', clock_in: null }];
  const leave = (user_id, start_date, end_date, status = 'APPROVED') => db.leaves.push({ company_id: 'c', user_id, start_date, end_date, status });
  leave('man', '2026-12-28', '2026-12-28'); leave('adm', '2026-12-29', '2026-12-30'); leave('own', '2026-12-28', '2026-12-29', 'PENDING');
  const s = await daySummary('c', EVENING);
  assert.deepEqual(s.people.map((p) => [p.id, p.state]), [['own', 'OUT'], ['adm', 'OUT'], ['man', 'LEAVE'], ['ana', 'IN']]);
  assert.deepEqual([s.inCount, s.tomorrow.away], [1, ['adm']]);
});

test('a customer who is happy after all counts as happy', async () => {
  const answer = (id, task_id, answer, answered_at) => db.receipts.push({ id, task_id, company_id: 'c', customer: id, answer, answered_at });
  answer('wrong', 'a', 'WRONG', '2026-12-28T08:00:00Z'); answer('right', 'a', 'GOOD', '2026-12-28T12:00:00Z');
  answer('other', 'b', 'WRONG', '2026-12-28T09:00:00Z'); answer('old', 'd', 'GOOD', '2026-12-27T09:00:00Z');
  assert.deepEqual(ids((await daySummary('c', EVENING)).customers), ['right', 'other']);
});

test('the newest After photo comes with the work', async () => {
  db.tasks = [task('a', { status: 'COMPLETED', reviewed_at: '2026-12-28T11:00:00Z' }), task('b', { status: 'COMPLETED', reviewed_at: '2026-12-28T10:00:00Z' })];
  const photo = (id, kind, taken_at) => db.task_photos.push({ id, task_id: 'a', kind, path: `${id}.jpg`, taken_at });
  photo('1', 'AFTER', '2026-12-28T09:00:00Z'); photo('2', 'AFTER', '2026-12-28T10:00:00Z'); photo('3', 'BEFORE', '2026-12-28T10:30:00Z');
  const { finished } = await withPhotos(await daySummary('c', EVENING));
  assert.deepEqual(finished.map((t) => t.photo?.url), ['https://files/2.jpg', undefined]);
});

test('the line reads well', () => {
  const s = { finished: [{ waiting: true }, {}], left: [{ stuck_reason: 'HELP' }, {}], people: [1, 2, 3], inCount: 2 };
  assert.equal(inShort(s), '2 tasks finished, 1 to approve. 2 not finished, 1 stuck. 2 of 3 people were in.');
  assert.equal(inShort({ ...s, goals: [{ title: 'Monthly sales', unit: '₹', done: 12400, target: 13846.15, people: [{ person: { name: 'Ravi' }, health: 'OFF_TRACK' }] }] }).split('. 2 tasks')[0], 'Monthly sales: ₹12,400 today, the target was ₹13,847. Ravi is behind');
  assert.match(inShort({ ...s, finished: [], left: [], inCount: 0, goals: [{ title: 'Deals', unit: 'deals', done: 2, target: 0.4, people: [] }] }), /^Deals: 2 deals today, target reached\. 0 tasks/);
  assert.equal(inShort({ ...s, finished: [{}], left: [], people: [1], inCount: 1 }), '1 task finished. Nothing left over. 1 of 1 person was in.');
});

test('owners and admins are told once in the evening, and not on a day off', async () => {
  db.tasks = [due('late', '2026-12-20')];
  assert.equal(await sendDaySummaries(null, EVENING), 0, 'nobody was in and nothing was finished');
  db.companies[0].day_summary_on = null;
  db.attendance = [{ company_id: 'c', user_id: 'ana', date: '2026-12-28', clock_in: '2026-12-28T04:00:00Z' }];
  for (const at of ['2026-12-28T13:29:00Z', '2026-12-28T16:30:00Z']) assert.equal(await sendDaySummaries(null, new Date(at)), 0);
  assert.equal(await sendDaySummaries(null, EVENING), 2);
  assert.equal(await sendDaySummaries(null, new Date('2026-12-28T13:35:00Z')), 0);
  assert.deepEqual(db.notifications.map((n) => [n.user_id, n.title, n.link]), [['own', 'Today at Acme', '/dashboard/day'], ['adm', 'Today at Acme', '/dashboard/day']]);
  assert.equal(db.companies[0].weekly_summary_on, undefined);
});

test('employees may not open it, and only the last 30 days can be chosen', async () => {
  const open = async (role, day) => {
    const res = { status(c) { this.code = c; return this; }, json(b) { this.body = b; } };
    await getDaySummary({ user: { id: 'man' }, membership: { role }, company: { id: 'c' }, query: { day } }, res);
    return res.code;
  };
  const { today } = clock();
  assert.equal(await open('EMPLOYEE'), 403);
  assert.equal(await open('MANAGER'), 200);
  assert.equal(await open('OWNER', addDays(today, -30)), 200);
  for (const day of [addDays(today, -31), addDays(today, 1), 'yesterday', ['2026-12-01']]) assert.equal(await open('OWNER', day), 400);
});

test('a closed day is named, and stays quiet when nobody came', async () => {
  db.holidays = [{ company_id: 'c', day: '2026-12-28', name: 'Diwali' }, { company_id: 'c', day: '2026-12-29', name: 'New Year' }, { company_id: 'x', day: '2026-12-28', name: 'Other' }];
  db.attendance = []; db.tasks = [];
  const quiet = await daySummary('c', EVENING);
  assert.deepEqual([quiet.holiday, quiet.tomorrow.holiday, inShort(quiet)], ['Diwali', 'New Year', null]);
  db.attendance = [{ company_id: 'c', user_id: 'ana', date: '2026-12-28', clock_in: null }];
  assert.match(inShort(await daySummary('c', EVENING)), /Closed for Diwali, 1 in\.$/);
});
