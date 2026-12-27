const test = require('node:test');
const assert = require('node:assert/strict');

const config = require.resolve('../config/supabase');
require.cache[config] = { id: config, filename: config, loaded: true, exports: { supabaseAdmin: {} } };
const { payOf, sameThing, lastDay } = require('../utils/pay-math');
const { readRule, readRules } = require('../controllers/pay.controller');
const { areaOf } = require('../utils/live');

const MONTH = { start: '2026-11-01', end: '2026-11-30' };
const ravi = { user_id: 'ravi', role: 'EMPLOYEE', active: true, joined: '2026-01-01' };
const boss = { user_id: 'boss', role: 'OWNER', active: true, joined: '2026-01-01' };
let number = 0;
const rule = (kind, amount, more = {}) => ({ id: `r${++number}`, user_id: null, kind, amount, about: 'ALL', service_id: null, key_result_id: null, task_word: null, own_part: false, item_id: null, over_count: null, per: null, starts_on: '2026-01-01', ends_on: null, ...more });
const facts = (more = {}) => ({ days: [], tasks: [], entries: [], goals: new Map(), extras: [], ...more });
const pay = (rules, more, person = ravi) => payOf(rules, person, MONTH, facts(more));
const cut = { service: 'cut', name: 'Haircut', price: 300, qty: 1 };
const dye = { service: 'dye', name: 'Colour', price: 1000, qty: 2 };
const task = (id, items = [], more = {}) => ({ id, title: 'Work', assigned_to: 'ravi', day: '2026-11-10', items, ...more });

test('a salary is shared by the days of the month', () => {
  assert.equal(pay([rule('MONTH', 15000)]).total, 15000);
  assert.equal(pay([rule('MONTH', 15000, { starts_on: '2026-11-16' })]).total, 7500);
  assert.equal(pay([rule('MONTH', 15000)], {}, { ...ravi, joined: '2026-11-21' }).total, 5000);
  // A raise on the 16th: half of each.
  const raise = pay([rule('MONTH', 15000, { ends_on: '2026-11-15' }), rule('MONTH', 18000, { starts_on: '2026-11-16' })]);
  assert.deepEqual(raise.lines.map((l) => [l.count, l.of, l.amount]), [[15, 30, 7500], [15, 30, 9000]]);
  assert.equal(pay([rule('MONTH', 15000)], {}, { ...ravi, active: false }).total, 0);
  assert.equal(pay([rule('MONTH', 15000, { user_id: 'ravi', ends_on: '2026-11-10' })], {}, { ...ravi, active: false }).total, 5000);
  assert.equal(lastDay('2028-02-01'), '2028-02-29');
  assert.equal(lastDay('2026-12-01'), '2026-12-31');
});

test('their own rule comes before the one for everyone, and the owner has only their own', () => {
  const all = rule('MONTH', 10000);
  assert.equal(pay([all, rule('MONTH', 20000, { user_id: 'ravi' })]).total, 20000);
  assert.equal(pay([all, rule('MONTH', 20000, { user_id: 'asha' })]).total, 10000);
  assert.equal(pay([all], {}, boss).total, 0);
  assert.equal(pay([all, rule('MONTH', 5000, { user_id: 'boss' })], {}, boss).total, 5000);
});

test('days, shares and amounts for work add up, and the more exact rule counts', () => {
  const days = ['2026-11-02', '2026-11-03'].map((day) => ({ user_id: 'ravi', day }));
  assert.equal(pay([rule('DAY', 500)], { days: [...days, { user_id: 'asha', day: '2026-11-02' }] }).total, 1000);
  const tasks = [task('a', [cut, dye]), task('b', [cut]), task('c', [cut], { assigned_to: 'asha' })];
  assert.equal(pay([rule('PERCENT', 10)], { tasks }).total, 260);
  const exact = pay([rule('PERCENT', 10), rule('PERCENT', 20, { about: 'SERVICE', service_id: 'dye' })], { tasks });
  assert.deepEqual(exact.lines.map((l) => [l.about, l.base, l.amount]).sort(), [['ALL', 600, 60], ['SERVICE', 2000, 400]]);
  assert.deepEqual(exact.lines.find((l) => l.about === 'ALL').tasks, ['a', 'b']);
  // Something written by hand has no line on the list: only the rule for all work counts.
  assert.equal(pay([rule('PERCENT', 10, { about: 'SERVICE', service_id: 'cut' })], { tasks: [task('a', [{ service: null, name: 'Haircut', price: 300, qty: 1 }])] }).total, 0);
  assert.equal(pay([rule('PERCENT', 10, { about: 'SERVICE', service_id: null })], { tasks: [task('a', [{ service: null, name: 'x', price: 300, qty: 1 }])] }).total, 0);
  assert.equal(pay([rule('TASK', 50)], { tasks }).total, 100);
  assert.equal(pay([rule('TASK', 50), rule('TASK', 200, { about: 'SERVICE', service_id: 'dye' })], { tasks }).total, 450);
  assert.equal(pay([rule('TASK', 50), rule('TASK', 80, { task_word: 'install' })], { tasks: [task('a', [], { title: 'Install the AC' }), task('b')] }).total, 130);
  assert.equal(pay([rule('TASK', 200, { about: 'SERVICE', service_id: 'dye' }), rule('TASK', 70, { user_id: 'ravi' })], { tasks }).total, 140);
  // Different kinds add up.
  assert.equal(pay([rule('DAY', 500), rule('PERCENT', 10), rule('TASK', 50)], { days, tasks }).total, 1360);
});

test('a rule counts only between its days, and paid work is not paid twice', () => {
  const tasks = [task('a', [cut], { day: '2026-11-10' }), task('b', [cut], { day: '2026-11-20' })];
  const change = [rule('PERCENT', 10, { ends_on: '2026-11-14' }), rule('PERCENT', 50, { starts_on: '2026-11-15' })];
  assert.deepEqual(pay(change, { tasks }).lines.map((l) => l.amount), [30, 150]);
  // Both for one moment, when a change was saved halfway: the newer one.
  assert.deepEqual(pay([rule('PERCENT', 10), rule('PERCENT', 50, { starts_on: '2026-11-15' })], { tasks }).lines.map((l) => l.amount), [30, 150]);
  assert.equal(pay([rule('TASK', 50)], { tasks, paidTasks: new Map([['ravi', new Set(['a'])]]) }).total, 50);
});

test('a goal pays a bonus each time it was reached, to whoever it is for', () => {
  const period = (end, met, more = {}) => ({ start: '2026-11-01', end, met, own: new Set(), people: null, ...more });
  const goals = (list) => ({ goals: new Map([['sales', list]]) });
  const bonus = (more) => rule('GOAL', 2000, { about: 'GOAL', key_result_id: 'sales', ...more });
  assert.equal(pay([bonus()], goals([period('2026-11-08', true), period('2026-11-15', false), period('2026-11-22', true)])).total, 4000);
  assert.equal(pay([bonus()], goals([period('2026-11-30', true, { people: new Set(['asha']) })])).total, 0);
  assert.equal(pay([bonus({ user_id: 'ravi' })], goals([period('2026-11-30', true, { people: new Set(['asha']) })])).total, 2000);
  assert.equal(pay([bonus({ own_part: true })], goals([period('2026-11-30', false, { own: new Set(['ravi']) })])).total, 2000);
  assert.equal(pay([bonus({ own_part: true })], goals([period('2026-11-30', true)])).total, 0);
  assert.equal(pay([bonus({ key_result_id: null })], goals([period('2026-11-30', true)])).total, 0);
  const added = rule('PERCENT', 5, { about: 'GOAL', key_result_id: 'sales' });
  const entries = [{ user_id: 'ravi', key_result_id: 'sales', day: '2026-11-05', amount: 10000 }, { user_id: 'ravi', key_result_id: 'other', day: '2026-11-05', amount: 9 }];
  assert.equal(pay([added, rule('PERCENT', 10)], { entries, tasks: [task('a', [cut])] }).total, 530);
});

test('extras and advances are added as they are, to the cent', () => {
  const extras = [{ id: 'x', user_id: 'ravi', day: '2026-11-05', amount: '500.10', note: 'Festival' }, { id: 'y', user_id: 'ravi', day: '2026-11-06', amount: '-2000', note: 'Advance' }, { id: 'z', user_id: 'asha', day: '2026-11-06', amount: 9, note: 'Other' }];
  assert.equal(pay([rule('MONTH', 10000)], { extras }).total, 8500.1);
  assert.equal(pay([rule('PERCENT', 33.33)], { tasks: [task('a', [{ service: null, name: 'x', price: 0.1, qty: 3 }])] }).total, 0.1);
});

test('rules as sent are checked, and never start before this month', () => {
  const id = '11111111-1111-4111-8111-111111111111';
  const ok = (body) => readRule(body, '2026-11-20').value;
  const bad = (body) => assert.ok(readRule(body, '2026-11-20').error, JSON.stringify(body));
  assert.equal(ok({ kind: 'MONTH', amount: '15000', from: '2026-11-01' }).starts_on, '2026-11-01');
  assert.equal(ok({ kind: 'MONTH', amount: 1 }).starts_on, '2026-11-20');
  assert.deepEqual([ok({ kind: 'TASK', amount: 5, taskWord: ' Install  AC ' }).task_word, ok({ kind: 'PERCENT', about: 'SERVICE', serviceId: id, amount: 5 }).service_id, ok({ kind: 'GOAL', keyResultId: id, amount: 5, ownPart: true }).own_part], ['Install AC', id, true]);
  [{ kind: 'MONTH', amount: 1, from: '2026-10-31' }, { kind: 'MONTH', amount: 1, from: '2028-01-01' }, { kind: 'MONTH', amount: 0 }, { kind: 'MONTH', amount: 'x' }, { kind: 'PERCENT', amount: 101 }, { kind: 'constructor', amount: 1 },
    { kind: 'MONTH', about: 'GOAL', amount: 1 }, { kind: 'GOAL', amount: 1 }, { kind: 'TASK', about: 'SERVICE', amount: 1 }, { kind: 'DAY', amount: 1, userId: 'me' }].forEach(bad);
  assert.ok(sameThing(ok({ kind: 'TASK', amount: 5, taskWord: 'AC' }), ok({ kind: 'TASK', amount: 9, taskWord: 'ac' })));
  assert.ok(!sameThing(ok({ kind: 'TASK', amount: 5 }), ok({ kind: 'TASK', amount: 9, userId: id })));
});

const made = (day, qty, item_id = 'shirt', user_id = 'ravi') => ({ user_id, item_id, day: `2026-11-${day}`, qty });
const piece = (kind, amount, more = {}) => rule(kind, amount, { item_id: 'shirt', ...more });

test('pieces are paid by their own price', () => {
  const counts = [made('02', 40), made('03', 60), made('03', 10, 'trouser'), made('03', 99, 'shirt', 'asha')];
  const rules = [piece('PIECE', 12), piece('PIECE', 20, { item_id: 'trouser' })];
  assert.deepEqual(pay(rules, { counts }).lines.map((l) => [l.count, l.amount]), [[100, 1200], [10, 200]]);
  // Their own price for one thing leaves the others alone.
  assert.equal(pay([...rules, piece('PIECE', 15, { user_id: 'ravi' })], { counts }).total, 1700);
  // A new price from the 3rd.
  assert.equal(pay([piece('PIECE', 10, { ends_on: '2026-11-02' }), piece('PIECE', 20, { starts_on: '2026-11-03' })], { counts }).total, 1600);
  assert.equal(pay([piece('PIECE', 4.5)], { counts: [made('02', 12.5)] }).total, 56.25);
  assert.equal(pay(rules, { counts: counts.map((c) => ({ ...c, user_id: 'boss' })) }, boss).total, 0);
});

test('above a number each one pays more, in a day or in the month', () => {
  const counts = [made('02', 60), made('02', 10), made('03', 40), made('04', 80)]; // 70, 40 and 80: 190
  const over = (n, more) => piece('OVER', 2, { over_count: n, per: 'MONTH', ...more });
  assert.deepEqual(pay([over(100)], { counts }).lines.map((l) => [l.count, l.over, l.per, l.amount]), [[90, 100, 'MONTH', 180]]);
  assert.equal(pay([over(50, { per: 'DAY' })], { counts }).total, 100); // 20 + 30
  assert.equal(pay([over(100), over(150)], { counts }).total, 260); // steps add up: 90 and 40
  assert.equal(pay([over(100), over(150), over(180, { user_id: 'ravi' })], { counts }).total, 20); // own steps replace all of them
  assert.equal(pay([over(200)], { counts }).total, 0);
});

test('a bonus for making enough comes once for each day or month', () => {
  const counts = [made('02', 30), made('02', 20), made('03', 49), made('04', 80)];
  const target = (n, per, more) => piece('TARGET', 100, { over_count: n, per, ...more });
  assert.equal(pay([target(50, 'DAY')], { counts }).total, 200);
  assert.equal(pay([target(50, 'MONTH')], { counts }).total, 100);
  assert.equal(pay([target(180, 'MONTH')], { counts }).total, 0);
  // Reached before the rule began.
  assert.equal(pay([target(50, 'MONTH', { starts_on: '2026-11-04' })], { counts }).total, 0);
});

test('days off, coming often and allowances', () => {
  const days = Array.from({ length: 24 }, (_, i) => ({ user_id: 'ravi', day: `2026-11-${String(i + 1).padStart(2, '0')}`, off: i % 7 === 0 }));
  assert.equal(pay([rule('OFFDAY', 300), rule('DAY', 500)], { days }).total, 4 * 300 + 24 * 500);
  assert.equal(pay([rule('FULL', 1000, { over_count: 24, per: 'MONTH' }), rule('FULL', 500, { over_count: 26, per: 'MONTH' })], { days }).total, 1000);
  const travel = (amount, more) => rule('ALLOWANCE', amount, { task_word: 'Travel', per: 'MONTH', ...more });
  assert.deepEqual(pay([travel(1500), rule('ALLOWANCE', 100, { task_word: 'Food', per: 'DAY' })], { days }).lines.map((l) => [l.label, l.amount]), [['Travel', 1500], ['Food', 2400]]);
  assert.equal(pay([travel(1500), travel(2000, { user_id: 'ravi', task_word: 'travel' })]).total, 2000);
  assert.equal(pay([travel(1500, { starts_on: '2026-11-16' })]).total, 750);
  assert.equal(pay([travel(1500)], {}, { ...ravi, active: false }).total, 0);
  assert.ok(!('rule_id' in pay([travel(1500)]).lines[0]));
});

test('work on time and happy customers', () => {
  const tasks = [task('a', [], { on_time: true }), task('b', [], { on_time: false }), task('c', [], { on_time: true })];
  assert.equal(pay([rule('ON_TIME', 20)], { tasks }).total, 40);
  const paidTasks = new Map([['ravi', new Set(['a'])]]);
  assert.equal(pay([rule('ON_TIME', 20)], { tasks, paidTasks }).total, 20);
  // The answer to work that was paid before still counts.
  assert.equal(pay([rule('HAPPY', 50)], { tasks, paidTasks, answers: [{ id: 'a', user_id: 'ravi', day: '2026-11-12' }, { id: 'z', user_id: 'asha', day: '2026-11-12' }] }).total, 50);
});

test('rules by number are checked as sent', () => {
  const read = (body) => readRules(body, '2026-11-20');
  const list = read({ kind: 'PIECE', lines: [{ item: ' Shirt ', amount: 12 }, { item: 'Trouser', amount: '20' }] }).list;
  assert.deepEqual(list.map((l) => [l.item, l.value.amount, l.value.per, l.value.over_count]), [['Shirt', 12, null, null], ['Trouser', 20, null, null]]);
  assert.deepEqual([read({ kind: 'OVER', item: 'Shirt', amount: 2, over: '500', per: 'MONTH' }).list[0].value.over_count, read({ kind: 'FULL', amount: 2, over: 26 }).list[0].value.per], [500, 'MONTH']);
  [{ kind: 'PIECE', amount: 1 }, { kind: 'PIECE', lines: [] }, { kind: 'PIECE', lines: [null] }, { kind: 'PIECE', lines: [{ item: 'a', amount: 1 }, { item: 'A', amount: 2 }] }, { kind: 'DAY', lines: [{ amount: 1 }] },
    { kind: 'OVER', item: 'a', amount: 1, per: 'MONTH' }, { kind: 'OVER', item: 'a', amount: 1, over: 5 }, { kind: 'OVER', item: 'a', amount: 1, over: 5, per: 'YEAR' }, { kind: 'TARGET', item: 'a', amount: 1, over: 0, per: 'DAY' },
    { kind: 'FULL', amount: 1, over: 32 }, { kind: 'FULL', amount: 1, over: 2.5 }, { kind: 'ALLOWANCE', amount: 1, per: 'DAY' }, { kind: 'ALLOWANCE', amount: 1, taskWord: 'Food' }].forEach((body) => assert.ok(read(body).error, JSON.stringify(body)));
  const step = (over) => ({ ...rule('OVER', 1), item_id: 'a', per: 'DAY', over_count: over });
  assert.ok(!sameThing(step(5), step(6)));
  assert.ok(sameThing(step(5), step(5)));
});

test('nobody hears that pay changed', () => assert.equal(areaOf('/api/companies/1/pay/rules'), 'pay'));
