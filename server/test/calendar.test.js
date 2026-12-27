const test = require('node:test');
const assert = require('node:assert/strict');

const db = {};
const time = (v) => Date.parse(v);
const query = (table) => {
  const filters = [];
  const b = {
    select: () => b,
    order: () => b,
    eq: (k, v) => { filters.push((r) => r[k] === v); return b; },
    neq: (k, v) => { filters.push((r) => r[k] !== v); return b; },
    in: (k, v) => { filters.push((r) => v.includes(r[k])); return b; },
    gte: (k, v) => { filters.push((r) => r[k] && time(r[k]) >= time(v)); return b; },
    lt: (k, v) => { filters.push((r) => r[k] && time(r[k]) < time(v)); return b; },
    then: (ok, fail) => Promise.resolve({ data: (db[table] || []).filter((r) => filters.every((f) => f(r))), error: null }).then(ok, fail),
  };
  return b;
};
const supabasePath = require.resolve('../config/supabase');
require.cache[supabasePath] = { id: supabasePath, filename: supabasePath, loaded: true, exports: { supabaseAdmin: { from: query } } };

const { getMonth } = require('../controllers/calendar.controller');

const ask = async (month, { user = 'own', role = 'OWNER', team = [] } = {}) => {
  const res = { status(c) { this.code = c; return this; }, json(b) { this.body = b; } };
  await getMonth({ user: { id: user }, membership: { role }, seniors: new Set(), company: { id: 'c' }, team: { userIds: new Set(team) }, query: { month } }, res);
  return res;
};
const ids = (list) => list.map((x) => x.id).sort();

test.beforeEach(() => {
  const task = (id, assigned_to, day, more) => ({ id, title: id, status: 'TODO', assigned_to, company_id: 'c', project_id: 'p1', deadline: day && `${day}T00:00:00+00:00`, projects: { name: 'Site' }, ...more });
  const leave = (id, user_id, start_date, end_date, more) => ({ id, user_id, company_id: 'c', status: 'APPROVED', leave_type: 'SICK', reason: 'private', start_date, end_date, ...more });
  Object.assign(db, {
    company_members: ['own', 'lead', 'ana', 'ben'].map((user_id) => ({ user_id, company_id: 'c', status: 'ACTIVE' })).concat({ user_id: 'gone', company_id: 'c', status: 'INACTIVE' }),
    profiles: [{ id: 'ana', name: 'Ana' }, { id: 'ben', name: 'Ben' }],
    tasks: [task('first', 'ana', '2026-12-01'), task('last', 'ben', '2026-12-31', { status: 'COMPLETED' }), task('nov', 'ana', '2026-11-30'), task('jan', 'ana', '2027-01-01'), task('none', 'ana', null), task('other', 'ana', '2026-12-05', { company_id: 'x' })],
    projects: [['p1', '2026-12-10'], ['p2', '2026-12-11'], ['p3', '2027-01-02']].map(([id, day]) => ({ id, name: id, status: 'IN_PROGRESS', company_id: 'c', deadline: `${day}T00:00:00+00:00` })),
    project_members: [{ project_id: 'p1', user_id: 'ana' }],
    leaves: [
      leave('over', 'ana', '2026-11-20', '2027-01-05'), leave('edge', 'ben', '2026-12-31', '2027-01-02'), leave('before', 'ana', '2026-11-01', '2026-11-30'), leave('after', 'ana', '2027-01-01', '2027-01-01'),
      leave('waiting', 'ana', '2026-12-05', '2026-12-05', { status: 'PENDING' }), leave('no', 'ana', '2026-12-05', '2026-12-05', { status: 'REJECTED' }), leave('gone', 'gone', '2026-12-05', '2026-12-05'),
    ],
  });
});

test('a month holds its own due days, and leave that touches it', async () => {
  const { body } = await ask('2026-12');
  assert.deepEqual([ids(body.tasks), ids(body.projects), ids(body.away)], [['first', 'last'], ['p1', 'p2'], ['edge', 'over']]);
  assert.deepEqual(body.tasks.find((t) => t.id === 'last'), { id: 'last', title: 'last', status: 'COMPLETED', stage: null, due: '2026-12-31', project: 'Site', person: { id: 'ben', name: 'Ben' } });
  assert.deepEqual(ids((await ask('2027-01')).body.tasks), ['jan']);
});

test('why someone is away is not sent', async () => {
  assert.deepEqual(Object.keys((await ask('2026-12')).body.away[0]).sort(), ['end', 'id', 'person', 'start']);
});

test('an employee sees their own, a department manager also their people', async () => {
  const ana = (await ask('2026-12', { user: 'ana', role: 'EMPLOYEE' })).body;
  assert.deepEqual([ids(ana.tasks), ids(ana.projects), ids(ana.away)], [['first'], ['p1'], ['over']]);
  const lead = (await ask('2026-12', { user: 'lead', role: 'EMPLOYEE', team: ['ben'] })).body;
  assert.deepEqual([ids(lead.tasks), ids(lead.projects), ids(lead.away)], [['last'], [], ['edge']]);
});

test('a month must be a month', async () => {
  for (const bad of [undefined, '', '2026-13', '2026-1', '2026-12-01', ['2026-12', 'x']]) assert.equal((await ask(bad)).code, 400);
});

test('a month names the days the company is closed', async () => {
  db.holidays = [['2026-12-25', 'Christmas'], ['2027-01-26', 'Republic Day']].map(([day, name]) => ({ company_id: 'c', day, name })).concat({ company_id: 'x', day: '2026-12-26', name: 'Other' });
  assert.deepEqual((await ask('2026-12', { user: 'ana', role: 'EMPLOYEE' })).body.holidays.map((h) => h.name), ['Christmas']);
});
