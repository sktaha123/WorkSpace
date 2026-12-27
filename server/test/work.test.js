const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const config = require.resolve('../config/supabase');
require.cache[config] = { id: config, filename: config, loaded: true, exports: { supabaseAdmin: {} } };
const { USUAL_STAGES, readStages, readFields, readDetails, detailsLeft } = require('../config/work');
const { readItems, totalOf } = require('../utils/sales');
const { readService } = require('../controllers/service.controller');
const client = import(pathToFileURL(path.resolve(__dirname, '../../client/src/utils/work.js')));

const OWN = [
  { id: 'new', name: 'New', kind: 'TODO' }, { id: 'cut', name: 'Cutting', kind: 'IN_PROGRESS' }, { id: 'sew', name: 'Sewing', kind: 'IN_PROGRESS' },
  { id: 'check', name: 'Checking', kind: 'REVIEW' }, { id: 'ready', name: 'Ready', kind: 'COMPLETED' }, { id: 'paid', name: 'Paid', kind: 'COMPLETED' },
];

test('steps cover all four parts, with one for checking', () => {
  assert.deepEqual(readStages(OWN).value, OWN);
  assert.deepEqual(readStages([...OWN].reverse()).value.map((s) => s.kind), OWN.map((s) => s.kind));
  assert.equal(readStages(USUAL_STAGES).value, null);
  assert.equal(readStages(null).value, null);
  assert.ok(readStages(OWN.filter((s) => s.kind !== 'COMPLETED')).error);
  assert.ok(readStages([...OWN, { name: 'Second check', kind: 'REVIEW' }]).error);
  assert.ok(readStages([...OWN, { name: ' cutting ', kind: 'TODO' }]).error);
  assert.ok(readStages([...OWN, { name: '', kind: 'TODO' }]).error);
  assert.ok(readStages([...OWN, { name: 'X', kind: 'LOST' }]).error);
  assert.ok(readStages('no').error);
});

test('details take the right kind of answer and keep what was there', () => {
  const { value: fields, error } = readFields([
    { id: 'car', name: 'Car number', type: 'TEXT', required: true }, { id: 'size', name: 'Size', type: 'CHOICE', options: ['Small', ' Large ', 'Small'] },
    { id: 'km', name: 'Distance', type: 'NUMBER' }, { id: 'day', name: 'Bought on', type: 'DATE' }, { id: 'ok', name: 'Under warranty', type: 'YESNO' },
  ]);
  assert.equal(error, undefined);
  assert.deepEqual(fields[1].options, ['Small', 'Large']);
  assert.ok(readFields([{ name: 'Size', type: 'CHOICE', options: ['One'] }]).error);
  assert.ok(readFields([{ name: 'A', type: 'TEXT' }, { name: 'a', type: 'TEXT' }]).error);
  assert.ok(readFields([{ name: 'A', type: 'FILE' }]).error);
  const company = { task_fields: fields };
  assert.deepEqual(readDetails(company, { car: ' MH 01 ', size: 'Large', km: '12.5', day: '2026-12-01', ok: false, other: 'x' }, { gone: 'kept' }).value,
    { gone: 'kept', car: 'MH 01', size: 'Large', km: 12.5, day: '2026-12-01', ok: false });
  assert.deepEqual(readDetails(company, { car: '' }, { car: 'MH', km: 3 }).value, { km: 3 });
  assert.deepEqual(readDetails(company, { size: 'Huge' }, { size: 'Huge' }).value, { size: 'Huge' });
  [{ size: 'Huge' }, { km: 'far' }, { day: '1 May' }, { ok: 'yes' }, { car: 5 }, { car: 'x'.repeat(301) }, { km: true }].forEach((sent) => assert.ok(readDetails(company, sent).error, JSON.stringify(sent)));
  assert.ok(readDetails(company, []).error);
  assert.equal(detailsLeft(company, { details: {} }), 'Fill in Car number first.');
  assert.equal(detailsLeft(company, { details: { car: 'x' } }), null);
  assert.equal(detailsLeft({}, {}), null);
});

test('a price is what was agreed, to the cent', () => {
  const { value } = readItems([{ name: ' Hair  cut ', price: '300', qty: 2 }, { name: 'Oil', price: 0.1, qty: 3 }]);
  assert.deepEqual(value, [{ service: null, name: 'Hair cut', price: 300, qty: 2 }, { service: null, name: 'Oil', price: 0.1, qty: 3 }]);
  assert.equal(totalOf(value), 600.3);
  [[{ name: '', price: 1 }], [{ name: 'a', price: -1 }], [{ name: 'a', price: '' }], [{ name: 'a', price: 1, qty: 0 }], [{ name: 'a', price: 'x' }], Array(31).fill({ name: 'a', price: 1 }), 'x', [null]]
    .forEach((sent) => assert.ok(readItems(sent).error, JSON.stringify(sent).slice(0, 60)));
  assert.deepEqual(readService({ name: ' Haircut ', price: '250.50' }, { creating: true }).value, { name: 'Haircut', price: 250.5 });
  assert.ok(readService({ name: 'Haircut' }, { creating: true }).error);
  assert.deepEqual(readService({ price: 5 }).value, { price: 5 });
});

test('the screens find the step a task is at, and the next one', async () => {
  const { stagesOf, stageOf, nextStep, money, totalOf: clientTotal, detailsLeft: left } = await client;
  const usual = stagesOf({});
  assert.deepEqual(usual.map((s) => [s.id, s.title]), USUAL_STAGES.map((s) => [s.id, s.name]));
  assert.deepEqual(nextStep(usual, { status: 'TODO' }, false), { label: 'Start', stage: 'IN_PROGRESS' });
  assert.deepEqual(nextStep(usual, { status: 'IN_PROGRESS' }, false), { label: 'Send for review', stage: 'REVIEW' });
  assert.deepEqual(nextStep(usual, { status: 'IN_PROGRESS' }, true), { label: 'Mark done', stage: 'COMPLETED' });
  assert.equal(nextStep(usual, { status: 'COMPLETED' }, true), null);
  assert.equal(nextStep(usual, { status: 'REVIEW' }, true), null);
  assert.equal(nextStep(usual, { status: 'TODO' }, true, false), null);
  const own = stagesOf({ stages: OWN });
  assert.equal(stageOf(own, { status: 'IN_PROGRESS', stage: 'sew' }).id, 'sew');
  assert.equal(stageOf(own, { status: 'REVIEW', stage: 'sew' }).id, 'check');
  assert.equal(stageOf(own, { status: 'IN_PROGRESS', stage: 'gone' }).id, 'cut');
  assert.deepEqual(nextStep(own, { status: 'IN_PROGRESS', stage: 'cut' }, true), { label: 'Move to Sewing', stage: 'sew' });
  assert.deepEqual(nextStep(own, { status: 'IN_PROGRESS', stage: 'sew' }, true), { label: 'Mark done', stage: 'ready' });
  assert.deepEqual(nextStep(own, { status: 'COMPLETED' }, true), { label: 'Move to Paid', stage: 'paid' });
  assert.equal(nextStep(own, { status: 'COMPLETED' }, false), null);
  assert.equal(money({ currency: '₹' }, 120000), '₹1,20,000');
  assert.equal(clientTotal([{ price: '0.1', qty: 3 }, { price: 600, qty: '1' }]), 600.3);
  assert.equal(left({ task_fields: [{ id: 'a', required: true }] }, { details: { a: false } }).length, 0);
});
