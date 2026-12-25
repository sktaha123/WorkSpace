const test = require('node:test');
const assert = require('node:assert/strict');

const db = {};
const query = (table) => {
  const filters = []; let one = false; let write = null; let patch = null;
  const b = {
    select: () => b,
    eq: (k, v) => { filters.push((r) => r[k] === v); return b; },
    single: () => { one = true; return b; },
    insert: (row) => { write = [{ id: 'new', ...row }]; db[table].push(...write); return b; },
    update: (row) => { patch = row; return b; },
    then: (ok, fail) => {
      const rows = write || db[table].filter((r) => filters.every((f) => f(r)));
      if (patch) rows.forEach((r) => Object.assign(r, patch));
      return Promise.resolve({ data: one ? rows[0] || null : rows, error: null }).then(ok, fail);
    },
  };
  return b;
};
const supabasePath = require.resolve('../config/supabase');
require.cache[supabasePath] = { id: supabasePath, filename: supabasePath, loaded: true, exports: { supabaseAdmin: { from: query } } };

const { hasFeature, setupColumns, FEATURES } = require('../config/levels');
const { createCompany, updateSetup } = require('../controllers/company.controller');

const call = async (handler, body) => {
  const res = { status(c) { this.code = c; return this; }, json(b) { this.body = b; } };
  await handler({ user: { id: 'own' }, company: { id: 'c' }, body }, res);
  return res;
};
test.beforeEach(() => Object.assign(db, {
  companies: [{ id: 'c', name: 'Acme', level: 'TEAM', extra_features: [], workplace: null }, { id: 'd', level: 'TEAM' }],
  company_members: [], chats: [],
}));

test('Team has everything, Simple only what was turned on', () => {
  assert.ok(FEATURES.every((f) => hasFeature({ level: 'TEAM' }, f)));
  assert.ok(FEATURES.every((f) => hasFeature({}, f)), 'a company without a level keeps everything');
  assert.deepEqual(FEATURES.filter((f) => hasFeature({ level: 'SIMPLE', extra_features: ['GOALS'] }, f)), ['GOALS']);
  assert.equal(hasFeature({ level: 'SIMPLE', extra_features: null }, 'GOALS'), false);
});

test('only known answers are saved', () => {
  assert.deepEqual(setupColumns({ level: 'SIMPLE', extraFeatures: ['GOALS', 'GOALS'] }).columns, { level: 'SIMPLE', extra_features: ['GOALS'] });
  assert.deepEqual(setupColumns({}).columns, {});
  for (const bad of [{ level: 'COMPANY' }, { level: null }, { workplace: 'MOON' }, { extraFeatures: 'GOALS' }, { extraFeatures: ['CHAT'] }]) assert.ok(setupColumns(bad).error, JSON.stringify(bad));
});

test('a new company starts with what its answers chose', async () => {
  const res = await call(createCompany, { name: 'Studio', level: 'SIMPLE', workplace: 'OFFICE', extraFeatures: ['PROJECTS'] });
  assert.equal(res.code, 201);
  const made = db.companies.at(-1);
  assert.deepEqual([made.level, made.workplace, made.extra_features], ['SIMPLE', 'OFFICE', ['PROJECTS']]);
  assert.equal((await call(createCompany, { name: 'X', level: 'HUGE' })).code, 400);
  await call(createCompany, { name: 'Older app' });
  assert.equal('level' in db.companies.at(-1), false, 'the database default applies');
});

test('changing the level touches this company and nothing else in it', async () => {
  const res = await call(updateSetup, { level: 'SIMPLE', name: 'Hacked', plan: 'BIG' });
  assert.equal(res.code, 200);
  assert.deepEqual([db.companies[0].level, db.companies[0].name, db.companies[0].plan, db.companies[1].level], ['SIMPLE', 'Acme', undefined, 'TEAM']);
  assert.equal((await call(updateSetup, {})).code, 400);
  assert.equal((await call(updateSetup, { level: 'HUGE' })).code, 400);
});
