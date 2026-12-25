const test = require('node:test');
const assert = require('node:assert/strict');

// A small in-memory stand-in for the parts of the Supabase client the job uses.
const db = {};
let failInsert = false;
let next = 0;
const query = (table) => {
  const filters = [];
  let action = 'select';
  let payload;
  let one = false;
  const result = () => {
    if (action === 'upsert') {
      const added = payload.filter((p) => !db[table].some((r) => ['task_id', 'user_id', 'kind', 'due_on'].every((k) => r[k] === p[k])))
        .map((p) => ({ id: `r${(next += 1)}`, ...p }));
      db[table].push(...added);
      return { data: added, error: null };
    }
    if (action === 'insert') {
      if (failInsert) return { data: null, error: { message: 'down' } };
      db[table].push(payload);
      return { data: payload, error: null };
    }
    const rows = db[table].filter((r) => filters.every((f) => f(r)));
    if (action === 'delete') db[table] = db[table].filter((r) => !rows.includes(r));
    return { data: one ? rows[0] : rows, error: null };
  };
  const filter = (f) => { filters.push(f); return b; };
  const b = {
    select: () => b,
    eq: (k, v) => filter((r) => r[k] === v),
    in: (k, v) => filter((r) => v.includes(r[k])),
    not: (k, _op, v) => filter((r) => (r[k] ?? null) !== v),
    gte: (k, v) => filter((r) => r[k] && Date.parse(r[k]) >= Date.parse(v)),
    lt: (k, v) => filter((r) => r[k] && Date.parse(r[k]) < Date.parse(v)),
    insert: (p) => { action = 'insert'; payload = p; return b; },
    upsert: (p) => { action = 'upsert'; payload = p; return b; },
    delete: () => { action = 'delete'; return b; },
    single: () => { one = true; return b; },
    then: (ok, fail) => Promise.resolve(result()).then(ok, fail),
  };
  return b;
};
const supabasePath = require.resolve('../config/supabase');
require.cache[supabasePath] = { id: supabasePath, filename: supabasePath, loaded: true, exports: { supabaseAdmin: { from: query } } };

const { sendDeadlineReminders, kindOf, wording } = require('../jobs/deadline-reminders');
const { clock } = require('../utils/clock');

const NINE = new Date('2026-12-24T03:30:00Z'); // 9:00 in India
const task = (id, day, more = {}) => ({ id, title: id, company_id: 'c', assigned_to: 'u', status: 'TODO', deadline: `${day}T00:00:00+00:00`, ...more });

test.beforeEach(() => {
  failInsert = false;
  Object.assign(db, {
    tasks: [], notifications: [], task_reminders: [], holidays: [],
    companies: [{ id: 'c', status: 'ACTIVE' }, { id: 's', status: 'SUSPENDED' }],
    company_members: [{ company_id: 'c', user_id: 'u', status: 'ACTIVE' }, { company_id: 's', user_id: 'u', status: 'ACTIVE' }, { company_id: 'c', user_id: 'gone', status: 'INACTIVE' }],
  });
});

test('the day follows India time, not UTC', () => {
  assert.deepEqual(clock(new Date('2026-12-24T20:00:00Z')), { today: '2026-12-25', hour: 1 });
  assert.deepEqual(clock(NINE), { today: '2026-12-24', hour: 9 });
});

test('a due day gets the right reminder', () => {
  const kinds = ['2026-12-20', '2026-12-21', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26'].map((d) => kindOf(d, '2026-12-24'));
  assert.deepEqual(kinds, [null, 'LATE', 'LATE', null, 'DUE_TOMORROW', null]);
  assert.equal(kindOf('2027-01-01', '2026-12-31'), 'DUE_TOMORROW');
});

test('sends once, however often it runs', async () => {
  db.tasks = [task('Tomorrow', '2026-12-25'), task('Late', '2026-12-23'), task('Today', '2026-12-24')];
  assert.equal(await sendDeadlineReminders(null, NINE), 2);
  assert.equal(await sendDeadlineReminders(null, new Date('2026-12-24T03:40:00Z')), 0);
  assert.deepEqual(db.notifications.map((n) => [n.type, n.message]), [['TASK_DUE', "'Tomorrow' is due tomorrow."], ['TASK_LATE', "'Late' was due on 23 December."]]);
  // Two days later the task that was due tomorrow is late: that is a new reminder, and the late one stays quiet.
  assert.equal(await sendDeadlineReminders(null, new Date('2026-12-26T03:30:00Z')), 1);
});

test('a moved deadline can remind again', async () => {
  db.tasks = [task('A', '2026-12-25')];
  await sendDeadlineReminders(null, NINE);
  db.tasks[0].deadline = '2026-12-28T00:00:00+00:00';
  assert.equal(await sendDeadlineReminders(null, new Date('2026-12-27T03:30:00Z')), 1);
});

test('nothing goes out before 9:00 or at night', async () => {
  db.tasks = [task('A', '2026-12-25')];
  assert.equal(await sendDeadlineReminders(null, new Date('2026-12-24T03:29:00Z')), 0);
  assert.equal(await sendDeadlineReminders(null, new Date('2026-12-24T14:30:00Z')), 0);
  assert.equal(db.task_reminders.length, 0);
});

test('leaves out finished work, work in review, people who left and suspended companies', async () => {
  db.tasks = [
    task('done', '2026-12-25', { status: 'COMPLETED' }), task('review', '2026-12-25', { status: 'REVIEW' }),
    task('left', '2026-12-25', { assigned_to: 'gone' }), task('nobody', '2026-12-25', { assigned_to: null }),
    task('suspended', '2026-12-25', { company_id: 's' }), task('old', '2026-12-01'), task('no date', '2026-12-25', { deadline: null }),
  ];
  assert.equal(await sendDeadlineReminders(null, NINE), 0);
  assert.equal(db.task_reminders.length, 0);
});

test('several tasks become one message', async () => {
  db.tasks = ['A', 'B', 'C'].map((id) => task(id, '2026-12-25'));
  assert.equal(await sendDeadlineReminders(null, NINE), 1);
  assert.equal(db.notifications[0].title, '3 tasks are due tomorrow');
  assert.equal(db.notifications[0].message, "'A', 'B' and 1 more.");
  assert.equal(wording('LATE', [{ title: 'A' }, { title: 'B' }]).message, "'A' and 'B'.");
});

test('a reminder that could not be saved is tried again', async () => {
  db.tasks = [task('A', '2026-12-25')];
  failInsert = true;
  assert.equal(await sendDeadlineReminders(null, NINE), 0);
  failInsert = false;
  assert.equal(await sendDeadlineReminders(null, NINE), 1);
});

test('on a closed day nobody hears that a task is late, unless it is the last chance', async () => {
  db.holidays = ['2026-12-24', '2026-12-25', '2026-12-26'].map((day) => ({ company_id: 'c', day }));
  db.tasks = [task('late', '2026-12-23'), task('older', '2026-12-21'), task('tomorrow', '2026-12-25')];
  await sendDeadlineReminders(null, NINE);
  assert.deepEqual(db.notifications.map((n) => n.message).sort(), ["'older' was due on 21 December.", "'tomorrow' is due tomorrow."]);
  await sendDeadlineReminders(null, new Date('2026-12-26T03:30:00Z')); // the 23rd is now 3 days ago
  assert.equal(db.notifications.at(-1).message, "'late' was due on 23 December.");
});
