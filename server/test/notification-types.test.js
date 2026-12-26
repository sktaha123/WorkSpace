const { test } = require('node:test');
const assert = require('node:assert');

const stub = (path, exports) => { const id = require.resolve(path); require.cache[id] = { id, filename: id, loaded: true, exports }; };
let filters;
const from = () => {
  const query = { data: [], count: 0, error: null };
  ['select', 'eq', 'in', 'order', 'range'].forEach((step) => { query[step] = (...args) => { filters.push([step, ...args]); return query; }; });
  return query;
};
stub('../config/supabase', { supabaseAdmin: { from } });
stub('../utils/notice-photos', { withPhotos: async (_, notices) => notices });
const { getNotifications } = require('../controllers/notification.controller');

const ask = async (query) => {
  filters = [];
  let code;
  await getNotifications({ query, user: { id: 'me' } }, { status: (c) => { code = c; return { json: () => {} }; } });
  assert.equal(code, 200);
  assert.ok(filters.filter(([step, column, value]) => step === 'eq' && column === 'user_id' && value === 'me').length === 2, 'only their own');
  return filters.find(([step]) => step === 'in');
};

test('several types can be asked for at once', async () => assert.deepEqual(await ask({ types: 'TASK_DUE,TASK_LATE' }), ['in', 'type', ['TASK_DUE', 'TASK_LATE']]));
test('without types, or with odd ones, everything comes', async () => {
  for (const types of [undefined, '', ',', 'x;drop', ['A'], 'A'.repeat(1001)]) assert.equal(await ask({ types }), undefined);
});
