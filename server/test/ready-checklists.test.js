// The lists that come with the app must be ones the server accepts.
const test = require('node:test');
const assert = require('node:assert/strict');
const supabasePath = require.resolve('../config/supabase');
require.cache[supabasePath] = { id: supabasePath, filename: supabasePath, loaded: true, exports: { supabaseAdmin: {} } };
const { readSteps } = require('../utils/steps');
const { validateKeyResultFields, validateTime } = require('../utils/okr');
const { BUSINESSES, WORKPLACES } = require('../config/levels');
const { readWork } = require('../controllers/okr.controller');
const { goalOut } = require('../controllers/template.controller');

test('every ready checklist can be saved, and every workplace has some', async () => {
  const { READY } = await import('../../client/src/utils/readyChecklists.js');
  for (const { name, steps, workplace } of READY) {
    assert.ok(name.length <= 80 && [...WORKPLACES, ...BUSINESSES].includes(workplace), name);
    assert.deepEqual(readSteps(steps).value, steps, name);
  }
  assert.equal(new Set(READY.map((r) => r.name)).size, READY.length);
  WORKPLACES.forEach((w) => assert.ok(READY.some((r) => r.workplace === w), w));
});

test('every business has goals and checklists the server accepts', async () => {
  const [{ READY_BUSINESSES, readyLists }, levels] = await Promise.all([import('../../client/src/utils/readyBusinesses.js'), import('../../client/src/utils/levels.js')]);
  assert.deepEqual(levels.BUSINESSES.map((b) => b.id), BUSINESSES);
  assert.deepEqual([...Object.keys(READY_BUSINESSES), 'OTHER'].sort(), [...BUSINESSES].sort());
  for (const [id, { goals }] of Object.entries(READY_BUSINESSES)) {
    assert.ok(readyLists(id).length >= 4 && readyLists(id).every(Boolean), id);
    for (const { title, repeats, measure } of goals) {
      assert.equal(validateKeyResultFields({ title, target_value: 5, ...measure }, { partial: false, type: measure.type }).error, undefined, title);
      assert.ok(validateTime({ repeats }, '2027-01-01').value);
    }
  }
});

test('the prices, steps and details of every ready-made start are ones the server accepts', async () => {
  const { READY_BUSINESSES, kitOf } = await import('../../client/src/utils/readyBusinesses.js');
  for (const id of Object.keys(READY_BUSINESSES)) {
    const kit = kitOf(id);
    const read = readWork({ ...kit, services: kit.services.map((s) => ({ ...s, price: '100' })) }, { currency: '₹', stages: null, task_fields: [] });
    assert.equal(read.error, undefined, `${id} ${read.error}`);
    assert.deepEqual([read.services.length, Boolean(read.columns.stages), read.fields], [kit.services.length, Boolean(kit.stages), kit.taskFields.length], id);
  }
  assert.deepEqual(kitOf('x', { content: { goals: [1] } }), { goals: [1], checklists: [], services: [], stages: null, taskFields: [] });
});

test('a start adds to what a company has, and replaces nothing', () => {
  const own = [{ id: 'a', name: 'New', kind: 'TODO' }];
  const steps = [['Waiting', 'TODO'], ['Making', 'IN_PROGRESS'], ['Checking', 'REVIEW'], ['Ready', 'COMPLETED']].map(([name, kind]) => ({ name, kind }));
  const company = { currency: '₹', stages: own, task_fields: [{ id: 'f1', name: 'Room', type: 'TEXT', required: true }] };
  assert.deepEqual(readWork({ stages: steps, taskFields: [{ id: 'z', name: ' room ', type: 'NUMBER' }] }, company), { services: [], columns: {}, fields: 0 });
  const added = readWork({ stages: steps, taskFields: [{ id: 'f1', name: 'Size', type: 'TEXT' }], currency: '$' }, { ...company, stages: null });
  assert.equal(added.columns.stages.length, 4);
  assert.equal(added.columns.currency, '$');
  assert.deepEqual(added.columns.task_fields[0], company.task_fields[0]);
  assert.notEqual(added.columns.task_fields[1].id, 'f1');
  assert.ok(readWork({ taskFields: Array.from({ length: 10 }, (_, i) => ({ name: `D${i}`, type: 'TEXT' })) }, company).error);
  [{ services: 'x' }, { services: [null] }, { services: [{ name: 'a' }] }, { stages: [] }, { currency: 'x' }, { taskFields: [null] }].forEach((body) => assert.ok(readWork(body, { currency: '₹', stages: null }).error, JSON.stringify(body)));
});

test('a template keeps how a goal is measured, not who has it', () => {
  const number = { type: 'NUMERIC', source: 'SALES', aim: 'REACH', unit: '₹', task_word: null, target_value: '300000.00' };
  assert.deepEqual(goalOut({ title: 'Sales', repeats: 'MONTH', numbers: [{ ...number, created_at: '2' , source: 'ENTRIES' }, { ...number, created_at: '1' }] }), { title: 'Sales', repeats: 'MONTH', measure: { type: 'NUMERIC', source: 'SALES', aim: 'REACH', target_value: 300000, unit: '₹' } });
  assert.equal(goalOut({ title: 'x', repeats: 'MONTH', numbers: [] }), null);
  assert.equal(goalOut({ title: 'x', repeats: 'MONTH', numbers: [{ ...number, source: 'WORK' }] }), null);
});
