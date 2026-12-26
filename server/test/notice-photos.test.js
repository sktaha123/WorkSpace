const { test, beforeEach } = require('node:test');
const assert = require('node:assert');

const stub = (path, exports) => { const id = require.resolve(path); require.cache[id] = { id, filename: id, loaded: true, exports }; };
let tables;
const from = (name) => {
  const query = { error: null, data: tables[name] };
  ['select', 'eq', 'in', 'order'].forEach((step) => { query[step] = () => query; });
  if (tables[name] instanceof Error) { query.error = tables[name]; query.data = null; }
  return query;
};
stub('../config/supabase', { supabaseAdmin: { from } });
stub('../utils/storage', { signMany: async (paths) => Object.fromEntries(paths.map((p) => [p, `signed:${p}`])) });
const { withPhotos } = require('../utils/notice-photos');

const notice = (more) => ({ id: 'n', type: 'TASK_REVIEW', entity_type: 'TASK', related_entity_id: 't1', ...more });
const photoFor = async (more) => (await withPhotos('me', [notice(more)]))[0].photo;

beforeEach(() => {
  tables = {
    company_members: [{ company_id: 'c', role: 'MANAGER', companies: { status: 'ACTIVE' } }],
    tasks: [{ id: 't1', company_id: 'c', assigned_to: 'ravi', created_by: 'meera' }],
    task_photos: [{ task_id: 't1', path: 'first' }, { task_id: 't1', path: 'newest' }],
  };
});

test('finished work shows its newest photo', async () => assert.equal(await photoFor(), 'signed:newest'));
test('other notices show none', async () => assert.equal(await photoFor({ type: 'TASK_ASSIGNED' }), undefined));
test('an employee sees photos of their own tasks only', async () => {
  tables.company_members[0].role = 'EMPLOYEE';
  assert.equal(await photoFor(), undefined);
  tables.tasks[0].assigned_to = 'me';
  assert.equal(await photoFor(), 'signed:newest');
});
test('no photo after leaving the company, or once it is closed', async () => {
  tables.company_members[0].companies.status = 'CLOSED';
  assert.equal(await photoFor(), undefined);
  tables.company_members = [];
  assert.equal(await photoFor(), undefined);
});
test('a failure leaves the notices as they are', async () => {
  tables.tasks = new Error('down');
  assert.deepEqual(await withPhotos('me', [notice()]), [notice()]);
});
