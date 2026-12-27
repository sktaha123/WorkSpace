const test = require('node:test');
const assert = require('node:assert/strict');

let db;
const query = (table) => {
  let rows = db[table] || [];
  const b = {
    select: () => b, order: () => b, eq: (k, v) => { rows = rows.filter((r) => r[k] === undefined || r[k] === v); return b; },
    in: (k, ids) => { rows = rows.filter((r) => ids.includes(r[k])); return b; },
    maybeSingle: async () => ({ data: rows[0] || null, error: null }),
    then: (ok, fail) => Promise.resolve({ data: rows, error: null }).then(ok, fail),
  };
  return b;
};
const supabasePath = require.resolve('../config/supabase');
require.cache[supabasePath] = { id: supabasePath, filename: supabasePath, loaded: true, exports: { supabaseAdmin: { from: query, rpc: async () => ({ data: { tasks: [], answers: [], entries: [], checkins: [], work: [], ...db.facts }, error: null }) } } };

const { repeatPeriod, periodOf, earlierPeriods, targetOn, paceOf, todayOf, judge, summarise } = require('../utils/goal-math');
const { withNumbers } = require('../utils/goal-numbers');
const { validateKeyResultFields, validateTime, validateShares, validateEntry, canAdd } = require('../utils/okr');

const NOW = new Date('2027-03-16T06:00:00Z'); // a Tuesday
const kr = (more) => ({ id: 'k', objective_id: 'g', type: 'NUMERIC', aim: 'REACH', source: 'ENTRIES', start_value: '0.0000', target_value: '300000.0000', weight: 1, past_targets: [], ...more });
const goal = (more) => ({ id: 'g', level: 'COMPANY', repeats: 'MONTH', start_date: '2027-01-01', end_date: null, cycle_id: null, status: 'ACTIVE', ...more });

test.beforeEach(() => { db = { key_results: [kr()], goal_shares: [], facts: {} }; });

test('weeks begin on Monday, and quarters in January, April, July and October', () => {
  assert.deepEqual(repeatPeriod('WEEK', '2027-01-03'), { start: '2026-12-28', end: '2027-01-03' });
  assert.deepEqual(repeatPeriod('MONTH', '2028-02-10'), { start: '2028-02-01', end: '2028-02-29' });
  assert.deepEqual(repeatPeriod('QUARTER', '2026-12-27'), { start: '2026-10-01', end: '2026-12-31' });
  assert.deepEqual(repeatPeriod('QUARTER', '2027-05-31'), { start: '2027-04-01', end: '2027-06-30' });
});

test('a goal has its own dates, or those of its cycle', () => {
  assert.deepEqual(periodOf({ start_date: '2027-01-05', end_date: '2027-02-01' }, null, '2027-01-10'), { start: '2027-01-05', end: '2027-02-01' });
  assert.deepEqual(periodOf({ cycle_id: 'c' }, { start_date: '2027-01-01', end_date: '2027-03-31' }, '2027-01-10'), { start: '2027-01-01', end: '2027-03-31' });
  assert.deepEqual(periodOf(goal({ start_date: '2027-05-01' }), null, '2027-03-10').start, '2027-05-01', 'one that starts later waits');
});

test('the example: 1,20,000 of 3,00,000 after half the days', () => {
  const rules = { saturday_off: false };
  const pace = paceOf(goal({ start_date: '2027-03-01' }), { start: '2027-03-01', end: '2027-03-30' }, '2027-03-16', { rules });
  assert.deepEqual(pace, { total: 26, gone: 13, left: 13, works: true, ended: false, elapsed: 50 }); // Sundays do not count
  const p = judge(kr(), 120000, pace);
  assert.deepEqual([p.progress_pct, p.expected, p.need_per_day, p.forecast, p.health], [40, 150000, 13846.15, 240000, 'AT_RISK']);
  assert.equal(judge(kr(), 135000, pace).health, 'ON_TRACK');
  assert.equal(judge(kr(), 104000, pace).health, 'OFF_TRACK');
});

test('today asks for what was missing this morning', () => {
  const pace = paceOf(goal({ start_date: '2027-03-01' }), { start: '2027-03-01', end: '2027-03-30' }, '2027-03-16', { rules: { saturday_off: false } });
  assert.deepEqual(todayOf(300000, 130000, 10000, pace), { done: 10000, target: 13846.15 }, 'adding does not lower what today asks');
  assert.equal(todayOf(300000, 305000, 0, pace), null, 'reached before today');
  assert.ok(todayOf(300000, 305000, 9000, pace), 'reached today');
  const sunday = paceOf(goal(), { start: '2027-03-01', end: '2027-03-31' }, '2027-03-14', { rules: { saturday_off: false } });
  assert.equal(todayOf(300000, 0, 0, sunday), null, 'a day off asks for nothing');
});

test('a goal says what today asks of everyone and of each person', async () => {
  db.goal_shares = [{ key_result_id: 'k', user_id: 'r', target: '100000' }, { key_result_id: 'k', user_id: 's', target: null }];
  db.facts = { entries: [{ kr: 'k', day: '2027-03-02', person: 'r', amount: 20000 }, { kr: 'k', day: '2027-03-16', person: 'r', amount: 5000 }] };
  const [{ keyResults: [k] }] = await withNumbers('c', [goal()], { now: NOW });
  assert.equal(k.today.done, 5000);
  assert.ok(k.today.target > k.shares[0].today.target && k.shares[0].today.done === 5000);
  assert.equal(k.shares[1].today, null);
});

test('holidays do not count, and a goal made late is held only to the days it had', () => {
  const march = { start: '2027-03-01', end: '2027-03-31' };
  assert.equal(paceOf(goal(), march, '2027-03-11', { holidays: ['2027-03-05'] }).gone, 9);
  const late = paceOf(goal({ start_date: '2027-03-27' }), march, '2027-03-27');
  assert.deepEqual([late.elapsed, late.left, judge(kr(), 0, late).health], [0, 5, 'ON_TRACK']);
  assert.equal(paceOf(goal({ start_date: '2027-03-27' }), repeatPeriod('MONTH', '2027-04-02'), '2027-04-02').total, 30, 'the next month is a whole one');
  assert.equal(paceOf(goal(), { start: '2027-03-07', end: '2027-03-07' }, '2027-03-07', { rules: {} }).elapsed, 0, 'no working day at all');
});

test('after the end only reaching it counts', () => {
  const over = { ended: true, left: 0, gone: 30, total: 30, elapsed: 100 };
  assert.deepEqual([300000, 280000, 100].map((v) => judge(kr(), v, over).health), ['ON_TRACK', 'AT_RISK', 'OFF_TRACK']);
  assert.equal(judge(kr(), 100, over).need_per_day, null);
});

test('a line to stay above or below', () => {
  const pace = { ended: false, left: 5, gone: 5, total: 10, elapsed: 50 };
  const above = kr({ aim: 'AT_LEAST', source: 'ON_TIME', type: 'PERCENT', target_value: 90 });
  assert.deepEqual([95, 90, 82, 60, null].map((v) => judge(above, v, pace).health), ['ON_TRACK', 'ON_TRACK', 'AT_RISK', 'OFF_TRACK', null]);
  const below = kr({ aim: 'AT_MOST', source: 'COMPLAINTS', target_value: 2 });
  assert.deepEqual([0, 2, 3].map((v) => judge(below, v, pace).health), ['ON_TRACK', 'ON_TRACK', 'OFF_TRACK']);
  assert.deepEqual([0, 1].map((v) => judge(kr({ aim: 'AT_MOST', target_value: 0 }), v, pace).progress_pct), [100, 0], 'none at all is possible');
  assert.equal(judge(kr({ aim: 'AT_LEAST', target_value: 0 }), 0, pace).progress_pct, 100);
});

test('done or not is not late before its last stretch', () => {
  const b = kr({ type: 'BINARY', source: 'CHECKIN', target_value: 1 });
  assert.deepEqual([20, 85].map((elapsed) => judge(b, 0, { ended: false, left: 3, elapsed }).health), ['ON_TRACK', 'AT_RISK']);
  assert.equal(judge(b, 0, { ended: true, elapsed: 100 }).health, 'OFF_TRACK');
  assert.equal(judge(b, 1, { ended: false, elapsed: 1 }).health, 'ON_TRACK');
});

test('a goal is as healthy as its weakest number, and what is not known yet does not count', () => {
  const one = (progress_pct, health, weight = 1, aim = 'REACH') => ({ weight, aim, progress: { progress_pct, health } });
  const s = summarise({}, [one(90, 'ON_TRACK', 3), one(10, 'OFF_TRACK'), one(null, null)], { elapsed: 40 });
  assert.deepEqual([s.progress_pct, s.health, s.key_result_count, s.elapsed_pct], [70, 'OFF_TRACK', 3, 40]);
  assert.equal(summarise({ health_override: 'AT_RISK' }, [one(90, 'ON_TRACK')], { elapsed: 40 }).health, 'AT_RISK');
  assert.deepEqual([summarise({}, [], { elapsed: 4 }).health, summarise({}, [one(100, 'ON_TRACK', 1, 'AT_MOST')], { elapsed: 4 }).elapsed_pct], [null, null]);
});

test('earlier months keep the target they had', () => {
  const k = kr({ target_value: 300, past_targets: [{ until: '2027-02-28', target: 200 }, { until: '2027-01-31', target: 100 }] });
  assert.deepEqual(['2027-01-31', '2027-02-28', '2027-03-31'].map((d) => targetOn(k, d)), [100, 200, 300]);
  assert.deepEqual(earlierPeriods(goal(), '2027-03-16', 6).map((p) => p.start), ['2027-02-01', '2027-01-01'], 'none before the goal was made');
});

test('amounts add up, also per person, and only within the month', async () => {
  db.goal_shares = [{ id: 's', key_result_id: 'k', user_id: 'ravi', target: '100000' }, { id: 't', key_result_id: 'k', user_id: 'asha', target: null }];
  db.facts = { entries: [{ kr: 'k', day: '2027-03-02', person: 'ravi', amount: 40000 }, { kr: 'k', day: '2027-03-10', person: 'asha', amount: 5000 },
    { kr: 'k', day: '2027-03-01', person: null, amount: 1000 }, { kr: 'k', day: '2027-02-28', person: 'ravi', amount: 300000 }, { kr: 'other', day: '2027-03-02', person: 'ravi', amount: 9 }] };
  const [g] = await withNumbers('c', [goal()], { now: NOW, earlier: true, since: '2027-03-08' });
  const [k] = g.keyResults;
  assert.deepEqual([k.progress.value, g.over, g.period.days_left], [46000, false, 16]);
  assert.deepEqual(k.shares.map((s) => [s.user_id, s.value, s.progress_pct]), [['ravi', 40000, 40], ['asha', 5000, null]]);
  assert.deepEqual(g.earlier.map((p) => [p.start, p.value, p.met]), [['2027-02-01', 300000, true], ['2027-01-01', 0, false]]);
  assert.deepEqual([g.moved, g.updated], [2, true]);
});

test('finished work counts for the company, a department or one person', async () => {
  const day = '2027-03-03';
  db.key_results = [kr({ source: 'TASKS_DONE', target_value: 10 }), kr({ id: 'v', source: 'TASKS_DONE', target_value: 10, task_word: 'visit' }), kr({ id: 't', source: 'ON_TIME', aim: 'AT_LEAST', type: 'PERCENT', target_value: 90 }), kr({ id: 'f', source: 'FIRST_TIME', aim: 'AT_LEAST', type: 'PERCENT', target_value: 90 })];
  db.company_members = [{ user_id: 'ravi', department_id: 'd' }, { user_id: 'asha', department_id: null }];
  db.facts = { tasks: [{ word: '', day, person: 'ravi', done: 4, dated: 2, on_time: 1, first_time: 4 }, { word: '', day, person: 'asha', done: 2, dated: 1, on_time: 1, first_time: 1 }, { word: 'visit', day, person: 'asha', done: 1, dated: 0, on_time: 0, first_time: 1 }] };
  const values = async (more) => (await withNumbers('c', [goal(more)], { now: NOW }))[0].keyResults.map((k) => k.progress.value);
  assert.deepEqual(await values(), [6, 1, 66.7, 83.3]);
  assert.deepEqual(await values({ level: 'DEPARTMENT', department_id: 'd' }), [4, 0, 50, 100]);
  assert.deepEqual(await values({ level: 'INDIVIDUAL', owner_id: 'asha' }), [2, 1, 100, 50]);
  assert.deepEqual(await values({ level: 'INDIVIDUAL', owner_id: 'new' }), [0, 0, null, null], 'a share of nothing is not known');
});

test('customers, linked work and typed numbers', async () => {
  const day = '2027-03-03';
  db.key_results = [kr({ source: 'HAPPY', aim: 'AT_LEAST', type: 'PERCENT', target_value: 90 }), kr({ id: 'c', source: 'COMPLAINTS', aim: 'AT_MOST', target_value: 2 }), kr({ id: 'w', source: 'WORK', type: 'PERCENT', target_value: 100 }), kr({ id: 'i', source: 'CHECKIN', current_value: 7, target_value: 10 }), kr({ id: 'l', source: 'CHECKIN', aim: 'AT_MOST', current_value: 7, target_value: 5 })];
  db.facts = { answers: [{ day, person: 'ravi', good: 3, answered: 4, wrong: 2 }], work: [{ goal: 'g', total: 8, done: 2 }], checkins: [{ kr: 'i', day: '2027-02-10', value: 7 }, { kr: 'l', day, value: 4 }, { kr: 'l', day: '2027-03-01', value: 9 }] };
  const values = async (more) => (await withNumbers('c', [goal(more)], { now: NOW }))[0].keyResults.map((k) => k.progress.value);
  assert.deepEqual(await values(), [75, 2, 25, 0, 4], 'a repeating goal starts again each month');
  assert.deepEqual((await values({ repeats: null, end_date: '2027-03-31' }))[3], 7, 'another keeps its last value');
});

test('only what fits together can be saved', () => {
  const v = (body, type) => validateKeyResultFields({ title: 'x', ...body }, { partial: false, type });
  assert.deepEqual(v({ source: 'ON_TIME', target_value: 90 }, 'PERCENT').value, { title: 'x', source: 'ON_TIME', aim: 'AT_LEAST', target_value: 90, start_value: 0 });
  assert.deepEqual([v({ source: 'WORK', target_value: 5 }, 'PERCENT').value.target_value, v({ source: 'COMPLAINTS', target_value: 0 }, 'NUMERIC').value.aim], [100, 'AT_MOST']);
  assert.equal(v({ source: 'HAPPY', target_value: 90, task_word: 'x' }, 'PERCENT').value.task_word, null);
  for (const [body, type] of [[{ source: 'NOPE', target_value: 1 }, 'NUMERIC'], [{ source: 'constructor', target_value: 1 }, 'NUMERIC'], [{ source: 'ENTRIES', target_value: 0 }, 'NUMERIC'], [{ source: 'ENTRIES', target_value: 5, start_value: 2 }, 'NUMERIC'],
    [{ source: 'ON_TIME', aim: 'REACH' }, 'PERCENT'], [{ source: 'ON_TIME', target_value: 9 }, 'NUMERIC'], [{ aim: 'AT_LEAST' }, 'BINARY'], [{ aim: 'AT_MOST', target_value: -1 }, 'NUMERIC'], [{ source: 'TASKS_DONE' }, 'NUMERIC']]) assert.ok(v(body, type).error, JSON.stringify(body));
});

test('times, splits and amounts are checked', () => {
  const day = '2027-03-16';
  assert.deepEqual(validateTime({ repeats: 'MONTH', end_date: '2027-01-01' }, day).value, { repeats: 'MONTH', start_date: day, end_date: null });
  assert.deepEqual(validateTime({ end_date: day }, day).value, { repeats: null, start_date: day, end_date: day });
  for (const wrong of [{}, { repeats: 'YEAR' }, { end_date: '2027-03-15' }, { end_date: 'x' }, { repeats: 'WEEK', start_date: 'x' }]) assert.ok(validateTime(wrong, day).error, JSON.stringify(wrong));
  assert.deepEqual(validateShares([{ user_id: 'a', target: '5' }, { user_id: 'b', target: '' }]).value, [{ user_id: 'a', target: 5 }, { user_id: 'b', target: null }]);
  for (const wrong of ['x', [{ user_id: 'a' }, { user_id: 'a' }], [{ user_id: 'a', target: -1 }], [null]]) assert.ok(validateShares(wrong).error);
  const days = { earliest: '2027-03-01', today: day };
  assert.deepEqual(validateEntry({ amount: '500', note: ' sale ' }, days).value, { amount: 500, day, note: 'sale' });
  for (const wrong of [{ amount: 0 }, { amount: '' }, { amount: 5, day: '2027-02-28' }, { amount: 5, day: '2027-03-17' }]) assert.ok(validateEntry(wrong, days).error, JSON.stringify(wrong));
});

test('everyone in the split may add to it', () => {
  const ctx = { role: 'EMPLOYEE', userId: 'ravi', managedDepartmentIds: new Set() };
  const args = [{ owner_id: 'own' }, { level: 'COMPANY', owner_id: 'own' }, null];
  assert.deepEqual([canAdd(ctx, ...args, [{ user_id: 'ravi' }]), canAdd(ctx, ...args, [{ user_id: 'asha' }])], [true, false]);
});
