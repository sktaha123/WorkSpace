const test = require('node:test');
const assert = require('node:assert/strict');

// A small in-memory stand-in for the parts of the Supabase client the summary uses.
const db = {};
let failInsert = false;
const time = (v) => (/^\d{4}-/.test(v) ? Date.parse(v) : v);
// Understands "a.op.x,and(b.is.null,c.op.y)", the two forms used.
const orFilter = (text) => {
  const one = (part) => {
    const [, key, op, value] = part.match(/^(\w+)\.(is|gte|lt)\."?([^"]+)"?$/);
    return (r) => (op === 'is' ? r[key] == null : r[key] != null && (op === 'gte' ? time(r[key]) >= time(value) : time(r[key]) < time(value)));
  };
  const and = text.match(/and\((.+)\)$/);
  const all = and && and[1].split(',').map(one);
  const any = (and ? text.slice(0, and.index - 1) : text).split(',').map(one);
  return (r) => any.some((f) => f(r)) || Boolean(all?.every((f) => f(r)));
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
    order: (k, { ascending }) => { sort = [k, ascending]; return b; },
    limit: (n) => { max = n; return b; },
    eq: (k, v) => filter((r) => r[k] === v),
    is: (k, v) => filter((r) => (r[k] ?? null) === v),
    neq: (k, v) => filter((r) => r[k] !== v),
    in: (k, v) => filter((r) => v.includes(r[k])),
    gte: (k, v) => filter((r) => r[k] && time(r[k]) >= time(v)),
    lt: (k, v) => filter((r) => r[k] && time(r[k]) < time(v)),
    or: (text) => filter(orFilter(text)),
    insert: (p) => { action = 'insert'; payload = p; return b; },
    update: (p) => { action = 'update'; payload = p; return b; },
    then: (ok, fail) => Promise.resolve().then(run).then(ok, fail),
  };
  return b;
};
const supabasePath = require.resolve('../config/supabase');
require.cache[supabasePath] = { id: supabasePath, filename: supabasePath, loaded: true, exports: { supabaseAdmin: { from: query } } };

const { weeklySummary, inShort } = require('../utils/weekly-summary');
const { sendWeeklySummaries } = require('../jobs/company-alerts');
const { getWeeklySummary } = require('../controllers/dashboard.controller');
const { mondayOf } = require('../utils/clock');

const MONDAY = new Date('2026-12-28T03:30:00Z'); // 9:00 in India. Last week is 21 to 27 December.
const task = (id, more) => ({ id, title: id, company_id: 'c', assigned_to: 'ana', status: 'TODO', deadline: null, reviewed_at: null, updated_at: '2026-01-01T00:00:00Z', ...more });
const due = (id, day, more) => task(id, { deadline: `${day}T00:00:00+00:00`, ...more });
const done = (id, at, more) => task(id, { status: 'COMPLETED', reviewed_at: at, ...more });

test.beforeEach(() => {
  failInsert = false;
  Object.assign(db, {
    companies: [{ id: 'c', name: 'Acme', status: 'ACTIVE', weekly_summary_on: null }],
    company_members: [['own', 'OWNER'], ['adm', 'ADMIN'], ['man', 'MANAGER'], ['ana', 'EMPLOYEE'], ['left', 'MANAGER', 'REMOVED']]
      .map(([user_id, role, status = 'ACTIVE']) => ({ company_id: 'c', user_id, role, status })),
    profiles: [{ id: 'ana', name: 'Ana' }, { id: 'ben', name: 'Ben' }],
    tasks: [], notifications: [], okr_cycles: [], objectives: [], objective_progress: [], key_results: [], okr_checkins: [],
  });
});

test('a week begins on Monday', () => {
  assert.deepEqual(['2026-12-27', '2026-12-28', '2026-12-31', '2027-01-03', '2027-01-04'].map(mondayOf), ['2026-12-21', '2026-12-28', '2026-12-28', '2026-12-28', '2027-01-04']);
});

test('late work is grouped by person, and today is not late', async () => {
  db.tasks = [due('a', '2026-12-20'), due('b', '2026-12-27', { status: 'REVIEW' }), due('c', '2026-12-01', { assigned_to: 'ben' }), due('n', '2026-12-26', { assigned_to: null }),
    due('today', '2026-12-28'), due('sunday', '2027-01-03'), due('next', '2027-01-04'), due('ok', '2026-12-01', { status: 'COMPLETED' }), due('other', '2026-12-01', { company_id: 'x' })];
  const s = await weeklySummary('c', MONDAY);
  assert.deepEqual(s.late.map((g) => [g.person?.name, g.tasks.map((t) => t.id)]), [['Ana', ['a', 'b']], ['Ben', ['c']], [undefined, ['n']]]);
  assert.deepEqual([s.lateCount, s.dueCount], [4, 2]);
});

test('finished work counts from Monday to Sunday in India time', async () => {
  db.tasks = [
    done('first', '2026-12-20T18:30:00Z'), done('last', '2026-12-27T18:29:59Z'), // 21 December 0:00 and 27 December 23:59
    done('today', '2026-12-27T18:30:00Z'), done('before', '2026-12-20T18:29:59Z'), done('older', '2026-12-13T18:29:59Z'),
    done('unreviewed', null, { updated_at: '2026-12-23T10:00:00Z' }), done('edited', '2026-12-01T10:00:00Z', { updated_at: '2026-12-23T10:00:00Z' }),
  ];
  const s = await weeklySummary('c', MONDAY);
  assert.deepEqual(s.done.map((t) => t.id), ['last', 'unreviewed', 'first']);
  assert.deepEqual([s.doneCount, s.doneBefore, s.week], [3, 1, { start: '2026-12-21', end: '2026-12-27' }]);
});

const goal = (id, health, more) => {
  db.objectives.push({ id, title: id, company_id: 'c', cycle_id: 'q4', status: 'ACTIVE', owner_id: 'ana', created_at: '2026-10-01T00:00:00Z', ...more });
  db.objective_progress.push({ objective_id: id, company_id: 'c', cycle_id: 'q4', health, progress_pct: 50 });
};

test('goals come worst first, with how far they moved', async () => {
  db.okr_cycles = [{ id: 'q1', company_id: 'c', status: 'ACTIVE', start_date: '2027-01-01', end_date: '2027-03-31' }, { id: 'q4', company_id: 'c', status: 'ACTIVE', start_date: '2026-10-01', end_date: '2026-12-31' }];
  goal('fine', 'ON_TRACK'); goal('bad', 'OFF_TRACK'); goal('empty', null); goal('risk', 'AT_RISK'); goal('draft', 'OFF_TRACK', { status: 'DRAFT' });
  const kr = (id, objective_id, weight, current_value, start_value = 0, target_value = 100) => db.key_results.push({ id, objective_id, company_id: 'c', weight, start_value, target_value, current_value });
  kr('k1', 'fine', 3, 60); kr('k2', 'fine', 1, 10); kr('k3', 'risk', 1, 40, 50, 0); kr('k4', 'bad', 1, 5);
  const checkin = (key_result_id, value, created_at) => db.okr_checkins.push({ key_result_id, company_id: 'c', value, created_at });
  checkin('k1', 30, '2026-12-01T10:00:00Z'); checkin('k1', 40, '2026-12-18T10:00:00Z'); checkin('k1', 60, '2026-12-22T10:00:00Z');
  checkin('k3', 40, '2026-12-23T10:00:00Z'); // the first one, counted from its start of 50 down to 0
  checkin('k4', 5, '2026-12-10T10:00:00Z');
  const s = await weeklySummary('c', MONDAY);
  assert.deepEqual(s.goals.map((g) => [g.id, g.moved, g.updated]), [['bad', 0, false], ['risk', 20, true], ['fine', 15, true], ['empty', 0, false]]);
  assert.deepEqual([s.cycle.id, s.goalCount, s.behindCount, s.goals[0].owner.name], ['q4', 3, 2, 'Ana']);
  assert.equal(inShort(s), '2 of 3 goals behind. Nothing late. 0 tasks finished.');
});

test('the line reads well for one and for none', () => {
  const s = { goals: [1], goalCount: 1, behindCount: 0, lateCount: 1, doneCount: 1, dueCount: 0 };
  assert.equal(inShort(s), 'The goal is on track. 1 task late. 1 task finished.');
  assert.equal(inShort({ ...s, goals: [], goalCount: 0 }), '1 task late. 1 task finished.');
  assert.equal(inShort({ goals: [], goalCount: 0, behindCount: 0, lateCount: 0, doneCount: 0, dueCount: 0 }), null);
});

test('every active manager is told once, on Monday from 9:00', async () => {
  db.tasks = [due('a', '2026-12-20')];
  for (const at of ['2026-12-27T05:00:00Z', '2026-12-28T03:29:00Z', '2026-12-28T14:30:00Z', '2026-12-29T05:00:00Z']) assert.equal(await sendWeeklySummaries(null, new Date(at)), 0);
  const heard = [];
  const io = { to: (room) => ({ emit: (event) => heard.push([room, event]) }) };
  assert.equal(await sendWeeklySummaries(io, MONDAY), 3);
  assert.equal(await sendWeeklySummaries(io, new Date('2026-12-28T03:40:00Z')), 0);
  assert.deepEqual(db.notifications.map((n) => n.user_id), ['own', 'adm', 'man']);
  assert.deepEqual([db.notifications[0].title, db.notifications[0].message, db.notifications[0].link], ['Last week at Acme', '1 task late. 0 tasks finished.', '/dashboard/week']);
  assert.deepEqual(heard[0], ['user_own', 'notification']);
  assert.equal(await sendWeeklySummaries(null, new Date('2027-01-04T03:30:00Z')), 3);
});

test('suspended and empty companies hear nothing, and a failed one is tried again', async () => {
  assert.equal(await sendWeeklySummaries(null, MONDAY), 0);
  db.companies = [{ id: 'c', name: 'Acme', status: 'SUSPENDED', weekly_summary_on: null }];
  db.tasks = [due('a', '2026-12-20')];
  assert.equal(await sendWeeklySummaries(null, MONDAY), 0);
  db.companies[0].status = 'ACTIVE';
  failInsert = true;
  assert.equal(await sendWeeklySummaries(null, MONDAY), 0);
  failInsert = false;
  assert.equal(await sendWeeklySummaries(null, MONDAY), 3);
});

test('a company without reports hears nothing, and one without goals hears only of work', async () => {
  db.tasks = [due('a', '2026-12-20')];
  Object.assign(db.companies[0], { level: 'SIMPLE', extra_features: [] });
  assert.equal(await sendWeeklySummaries(null, MONDAY), 0);
  assert.equal(db.companies[0].weekly_summary_on, null);
  db.companies[0].extra_features = ['REPORTS'];
  assert.equal(await sendWeeklySummaries(null, MONDAY), 3);
  assert.equal(db.notifications[0].message, '1 task late. 0 tasks finished.');
});

test('employees may not open it', async () => {
  const res = { status(c) { this.code = c; return this; }, json(b) { this.body = b; } };
  await getWeeklySummary({ user: { id: 'ana' }, membership: { role: 'EMPLOYEE' }, company: { id: 'c' } }, res);
  assert.equal(res.code, 403);
  await getWeeklySummary({ user: { id: 'man' }, membership: { role: 'MANAGER' }, company: { id: 'c' } }, res);
  assert.deepEqual([res.code, res.body.summary.lateCount], [200, 0]);
});
