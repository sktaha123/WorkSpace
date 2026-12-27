const test = require('node:test');
const assert = require('node:assert/strict');

// A small in-memory stand-in for the parts of the Supabase client the diary uses.
const db = {}; let serial = 0;
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const val = (v) => (/^\d{4}-\d\d-\d\d/.test(v) ? Date.parse(v) : v);
const one = (part) => {
  if (part.startsWith('and(')) { const all = part.slice(4, -1).split(',').map(one); return (r) => all.every((f) => f(r)); }
  const [, key, op, value] = part.match(/^(\w+)\.(is|not\.is|gte|lt)\."?([^"]+)"?$/);
  return (r) => (op === 'is' ? r[key] == null : r[key] != null && (op === 'not.is' || (op === 'gte' ? val(r[key]) >= val(value) : val(r[key]) < val(value))));
};
const query = (table) => {
  const filters = []; let change = null; let rows = null; let single = false; let sort = null;
  const filter = (f) => { filters.push(f); return b; };
  const b = {
    select: () => b, order: (k) => { sort = k; return b; },
    eq: (k, v) => filter((r) => r[k] === v), is: (k, v) => filter((r) => (r[k] ?? null) === v), not: (k) => filter((r) => r[k] != null),
    in: (k, v) => filter((r) => v.includes(r[k])), contains: (k, v) => filter((r) => v.every((x) => r[k].includes(x))),
    gte: (k, v) => filter((r) => r[k] && val(r[k]) >= val(v)), lt: (k, v) => filter((r) => r[k] && val(r[k]) < val(v)),
    or: (text) => { const any = text.match(/and\([^)]*\)|[^,]+/g).map(one); return filter((r) => any.some((f) => f(r))); },
    insert: (v) => { rows = [{ id: uuid(900 + (serial += 1)), created_at: new Date().toISOString(), ...v }]; db[table].push(...rows); return b; },
    update: (v) => { change = v; return b; }, single: () => { single = true; return b; }, maybeSingle: () => { single = true; return b; },
    then: (ok, fail) => {
      let hit = rows || db[table].filter((r) => filters.every((f) => f(r)));
      if (sort) hit = [...hit].sort((x, y) => String(x[sort]).localeCompare(String(y[sort])));
      const out = hit.map((r) => ({ ...(change ? Object.assign(r, change) : r), companies: db.companies.find((c) => c.id === r.company_id) }));
      return Promise.resolve({ data: single ? out[0] || null : out, error: null }).then(ok, fail);
    },
  };
  return b;
};
const stub = (path, exports) => { const file = require.resolve(path); require.cache[file] = { id: file, filename: file, loaded: true, exports }; };
stub('../config/supabase', { supabaseAdmin: { from: query } });
stub('../utils/storage', { signMany: async (paths) => Object.fromEntries(paths.map((p) => [p, `https://signed/${p}`])) });

const { customersOn, inLines, customerDay } = require('../utils/site-diary');
const { shownPhotos } = require('../utils/photos');
const page = require('../controllers/day-page.controller');
const { clock, addDays } = require('../utils/clock');

const { today } = clock();
const yesterday = addDays(today, -1);
const at = (time, day = today) => new Date(`${day}T${time}:00+05:30`).toISOString();
const [A, B, C, D] = [1, 2, 3, 4].map(uuid);
const task = (id, more) => db.tasks.push({ id, company_id: 'c', title: `Task ${id.at(-1)}`, customer: 'Sharma Clinic', status: 'TODO', assigned_to: 'ravi', deadline: null, submitted_at: null, reviewed_at: null, updated_at: '2026-01-01T00:00:00Z', stuck_reason: null, stuck_at: null, ...more });
const photo = (id, task_id, time, kind = 'AFTER', day = today) => db.task_photos.push({ id, company_id: 'c', task_id, kind, taken_at: at(time, day), taken_by: 'ravi', path: `${id}.jpg`, time_known: true });
const call = async (handler, { role = 'OWNER', body = {}, params = {}, query: q = {}, company = 'c' } = {}) => {
  const res = { status(c) { this.code = c; return this; }, json(b) { this.body = b; } };
  await handler({ user: { id: 'meera' }, membership: { role }, seniors: new Set(), company: { id: company }, body, params, query: q }, res);
  return res;
};
const make = (work, more = {}, extra = {}) => call(page.makeDayPage, { body: { day: today, customer: 'sharma clinic', work, ...more }, ...extra });
const open = (token, preview) => call(page.openDayPage, { params: { token }, query: preview ? { preview: '1' } : {} });

test.beforeEach(() => Object.assign(db, {
  companies: [{ id: 'c', name: 'Acme', status: 'ACTIVE' }], tasks: [], task_photos: [], subtasks: [], receipts: [], day_pages: [],
  profiles: [['ravi', 'Ravi'], ['mia', 'Mia'], ['meera', 'Meera']].map(([id, name]) => ({ id, name })),
}));

test('the day of each customer comes from the work', async () => {
  task(A, { status: 'COMPLETED', submitted_at: at('15:00'), reviewed_at: at('17:00') });
  task(B, { status: 'REVIEW', submitted_at: at('16:00'), customer: ' sharma  clinic ' });
  task(C, { stuck_reason: 'MATERIAL', stuck_at: at('12:00', yesterday), customer: 'Green Café' });
  task(D, { deadline: `${addDays(today, 3)}T00:00:00Z` }); // not due, nothing done
  task(uuid(5), { deadline: `${today}T00:00:00Z`, assigned_to: 'mia' });
  task(uuid(6), { customer: null, status: 'COMPLETED', reviewed_at: at('10:00') });
  task(uuid(7), { company_id: 'x', status: 'COMPLETED', reviewed_at: at('10:00') });
  photo('p1', A, '10:12'); photo('p2', A, '14:40');
  db.subtasks.push({ company_id: 'c', task_id: B, done_at: at('09:30'), done_by: 'mia' });
  const all = await customersOn('c', today);
  assert.deepEqual(inLines(all), [
    { customer: 'Sharma Clinic', done: 1, waiting: 1, stuck: 0, open: 1, photos: 2, people: ['Mia', 'Ravi'] },
    { customer: 'Green Café', done: 0, waiting: 0, stuck: 1, open: 0, photos: 0, people: [] },
  ]);
  const ravi = all[0].people.find((p) => p.id === 'ravi');
  assert.deepEqual([ravi.from, ravi.to], [at('10:12'), at('16:00')]);
});

test('work counts on the day it was sent, and an earlier day says only what is known', async () => {
  task(A, { status: 'COMPLETED', submitted_at: at('18:00', yesterday), reviewed_at: at('09:00') });
  task(B, { status: 'COMPLETED', reviewed_at: at('09:00') }); // finished without sending
  task(C, { deadline: `${yesterday}T00:00:00Z` });
  photo('p1', C, '11:00', 'AFTER', yesterday);
  const states = async (day) => (await customersOn('c', day))[0].tasks.map((t) => [t.id, t.state]).sort();
  assert.deepEqual(await states(today), [[B, 'DONE'], [C, 'OPEN']]);
  assert.deepEqual(await states(yesterday), [[A, 'DONE'], [C, 'OPEN']]);
  assert.deepEqual(await customersOn('c', addDays(today, -2)), []);
});

test('finished work keeps its earlier photo; other work shows only that day', async () => {
  task(A, { status: 'COMPLETED', submitted_at: at('15:00') }); task(B, {});
  photo('old a', A, '10:00', 'BEFORE', yesterday); photo('new a', A, '14:00'); photo('old b', B, '10:00', 'BEFORE', yesterday); photo('new b', B, '11:00');
  const day = await customerDay('c', today, 'SHARMA CLINIC');
  assert.deepEqual(Object.fromEntries(day.tasks.map((t) => [t.id, t.photos.map((p) => p.id)])), { [A]: ['old a', 'new a'], [B]: ['new b'] });
  assert.equal('path' in day.tasks[0].photos[0], false);
  assert.equal(await customerDay('c', today, 'Nobody'), null);
});

test('a customer gets only approved work that was chosen, on one working page', async () => {
  task(A, { status: 'COMPLETED', submitted_at: at('15:00') }); task(B, { status: 'REVIEW', submitted_at: at('16:00') });
  photo('p1', A, '14:00'); photo('p2', A, '14:30'); photo('p3', B, '15:30');
  assert.equal((await make([{ task: A, photos: [] }], {}, { role: 'EMPLOYEE' })).code, 403);
  for (const work of [undefined, []]) assert.equal((await make(work)).code, 400);
  for (const work of [[{ task: B, photos: [] }], [{ task: A, photos: ['p3'] }], [null], [{ task: A }, { task: A }]]) assert.equal((await make(work)).code, 409);
  assert.equal((await make([{ task: A }], { message: 'x'.repeat(301) })).code, 400);
  assert.equal((await make([{ task: A }], { day: addDays(today, 1) })).code, 400);
  assert.equal(db.day_pages.length, 0);

  const first = (await make([{ task: A, photos: ['p1'] }])).body.page;
  const second = (await make([{ task: A, photos: ['p2'] }], { message: ' All done ' })).body.page;
  assert.equal((await open(first.token)).code, 404);
  assert.equal((await open(second.token, true)).code, 200);
  assert.equal(db.day_pages[1].opened_at, undefined);
  const seen = (await open(second.token)).body.page;
  assert.ok(db.day_pages[1].opened_at);
  assert.deepEqual(seen, { company: { name: 'Acme', logo: undefined }, customer: 'Sharma Clinic', day: today, message: 'All done',
    work: [{ title: 'Task 1', by: 'Ravi', photos: [{ id: 'p2', kind: 'AFTER', taken_at: at('14:30'), url: 'https://signed/p2.jpg' }] }] });
  assert.deepEqual([...await shownPhotos(A)], ['p1', 'p2']);

  const got = (await call(page.getCustomerDay, { query: { day: today, customer: 'Sharma Clinic' } })).body;
  assert.equal(got.page.token, second.token);
  assert.equal((await call(page.turnOffDayPage, { params: { pageId: second.id }, company: 'x' })).code, 404);
  assert.equal((await call(page.turnOffDayPage, { params: { pageId: second.id } })).code, 200);
  assert.equal((await open(second.token)).code, 404);
});

test('an old, suspended or made-up link shows nothing', async () => {
  task(A, { status: 'COMPLETED', submitted_at: at('15:00') });
  const { token } = (await make([{ task: A }])).body.page;
  db.companies[0].status = 'SUSPENDED';
  assert.equal((await open(token)).code, 404);
  db.companies[0].status = 'ACTIVE';
  db.day_pages[0].expires_at = at('00:00', yesterday);
  assert.equal((await open(token)).code, 404);
  assert.equal((await open('short')).code, 404);
});
