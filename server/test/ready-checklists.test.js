// The lists that come with the app must be ones the server accepts.
const test = require('node:test');
const assert = require('node:assert/strict');
const supabasePath = require.resolve('../config/supabase');
require.cache[supabasePath] = { id: supabasePath, filename: supabasePath, loaded: true, exports: { supabaseAdmin: {} } };
const { readSteps } = require('../utils/steps');
const { validateKeyResultFields, validateTime } = require('../utils/okr');
const { BUSINESSES, WORKPLACES } = require('../config/levels');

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
