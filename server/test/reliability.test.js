const test = require('node:test');
const assert = require('node:assert/strict');

// A small in-memory stand-in for the database, which can also fail on demand.
const db = {};
let failOn = null; // 'insert company_members'
let next = 0;
const query = (table) => {
  const filters = [];
  let [action, payload, one, count] = ['select', null, false, false];
  let range = [0, 999]; // as the live API: never more than 1000 rows
  const result = () => {
    db[table] ||= [];
    if (failOn === `${action} ${table}`) return { data: null, count: null, error: { message: 'down' } };
    if (action === 'insert') {
      const added = [].concat(payload).map((row) => ({ id: `00000000-0000-4000-8000-${String(next += 1).padStart(12, '0')}`, ...row }));
      db[table].push(...added);
      return { data: one ? added[0] : added, error: null };
    }
    const rows = db[table].filter((row) => filters.every((f) => f(row)));
    if (action === 'update') rows.forEach((row) => Object.assign(row, payload));
    if (action === 'delete') db[table] = db[table].filter((row) => !rows.includes(row));
    const some = rows.slice(range[0], range[1] + 1).map((r) => ({ ...r }));
    return { data: one ? some[0] || null : some, count: count ? rows.length : null, error: null };
  };
  const filter = (f) => { filters.push(f); return b; };
  const b = {
    select: (_, options) => { count = Boolean(options?.count); return b; },
    order: () => b,
    limit: (n) => { range = [0, n - 1]; return b; },
    range: (from, to) => { range = [from, Math.min(to, from + 999)]; return b; },
    eq: (k, v) => filter((r) => r[k] === v),
    ilike: (k, v) => filter((r) => r[k].toLowerCase() === v.toLowerCase()),
    is: (k, v) => filter((r) => (r[k] ?? null) === v),
    neq: (k, v) => filter((r) => r[k] !== v),
    lt: (k, v) => filter((r) => r[k] < v),
    or: (text) => filter((r) => text.split(',').some((part) => {
      const [, k, op, v] = /^(\w+)\.(neq|gte)\.(.*)$/.exec(part);
      return op === 'neq' ? r[k] !== v : r[k] >= v;
    })),
    in: (k, v) => filter((r) => v.includes(r[k])),
    insert: (p) => { [action, payload] = ['insert', p]; return b; },
    update: (p) => { [action, payload] = ['update', p]; return b; },
    delete: () => { action = 'delete'; return b; },
    single: () => { one = true; return b; },
    maybeSingle: () => { one = true; return b; },
    then: (ok, fail) => Promise.resolve().then(result).then(ok, fail),
  };
  return b;
};
const stub = (path, exports) => { const file = require.resolve(path); require.cache[file] = { id: file, filename: file, loaded: true, exports }; };
stub('../config/supabase', { supabaseAdmin: { from: query }, createAuthClient: () => null, createUserClient: () => null });
const pushed = [];
stub('../utils/push', { pushTo: (people, alert) => pushed.push([people, alert.title]), pushNotification: () => {}, publicKey: () => null, parseSubscription: () => null });

const { allRows } = require('../utils/rows');
const { clock, addDays, mondayOf } = require('../utils/clock');
const tasks = require('../controllers/task.controller');
const { getProfile, updateProfile } = require('../controllers/auth.controller');
const { createCompany } = require('../controllers/company.controller');
const { getUserProfile, followUser } = require('../controllers/profile.controller');
const { getNotifications } = require('../controllers/notification.controller');
const { getDashboardStats } = require('../controllers/dashboard.controller');

const id = (n) => `${String(n).repeat(8)}-0000-4000-8000-000000000000`;
const [COMPANY, OWNER, LEAD, ANA, TASK, OTHER] = [1, 2, 3, 4, 5, 6].map(id);
const call = async (fn, { user = OWNER, role = 'OWNER', ...req } = {}) => {
  const res = { code: 200, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
  await fn({ user: { id: user, name: user === OWNER ? 'Meera' : 'Ana', username: 'x' }, params: {}, query: {}, body: {}, company: { id: COMPANY, name: 'Acme' }, membership: { role, status: 'ACTIVE' }, team: { userIds: new Set(), departmentIds: new Set() }, ...req }, res);
  return res;
};
const heard = () => db.notifications.splice(0).map((n) => [n.user_id, n.title, n.message]);

test.beforeEach(() => {
  failOn = null;
  pushed.length = 0;
  Object.keys(db).forEach((k) => delete db[k]);
  Object.assign(db, {
    companies: [{ id: COMPANY, name: 'Acme' }],
    company_members: [[OWNER, 'OWNER'], [LEAD, 'MANAGER'], [ANA, 'EMPLOYEE']].map(([user_id, role]) => ({ company_id: COMPANY, user_id, role, status: 'ACTIVE', companies: { id: COMPANY, name: 'Acme' } })),
    profiles: [{ id: OWNER, name: 'Meera', username: 'meera', phone: '111' }, { id: LEAD, name: 'Lee', username: 'lee' }, { id: ANA, name: 'Ana', username: 'ana', phone: '222', is_public: true }],
    departments: [], tasks: [{ id: TASK, company_id: COMPANY, title: 'Fix pump', assigned_to: ANA, created_by: LEAD, status: 'IN_PROGRESS', permissions: {} }],
    subtasks: [], notifications: [], task_rejections: [], task_comments: [], chats: [], projects: [], attendance: [], profile_connections: [],
  });
});

test('allRows reads past the 1000 rows the database gives at once', async () => {
  db.tasks = Array.from({ length: 2345 }, (_, i) => ({ id: i, company_id: COMPANY }));
  const rows = await allRows(() => query('tasks').select('*').eq('company_id', COMPANY));
  assert.equal(new Set(rows.map((r) => r.id)).size, 2345);
  failOn = 'select tasks';
  await assert.rejects(allRows(() => query('tasks').select('*')));
});

test('work sent for approval reaches everyone who can approve it, on their phones too', async () => {
  await call(tasks.updateTaskStatus, { user: ANA, role: 'EMPLOYEE', params: { taskId: TASK }, body: { status: 'COMPLETED' } });
  assert.equal(db.tasks[0].status, 'REVIEW');
  assert.deepEqual(heard(), [[OWNER, 'Work to approve', "Ana finished 'Fix pump'."], [LEAD, 'Work to approve', "Ana finished 'Fix pump'."]]);
  assert.deepEqual(pushed, [[[OWNER, LEAD], 'Work to approve']]);
});

test('work is answered once, and the reason comes back with the task', async () => {
  const answer = (body, user = LEAD) => call(tasks.reviewTaskVerification, { user, role: user === LEAD ? 'MANAGER' : 'OWNER', params: { taskId: TASK }, body });
  assert.equal((await answer({ action: 'APPROVE' })).code, 409); // not sent yet
  db.tasks[0].status = 'REVIEW';
  assert.equal((await answer({ action: 'REJECT', reason: '  ' })).code, 400);
  assert.equal((await answer({ action: 'REJECT', reason: 'It still leaks' })).code, 200);
  assert.equal((await answer({ action: 'APPROVE' }, OWNER)).code, 409); // the other manager was faster
  assert.equal(db.tasks[0].status, 'IN_PROGRESS');
  assert.deepEqual(heard(), [[ANA, 'Work sent back', "Ana sent back 'Fix pump': It still leaks"]]);
  assert.equal(db.task_comments[0].content, 'Sent back: It still leaks');
  assert.equal((await call(tasks.getTasks)).body.tasks[0].sent_back.reason, 'It still leaks');
});

test('an approval by changing the status is told to whoever did the work', async () => {
  db.tasks[0].status = 'REVIEW';
  await call(tasks.updateTaskStatus, { params: { taskId: TASK }, body: { status: 'COMPLETED' } });
  assert.deepEqual(heard().map(([who, title]) => [who, title]), [[LEAD, 'Work approved'], [ANA, 'Work approved']]);
});

test('a note on a task reaches the other side, whoever writes it', async () => {
  const note = (user, content) => call(tasks.addTaskComment, { user, role: user === ANA ? 'EMPLOYEE' : 'MANAGER', params: { taskId: TASK }, body: { content } });
  await note(ANA, 'Which pump?');
  assert.deepEqual(heard(), [[LEAD, "Note on 'Fix pump'", "Ana wrote on 'Fix pump': Which pump?"]]);
  await note(LEAD, 'The blue one');
  assert.deepEqual(heard().map(([who]) => who), [ANA]);
});

test('a task with impossible values is refused in words, not with a server error', async () => {
  const make = async (body) => (await call(tasks.createTask, { body: { title: 'A', assignedTo: ANA, ...body } })).code;
  for (const body of [{ title: 'x'.repeat(201) }, { title: 5 }, { deadline: 'soon' }, { effortPoints: 9 }, { effortPoints: 'many' }, { description: 'x'.repeat(5001) }]) assert.equal(await make(body), 400);
  assert.equal(await make({ deadline: '2027-01-05', effortPoints: 3 }), 201);
  assert.equal(await make({ deadline: '2027-01-05T00:00:00Z' }), 201);
});

test('a database that fails while the app starts never looks like having no company', async () => {
  assert.equal((await call(getProfile)).body.memberships.length, 1);
  for (const table of ['company_members', 'departments', 'profiles']) {
    failOn = `select ${table}`;
    const res = await call(getProfile);
    assert.deepEqual([res.code, res.body.memberships], [503, undefined]);
  }
});

test('the profile: a removed photo is removed, and a name cannot be empty', async () => {
  db.profiles[0].avatar_url = 'https://x/a.jpg';
  assert.equal((await call(updateProfile, { body: { avatar_url: null } })).code, 200);
  assert.deepEqual([db.profiles[0].avatar_url, db.profiles[0].name], [null, 'Meera']);
  assert.equal((await call(updateProfile, { body: { name: '  ' } })).code, 400);
  await call(updateProfile, { body: { name: ' Meera S ', bio: '' } });
  assert.deepEqual([db.profiles[0].name, db.profiles[0].bio], ['Meera S', null]);
});

test('a company is made whole or not at all', async () => {
  for (const step of ['insert chats', 'insert company_members']) {
    failOn = step;
    const res = await call(createCompany, { body: { name: 'New Co' } });
    assert.equal(res.code, 500);
    assert.doesNotMatch(res.body.message, /down/);
    assert.equal(db.companies.length, 1);
  }
  failOn = null;
  db.chats = []; // the real database deletes them with their company
  assert.equal((await call(createCompany, { body: { name: ' New Co ', socialLinks: '{bad' } })).code, 400);
  assert.equal((await call(createCompany, { body: { name: ' New Co ', socialLinks: '{"linkedin":"in/x","evil":"y"}' } })).code, 201);
  assert.deepEqual([db.companies[1].name, db.companies[1].social_links.linkedin, 'evil' in db.companies[1].social_links, db.chats.length], ['New Co', 'in/x', false, 2]);
});

test('a phone number is shown to people of the same company only', async () => {
  db.profiles = [db.profiles[2]];
  const see = async (user) => (await call(getUserProfile, { user, params: { username: 'ana' } })).body.profile;
  assert.equal((await see(LEAD)).phone, '222');
  assert.equal((await see(OTHER)).phone, null);
  assert.equal((await see(ANA)).phone, '222');
  db.profiles[0].privacy_settings = { hide_phone: true };
  assert.equal((await see(LEAD)).phone, null);
});

test('following twice tells the other person once', async () => {
  db.profile_connections = [{ id: 'k', requester_id: OWNER, recipient_id: ANA, status: 'FOLLOWING' }];
  assert.equal((await call(followUser, { params: { targetId: ANA } })).body.status, 'FOLLOWING');
  assert.deepEqual(heard(), []);
});

test('the list of notifications takes no impossible page', async () => {
  db.notifications = Array.from({ length: 150 }, (_, i) => ({ id: i, user_id: OWNER, is_read: false }));
  const size = async (q) => (await call(getNotifications, { query: q })).body.notifications.length;
  assert.deepEqual([await size({}), await size({ limit: '99999' }), await size({ limit: 'x', offset: '-4' }), await size({ limit: '10', offset: '145' })], [30, 100, 30, 5]);
});

test('reports count by the calendar of the company, and fail loudly', async () => {
  const { today } = clock();
  const report = (q) => call(getDashboardStats, { query: q });
  // 20:00 UTC on Sunday is already Monday in India.
  const monday = mondayOf(today);
  db.tasks = [
    { id: 1, company_id: COMPANY, assigned_to: ANA, status: 'COMPLETED', created_at: `${addDays(monday, -1)}T20:00:00Z`, reviewed_at: `${addDays(monday, -1)}T20:00:00Z` },
    { id: 2, company_id: COMPANY, assigned_to: ANA, status: 'COMPLETED', created_at: `${addDays(monday, -1)}T10:00:00Z`, reviewed_at: `${addDays(monday, -1)}T10:00:00Z` },
  ];
  // A finished task without a due date is neither on time nor late.
  const ana = (list) => list.find((m) => m.id === ANA);
  db.tasks[0].submitted_at = `${monday}T05:00:00Z`;
  assert.equal(ana((await report({})).body.chartData.teamMatrix).onTimeRate, null);
  db.tasks[1] = { ...db.tasks[1], submitted_at: `${monday}T05:00:00Z`, deadline: addDays(monday, 5) };
  assert.equal(ana((await report({})).body.chartData.teamMatrix).onTimeRate, 100);
  const week = (await report({ range: 'this_week' })).body.chartData.performance;
  assert.deepEqual(week.map((p) => p.label), ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);
  assert.deepEqual([week[0].completed, week.reduce((n, p) => n + p.created, 0)], [1, 1]);
  const custom = (await report({ range: 'custom', fromDate: '2026-02-27', toDate: '2026-03-01' })).body.chartData.performance;
  assert.deepEqual(custom.map((p) => p.label), ['27 Feb', '28 Feb', '1 Mar']);
  assert.equal((await report({ range: 'last_year' })).body.chartData.performance.length, 12);
  assert.equal((await report({ fromDate: '2020-01-01', toDate: '2026-01-01' })).code, 400);
  assert.equal((await report({ projectId: 'abc' })).code, 400);
  failOn = 'select attendance';
  assert.equal((await report({})).code, 500);
});

test('finished work older than 30 days is counted, not sent', async () => {
  const [now, long] = [new Date().toISOString(), new Date(Date.now() - 40 * 86400000).toISOString()];
  const row = (n, status, updated_at, assigned_to = ANA) => ({ id: id(n), company_id: COMPANY, title: `Job ${n}`, status, updated_at, assigned_to, subtasks: [] });
  db.tasks = [row(5, 'TODO', long), row(6, 'COMPLETED', now), row(7, 'COMPLETED', long), row(8, 'COMPLETED', long, OWNER)];
  const got = async (query, who) => { const { body } = await call(tasks.getTasks, { query, ...who }); return [body.tasks.map((t) => t.title), body.older]; };
  assert.deepEqual(await got({ finished: 'recent' }), [['Job 5', 'Job 6'], 2]);
  assert.deepEqual(await got({ finished: 'recent' }, { user: ANA, role: 'EMPLOYEE' }), [['Job 5', 'Job 6'], 1]);
  assert.equal((await got({}))[0].length, 4);
});
