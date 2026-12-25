// The lists that come with the app must be ones the server accepts.
const test = require('node:test');
const assert = require('node:assert/strict');
const supabasePath = require.resolve('../config/supabase');
require.cache[supabasePath] = { id: supabasePath, filename: supabasePath, loaded: true, exports: { supabaseAdmin: {} } };
const { readSteps } = require('../utils/steps');
const { WORKPLACES } = require('../config/levels');

test('every ready checklist can be saved, and every workplace has some', async () => {
  const { READY } = await import('../../client/src/utils/readyChecklists.js');
  for (const { name, steps, workplace } of READY) {
    assert.ok(name.length <= 80 && WORKPLACES.includes(workplace), name);
    assert.deepEqual(readSteps(steps).value, steps, name);
  }
  assert.equal(new Set(READY.map((r) => r.name)).size, READY.length);
  WORKPLACES.forEach((w) => assert.ok(READY.some((r) => r.workplace === w), w));
});
