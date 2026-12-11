const test = require('node:test');
const assert = require('node:assert/strict');

// Replace the Supabase client with a fake before the middleware loads it.
const events = [];
const fake = {
  getUser: async () => ({ data: { user: null }, error: new Error('unset') }),
  rows: () => ({ data: null, error: null }),
  from(table) {
    const filters = {};
    const b = {
      select: () => b,
      eq: (k, v) => { filters[k] = v; return b; },
      single: () => b,
      maybeSingle: () => b,
      then(resolve, reject) {
        events.push(`start:${table}`);
        return Promise.resolve(fake.rows(table, { ...filters })).then((r) => { events.push(`end:${table}`); return r; }).then(resolve, reject);
      },
    };
    return b;
  },
  auth: { getUser: (token) => { events.push('start:getUser'); return Promise.resolve(fake.getUser(token)).then((r) => { events.push('end:getUser'); return r; }); } },
};
const supabasePath = require.resolve('../config/supabase');
require.cache[supabasePath] = { id: supabasePath, filename: supabasePath, loaded: true, exports: { supabaseAdmin: fake } };

const { authenticateToken, unverifiedSubject } = require('../middleware/auth.middleware');
const { checkCompanyAccess } = require('../middleware/tenant.middleware');

const ID = '11111111-2222-3333-4444-555555555555';
const OTHER = '99999999-8888-7777-6666-555555555555';
const jwt = (sub) => `h.${Buffer.from(JSON.stringify({ sub })).toString('base64url')}.s`;
const delay = (ms, value) => new Promise((r) => setTimeout(() => r(value), ms));

const fakeRes = () => ({ code: 200, body: null, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } });
const run = async (mw, req) => { const res = fakeRes(); let nextCalled = false; await mw(req, res, () => { nextCalled = true; }); return { res, nextCalled }; };

test('unverifiedSubject reads a valid uuid subject and rejects anything else', () => {
  assert.equal(unverifiedSubject(jwt(ID)), ID);
  assert.equal(unverifiedSubject(jwt('not-a-uuid')), null);
  assert.equal(unverifiedSubject('garbage'), null);
  assert.equal(unverifiedSubject('a.%%%.c'), null);
  assert.equal(unverifiedSubject(`h.${Buffer.from('null').toString('base64url')}.s`), null);
});

test('auth starts the profile read before token verification finishes', async () => {
  events.length = 0;
  fake.getUser = () => delay(20, { data: { user: { id: ID, email: 'a@b.c' } }, error: null });
  fake.rows = (table) => delay(5, { data: { id: ID, name: 'Ann', system_role: 'USER' } });
  const req = { headers: { authorization: `Bearer ${jwt(ID)}` } };
  const { nextCalled } = await run(authenticateToken, req);
  assert.equal(nextCalled, true);
  assert.equal(req.user.id, ID);
  assert.equal(req.user.name, 'Ann');
  assert.ok(events.indexOf('start:profiles') < events.indexOf('end:getUser'), 'profile read should overlap verification');
});

test('auth ignores a profile fetched for an id the token does not verify as', async () => {
  events.length = 0;
  const seen = [];
  // Token claims OTHER, but Supabase says the verified user is ID.
  fake.getUser = () => delay(10, { data: { user: { id: ID, email: 'a@b.c' } }, error: null });
  fake.rows = (table, f) => { seen.push(f.id); return { data: { id: f.id, name: f.id === ID ? 'Real' : 'Wrong', system_role: f.id === ID ? 'USER' : 'SUPER_ADMIN' } }; };
  const req = { headers: { authorization: `Bearer ${jwt(OTHER)}` } };
  const { nextCalled } = await run(authenticateToken, req);
  assert.equal(nextCalled, true);
  assert.equal(req.user.name, 'Real');
  assert.equal(req.user.system_role, 'USER', 'the other id\'s profile must never be used');
  assert.deepEqual(seen.sort(), [ID, OTHER].sort());
});

test('auth rejects an invalid token with 401 and attaches no user', async () => {
  fake.getUser = () => ({ data: { user: null }, error: new Error('bad jwt') });
  fake.rows = () => ({ data: { id: ID, system_role: 'SUPER_ADMIN' } });
  const req = { headers: { authorization: `Bearer ${jwt(ID)}` } };
  const { res, nextCalled } = await run(authenticateToken, req);
  assert.equal(res.code, 401);
  assert.equal(nextCalled, false);
  assert.equal(req.user, undefined);
});

test('auth rejects a missing token with 401', async () => {
  const { res, nextCalled } = await run(authenticateToken, { headers: {} });
  assert.equal(res.code, 401);
  assert.equal(nextCalled, false);
});

test('auth survives a profile read that fails after verification already failed', async () => {
  fake.getUser = () => ({ data: { user: null }, error: new Error('bad jwt') });
  fake.rows = () => Promise.reject(new Error('db down'));
  const { res } = await run(authenticateToken, { headers: { authorization: `Bearer ${jwt(ID)}` } });
  assert.equal(res.code, 401);
  await delay(10); // an unhandled rejection would fail the run here
});

const tenantReq = (role = 'USER') => ({ params: { companyId: 'c1' }, headers: {}, query: {}, body: {}, user: { id: ID, system_role: role } });

test('tenant reads company and membership together, then admits an active member', async () => {
  events.length = 0;
  fake.rows = (table) => delay(10, table === 'companies'
    ? { data: { id: 'c1', status: 'ACTIVE' } }
    : { data: { role: 'MANAGER', status: 'ACTIVE' } });
  const req = tenantReq();
  const { nextCalled } = await run(checkCompanyAccess, req);
  assert.equal(nextCalled, true);
  assert.equal(req.company.id, 'c1');
  assert.equal(req.membership.role, 'MANAGER');
  assert.ok(events.indexOf('start:company_members') < events.indexOf('end:companies'), 'both reads should overlap');
});

test('tenant answers 404 for an unknown company even though membership was read too', async () => {
  fake.rows = (table) => (table === 'companies' ? { data: null, error: new Error('none') } : { data: { role: 'OWNER', status: 'ACTIVE' } });
  const { res, nextCalled } = await run(checkCompanyAccess, tenantReq());
  assert.equal(res.code, 404);
  assert.equal(nextCalled, false);
});

test('tenant keeps suspended-company check ahead of membership', async () => {
  fake.rows = (table) => (table === 'companies' ? { data: { id: 'c1', status: 'SUSPENDED' } } : { data: null, error: new Error('none') });
  const { res } = await run(checkCompanyAccess, tenantReq());
  assert.equal(res.code, 403);
  assert.match(res.body.message, /suspended/);
});

test('tenant refuses a non-member and an inactive member', async () => {
  fake.rows = (table) => (table === 'companies' ? { data: { id: 'c1', status: 'ACTIVE' } } : { data: null, error: new Error('none') });
  assert.equal((await run(checkCompanyAccess, tenantReq())).res.code, 403);
  fake.rows = (table) => (table === 'companies' ? { data: { id: 'c1', status: 'ACTIVE' } } : { data: { role: 'EMPLOYEE', status: 'REMOVED' } });
  const { res, nextCalled } = await run(checkCompanyAccess, tenantReq());
  assert.equal(res.code, 403);
  assert.equal(nextCalled, false);
});

test('tenant lets a super admin in without reading membership, even into a suspended company', async () => {
  events.length = 0;
  fake.rows = (table) => (table === 'companies' ? { data: { id: 'c1', status: 'SUSPENDED' } } : { data: null, error: new Error('should not be read') });
  const req = tenantReq('SUPER_ADMIN');
  const { nextCalled } = await run(checkCompanyAccess, req);
  assert.equal(nextCalled, true);
  assert.deepEqual(req.membership, { role: 'OWNER', status: 'ACTIVE' });
  assert.equal(events.includes('start:company_members'), false);
});

test('tenant requires a company id', async () => {
  const req = tenantReq();
  req.params = {};
  const { res } = await run(checkCompanyAccess, req);
  assert.equal(res.code, 400);
});
