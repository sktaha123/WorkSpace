const test = require('node:test');
const assert = require('node:assert/strict');

const db = {};
const query = (table) => {
  const filters = [];
  let action = 'select'; let payload; let one = false; let sort = null;
  const run = () => {
    let rows = db[table].filter((r) => filters.every((f) => f(r)));
    if (action === 'upsert') {
      rows = payload.filter((p) => !db[table].some((r) => r.company_id === p.company_id && r.day === p.day));
      db[table].push(...rows);
    }
    if (action === 'delete') db[table] = db[table].filter((r) => !rows.includes(r));
    if (sort) rows = [...rows].sort((a, b) => (a[sort] < b[sort] ? -1 : 1));
    return { data: one ? rows[0] || null : rows, error: null };
  };
  const filter = (f) => { filters.push(f); return b; };
  const b = {
    select: () => b, range: () => b,
    order: (k) => { sort = k; return b; },
    eq: (k, v) => filter((r) => r[k] === v),
    in: (k, v) => filter((r) => v.includes(r[k])),
    gte: (k, v) => filter((r) => r[k] >= v),
    lte: (k, v) => filter((r) => r[k] <= v),
    maybeSingle: () => { one = true; return b; },
    upsert: (p) => { action = 'upsert'; payload = p; return b; },
    delete: () => { action = 'delete'; return b; },
    then: (ok, fail) => Promise.resolve().then(run).then(ok, fail),
  };
  return b;
};
const supabasePath = require.resolve('../config/supabase');
require.cache[supabasePath] = { id: supabasePath, filename: supabasePath, loaded: true, exports: { supabaseAdmin: { from: query } } };

const { getHolidays, addHoliday, removeHoliday } = require('../controllers/holiday.controller');
const { preview } = require('../controllers/leave.controller');
const { countDays } = require('../utils/leave');
const { closedOn } = require('../utils/holidays');

const call = async (handler, more) => {
  const res = { status(c) { this.code = c; return this; }, json(b) { this.body = b; } };
  await handler({ user: { id: 'ana' }, membership: { role: 'OWNER' }, company: { id: 'c' }, body: {}, query: {}, ...more }, res);
  return res;
};
const add = (body) => call(addHoliday, { body });
const days = async () => (await call(getHolidays)).body.holidays.map((h) => h.day);

test.beforeEach((t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-25T06:00:00Z') });
  Object.assign(db, { holidays: [{ company_id: 'x', day: '2026-12-28', name: 'Other' }], leave_rules: [], leaves: [], leave_allowances: [] });
});

test('one day or several can be marked, and a marked day keeps its name', async () => {
  assert.equal((await add({ name: ' Holi ', day: '2027-03-22' })).code, 201);
  assert.equal((await add({ name: 'Holi', day: '2027-03-22' })).code, 409);
  assert.equal((await add({ name: 'Break', day: '2027-03-21', lastDay: '2027-03-23' })).code, 201);
  assert.deepEqual((await call(getHolidays)).body.holidays.map((h) => [h.day, h.name]), [['2027-03-21', 'Break'], ['2027-03-22', 'Holi'], ['2027-03-23', 'Break']]);
});

test('what was typed is checked', async () => {
  const good = { name: 'Holi', day: '2027-03-22' };
  for (const bad of [{ name: ' ' }, { name: 5 }, { name: 'x'.repeat(61) }, { day: '' }, { day: '2027-02-30' }, { lastDay: '2027-03-21' }, { lastDay: '2027-04-22' }, { day: '2024-03-22' }, { day: '2031-03-22' }]) {
    assert.equal((await add({ ...good, ...bad })).code, 400, JSON.stringify(bad));
  }
  assert.deepEqual(await days(), []);
  assert.equal((await add({ ...good, lastDay: '2027-04-21' })).code, 201);
  assert.equal((await days()).length, 31);
});

test('a holiday can be removed, only in the own company', async () => {
  await add({ name: 'Diwali', day: '2026-12-28', lastDay: '2026-12-30' });
  const remove = (from, to) => call(removeHoliday, { query: { from, to } });
  assert.equal((await remove('2026-12-28', 'x')).code, 400);
  assert.equal((await remove('2026-12-29', '2026-12-30')).code, 200);
  assert.deepEqual(await days(), ['2026-12-28']);
  assert.equal((await remove('2026-12-29', '2026-12-30')).code, 404);
  await remove('2026-12-28', '2026-12-28');
  assert.deepEqual(db.holidays.map((h) => h.company_id), ['x']);
});

test('a holiday uses up no leave, and is not taken away twice on a day off', () => {
  const holidays = ['2026-12-25', '2026-12-26', '2026-12-27', '2027-01-20']; // Friday, Saturday, Sunday
  const count = (rules) => countDays('2026-12-21', '2026-12-31', rules && { ...rules, holidays }, holidays);
  assert.equal(count(null), 8); // of 11 calendar days
  assert.equal(count({}), 8); // 10 without the Sunday, less Friday and Saturday
  assert.equal(count({ saturday_off: true }), 8); // 9, less Friday
  assert.equal(countDays('2026-12-25', '2026-12-25', { holidays }), 0);
});

test('the leave form names the holidays, and the balance leaves them out', async () => {
  await add({ name: 'Diwali', day: '2026-12-28', lastDay: '2026-12-29' });
  const ask = async (startDate, endDate) => (await call(preview, { query: { leaveType: 'CASUAL', startDate, endDate } })).body;
  assert.deepEqual(await ask('2026-12-28', '2026-12-31'), { success: true, days: 2, closed: ['Diwali'], balance: null });
  db.leave_rules = [{ company_id: 'c', casual_days: 5, year_start_month: 1, saturday_off: false }];
  db.leaves = [{ id: '1', company_id: 'c', user_id: 'ana', leave_type: 'CASUAL', status: 'APPROVED', start_date: '2026-12-28', end_date: '2026-12-30' }];
  assert.deepEqual((await ask('2026-12-31', '2026-12-31')).balance, { limit: 5, left: 4, over: 0 });
  assert.deepEqual(await ask('2026-12-28', '2026-12-29'), { success: true, days: 0, closed: ['Diwali'], balance: { limit: 5, left: 4, over: 0 } });
});

test('closed days are looked up for several companies', async () => {
  const closed = await closedOn(['c', 'x'], ['2026-12-28']);
  assert.deepEqual([closed('x', '2026-12-28'), closed('c', '2026-12-28'), closed('x', '2026-12-29')], [true, false, false]);
  assert.equal((await closedOn([], ['2026-12-28']))('x', '2026-12-28'), false);
});
