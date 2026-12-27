const test = require('node:test');
const assert = require('node:assert/strict');

const db = {};
const query = (table) => {
  const filters = [];
  let range = null; let one = false; let write = null;
  const b = {
    select: () => b, order: () => b,
    eq: (k, v) => { filters.push((r) => r[k] === v); return b; },
    neq: (k, v) => { filters.push((r) => r[k] !== v); return b; },
    in: (k, v) => { filters.push((r) => v.includes(r[k])); return b; },
    gte: (k, v) => { filters.push((r) => r[k] >= v); return b; },
    lte: (k, v) => { filters.push((r) => r[k] <= v); return b; },
    range: (from, to) => { range = [from, to + 1]; return b; },
    maybeSingle: () => { one = true; return b; },
    single: () => { one = true; return b; },
    upsert: (rows, { onConflict }) => {
      write = [].concat(rows);
      const same = (r, row) => onConflict.split(',').every((k) => r[k] === row[k]);
      for (const row of write) { const old = db[table].find((r) => same(r, row)); if (old) Object.assign(old, row); else db[table].push({ ...row }); }
      return b;
    },
    insert: (row) => { write = [row]; db[table].push(row); return b; },
    delete: () => { b.gone = true; return b; },
    then: (ok, fail) => {
      let rows = write || db[table].filter((r) => filters.every((f) => f(r)));
      if (b.gone) db[table] = db[table].filter((r) => !rows.includes(r));
      if (range) rows = rows.slice(...range);
      return Promise.resolve({ data: one ? rows[0] || null : rows, error: null }).then(ok, fail);
    },
  };
  return b;
};
const supabasePath = require.resolve('../config/supabase');
require.cache[supabasePath] = { id: supabasePath, filename: supabasePath, loaded: true, exports: { supabaseAdmin: { from: query } } };

const { countDays, yearOf, yearsOf } = require('../utils/leave');
const leave = require('../controllers/leave.controller');
const attendance = require('../controllers/attendance.controller');

const ANA = '00000000-0000-4000-8000-00000000000a';
const call = async (handler, { user = 'own', role = 'OWNER', team = [], ...more } = {}) => {
  const res = { status(c) { this.code = c; return this; }, json(b) { this.body = b; } };
  await handler({ user: { id: user }, membership: { role }, seniors: new Set(), company: { id: 'c' }, team: { userIds: new Set(team) }, query: {}, params: {}, body: {}, ...more }, res);
  return res;
};
const RULES = { company_id: 'c', casual_days: 12, sick_days: null, annual_days: 5, maternity_days: null, year_start_month: 1, saturday_off: false };
let n = 0;
const took = (user_id, start_date, end_date, more) => ({ id: `l${++n}`, company_id: 'c', user_id, leave_type: 'CASUAL', status: 'APPROVED', start_date, end_date, ...more });

test.beforeEach((t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-25T06:00:00Z') });
  const member = (user_id, role = 'EMPLOYEE', status = 'ACTIVE') => ({ company_id: 'c', user_id, role, status });
  Object.assign(db, {
    company_members: [member('own', 'OWNER'), member('man', 'MANAGER'), member(ANA), member('ben'), member('gone', 'EMPLOYEE', 'INACTIVE')],
    profiles: ['own', 'man', ANA, 'ben', 'gone'].map((id) => ({ id, name: id })),
    leave_rules: [{ ...RULES }], leave_allowances: [], holidays: [], leaves: [], notifications: [],
  });
});

test('days are counted without Sundays, and without Saturdays when those are off', () => {
  const slow = (start, end, off) => { let c = 0; for (let d = Date.parse(start); d <= Date.parse(end); d += 86400000) if (!off.includes(new Date(d).getUTCDay())) c += 1; return c; };
  for (let i = 0; i < 800; i += 1) {
    const start = new Date(Date.UTC(2023, 11, 20 + i)).toISOString().slice(0, 10);
    const end = new Date(Date.UTC(2023, 11, 20 + i + (i * 7) % 40)).toISOString().slice(0, 10);
    assert.equal(countDays(start, end, null), slow(start, end, []));
    assert.equal(countDays(start, end, {}), slow(start, end, [0]));
    assert.equal(countDays(start, end, { saturday_off: true }), slow(start, end, [0, 6]));
  }
});

test('the leave year starts in January or April', () => {
  assert.deepEqual(yearOf('2026-12-31', 1), { start: '2026-01-01', end: '2026-12-31' });
  assert.deepEqual(yearOf('2027-03-31', 4), { start: '2026-04-01', end: '2027-03-31' });
  assert.deepEqual(yearOf('2027-04-01', 4), { start: '2027-04-01', end: '2028-03-31' });
  assert.equal(yearsOf('2026-12-30', '2027-01-02', 1).length, 2);
});

test('approved leave is used, waiting leave is shown apart, rejected and last year do not count', async () => {
  db.leaves = [
    took(ANA, '2026-12-21', '2026-12-27'), // Monday to Sunday: 6
    took(ANA, '2025-12-29', '2026-01-02'), // only 1 and 2 January are this year
    took(ANA, '2026-11-02', '2026-11-04', { status: 'PENDING' }), took(ANA, '2026-11-09', '2026-11-09', { status: 'REJECTED' }),
    took(ANA, '2026-10-01', '2026-10-01', { company_id: 'x' }), took('ben', '2026-10-01', '2026-10-01'),
  ];
  const { body } = await call(leave.getBalances, { user: ANA, role: 'EMPLOYEE' });
  assert.deepEqual(body.me, [{ type: 'CASUAL', limit: 12, used: 8, waiting: 3, left: 4 }, { type: 'ANNUAL', limit: 5, used: 0, waiting: 0, left: 5 }]);
  assert.deepEqual([body.people, body.year], [[], { start: '2026-01-01', end: '2026-12-31' }]);
});

test('everyone sees only what they may', async () => {
  const names = async (as) => (await call(leave.getBalances, as)).body.people.map((p) => p.id).sort();
  assert.deepEqual(await names({}), [ANA, 'ben', 'man'].sort());
  assert.deepEqual(await names({ user: 'man', role: 'MANAGER' }), [ANA, 'ben']);
  assert.deepEqual(await names({ user: ANA, role: 'EMPLOYEE', team: ['ben', 'gone'] }), ['ben']);
  assert.deepEqual(await names({ user: ANA, role: 'EMPLOYEE' }), []);
  assert.equal((await call(leave.getBalances)).body.me, null);
  assert.equal('own' in (await call(leave.getBalances, { user: 'man', role: 'MANAGER' })).body.people[0], false);
});

test('one person can have a different number, and go back', async () => {
  const days = { CASUAL: 20, SICK: 3, ANNUAL: null, MATERNITY: null };
  assert.equal((await call(leave.savePerson, { params: { userId: ANA }, body: { days } })).code, 200);
  const of = async () => (await call(leave.getBalances)).body.people.find((p) => p.id === ANA);
  assert.deepEqual((await of()).types.map((t) => [t.type, t.limit]), [['CASUAL', 20], ['SICK', 3], ['ANNUAL', 5]]);
  assert.deepEqual((await of()).own, { CASUAL: 20, SICK: 3 });
  await call(leave.savePerson, { params: { userId: ANA }, body: { days: {} } });
  assert.deepEqual((await of()).types.map((t) => t.limit), [12, 5]);
  assert.equal((await call(leave.savePerson, { params: { userId: 'nobody' }, body: { days } })).code, 404);
});

test('the rules are checked and saved', async () => {
  const good = { days: { CASUAL: 0, SICK: 7 }, yearStartMonth: 4, saturdayOff: true };
  for (const bad of [{ ...good, days: { CASUAL: -1 } }, { ...good, days: { CASUAL: 1.5 } }, { ...good, days: { CASUAL: '12' } }, { ...good, days: { CASUAL: 367 } }, { ...good, yearStartMonth: 2 }]) {
    assert.equal((await call(leave.saveRules, { body: bad })).code, 400);
  }
  assert.equal((await call(leave.saveRules, { body: good })).code, 200);
  assert.deepEqual(db.leave_rules, [{ company_id: 'c', casual_days: 0, sick_days: 7, annual_days: null, maternity_days: null, year_start_month: 4, saturday_off: true }]);
});

test('the form says how many days, and by how much it is too many', async () => {
  db.leaves = [took(ANA, '2026-01-05', '2026-01-14')]; // 9 without the Sunday
  const ask = async (startDate, endDate, leaveType = 'CASUAL') => (await call(leave.preview, { user: ANA, role: 'EMPLOYEE', query: { startDate, endDate, leaveType } }));
  assert.deepEqual((await ask('2026-12-28', '2026-12-30')).body, { success: true, days: 3, closed: [], balance: { limit: 12, left: 3, over: 0 } });
  assert.deepEqual((await ask('2026-12-28', '2027-01-02')).body, { success: true, days: 6, closed: [], balance: { limit: 12, left: 3, over: 1 } }); // 4 this year, 2 next
  assert.deepEqual((await ask('2027-01-04', '2027-01-09')).body.balance, { limit: 12, left: 12, over: 0 });
  assert.equal((await ask('2026-12-28', '2026-12-30', 'SICK')).body.balance, null);
  assert.equal((await ask('2026-12-27', '2026-12-27')).body.days, 0);
  for (const bad of [['2026-12-30', '2026-12-28'], ['2026-12-28', ''], ['2026-02-30', '2026-03-01'], ['2026-01-01', '9999-01-01']]) assert.equal((await ask(...bad)).code, 400);
});

test('who decides sees the effect of a waiting request', async () => {
  db.leaves = [took(ANA, '2026-01-05', '2026-01-17'), took(ANA, '2026-12-28', '2026-12-30', { status: 'PENDING', reason: 'x' })];
  const { body } = await call(attendance.getLeaves);
  assert.deepEqual(body.leaves.map((l) => [l.days, l.balance]), [[12, null], [3, { limit: 12, left: 0, over: 3 }]]);
});

test('without rules nothing changes', async () => {
  db.leave_rules = [];
  db.leaves = [took(ANA, '2026-12-21', '2026-12-27', { status: 'PENDING' })];
  assert.deepEqual((await call(attendance.getLeaves)).body.leaves.map((l) => [l.days, l.balance]), [[7, null]]);
  assert.deepEqual((await call(leave.getBalances)).body, { success: true, rules: null, year: null, me: null, people: [] });
});

test('a request beyond the limit can be sent, one with wrong days cannot', async () => {
  const send = (body) => call(attendance.applyLeave, { user: ANA, role: 'EMPLOYEE', body: { leaveType: 'CASUAL', startDate: '2026-12-28', endDate: '2027-02-28', reason: 'Trip', ...body } });
  assert.equal((await send({})).code, 201);
  for (const bad of [{ endDate: '2026-12-01' }, { startDate: 'soon' }, { reason: ' ' }]) assert.equal((await send(bad)).code, 400);
  assert.equal(db.leaves.length, 1);
});
