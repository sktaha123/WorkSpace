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
const { checkCompanyAccess, authorizeRoles } = require('../middleware/tenant.middleware');

const ID = '11111111-2222-3333-4444-555555555555';
const COMPANY = '77777777-2222-4333-8444-555555555555';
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

const tenantReq = (role = 'USER') => ({ params: { companyId: COMPANY }, headers: {}, query: {}, body: {}, user: { id: ID, system_role: role } });

test('tenant reads company and membership together, then admits an active member', async () => {
  events.length = 0;
  fake.rows = (table) => delay(10, table === 'companies'
    ? { data: { id: COMPANY, status: 'ACTIVE' } }
    : { data: { role: 'MANAGER', status: 'ACTIVE' } });
  const req = tenantReq();
  const { nextCalled } = await run(checkCompanyAccess, req);
  assert.equal(nextCalled, true);
  assert.equal(req.company.id, COMPANY);
  assert.equal(req.membership.role, 'MANAGER');
  assert.ok(events.indexOf('start:company_members') < events.indexOf('end:companies'), 'both reads should overlap');
});

test('tenant answers 404 for an unknown company even though membership was read too', async () => {
  fake.rows = (table) => (table === 'companies' ? { data: null, error: null } : { data: { role: 'OWNER', status: 'ACTIVE' } });
  const { res, nextCalled } = await run(checkCompanyAccess, tenantReq());
  assert.equal(res.code, 404);
  assert.equal(nextCalled, false);
});

test('tenant keeps suspended-company check ahead of membership', async () => {
  fake.rows = (table) => (table === 'companies' ? { data: { id: COMPANY, status: 'SUSPENDED' } } : { data: null, error: null });
  const { res } = await run(checkCompanyAccess, tenantReq());
  assert.equal(res.code, 403);
  assert.match(res.body.message, /suspended/);
});

test('tenant refuses a non-member and an inactive member', async () => {
  fake.rows = (table) => (table === 'companies' ? { data: { id: COMPANY, status: 'ACTIVE' } } : { data: null, error: null });
  assert.equal((await run(checkCompanyAccess, tenantReq())).res.code, 403);
  fake.rows = (table) => (table === 'companies' ? { data: { id: COMPANY, status: 'ACTIVE' } } : { data: { role: 'EMPLOYEE', status: 'REMOVED' } });
  const { res, nextCalled } = await run(checkCompanyAccess, tenantReq());
  assert.equal(res.code, 403);
  assert.equal(nextCalled, false);
});

test('a super admin has in a company only what that company gave them', async () => {
  const member = (row) => (table) => (table === 'companies' ? { data: { id: COMPANY, status: 'ACTIVE' }, error: null } : { data: row, error: null });
  fake.rows = member({ role: 'EMPLOYEE', status: 'ACTIVE' });
  const req = tenantReq('SUPER_ADMIN');
  assert.equal((await run(checkCompanyAccess, req)).nextCalled, true);
  assert.equal(req.membership.role, 'EMPLOYEE');
  const { res, nextCalled } = await run(authorizeRoles('OWNER'), req);
  assert.deepEqual([res.code, nextCalled], [403, false]);

  fake.rows = member(null);
  const stranger = await run(checkCompanyAccess, tenantReq('SUPER_ADMIN'));
  assert.deepEqual([stranger.res.code, stranger.nextCalled], [403, false]);

  fake.rows = (table) => (table === 'companies' ? { data: { id: COMPANY, status: 'SUSPENDED' }, error: null } : { data: { role: 'OWNER', status: 'ACTIVE' }, error: null });
  assert.equal((await run(checkCompanyAccess, tenantReq('SUPER_ADMIN'))).res.code, 403);
});

test('tenant requires a company id', async () => {
  const req = tenantReq();
  req.params = {};
  const { res } = await run(checkCompanyAccess, req);
  assert.equal(res.code, 400);
});

test('a database that does not answer is a 503, never a missing company or a lost membership', async () => {
  for (const down of ['companies', 'company_members']) {
    fake.rows = (table) => (table === down ? { data: null, error: new Error('down') } : { data: { id: COMPANY, role: 'OWNER', status: 'ACTIVE' }, error: null });
    const { res, nextCalled } = await run(checkCompanyAccess, tenantReq());
    assert.deepEqual([res.code, nextCalled], [503, false]);
  }
});

test('an id that is not one is a missing company, without asking the database', async () => {
  events.length = 0;
  const req = tenantReq();
  req.params.companyId = 'undefined';
  assert.equal((await run(checkCompanyAccess, req)).res.code, 404);
  assert.deepEqual(events, []);
});

const outage = Object.assign(new Error('fetch failed'), { name: 'AuthRetryableFetchError', status: 0 });
test('when the sign-in service cannot be asked, nobody is told that they are signed out', async () => {
  fake.getUser = () => ({ data: { user: null }, error: outage });
  fake.rows = () => ({ data: null, error: null });
  const { res, nextCalled } = await run(authenticateToken, { headers: { authorization: `Bearer ${jwt(ID)}` } });
  assert.deepEqual([res.code, nextCalled], [503, false]);
});

const lasting = (sub, seconds, mark) => `h.${Buffer.from(JSON.stringify({ sub, mark, exp: Math.floor(Date.now() / 1000) + seconds })).toString('base64url')}.s`;
test('requests sent together ask once who this is, and a changed profile is read again', async () => {
  const { forgetUser } = require('../utils/signed-in');
  let asked = 0;
  let name = 'Ann';
  fake.getUser = () => { asked += 1; return delay(5, { data: { user: { id: ID } }, error: null }); };
  fake.rows = () => ({ data: { id: ID, name, system_role: 'USER' }, error: null });
  const token = lasting(ID, 3600, 1);
  const enter = async () => { const req = { headers: { authorization: `Bearer ${token}` } }; await run(authenticateToken, req); return req.user?.name; };
  assert.deepEqual(await Promise.all([enter(), enter(), enter()]), ['Ann', 'Ann', 'Ann']);
  assert.equal(asked, 1);
  name = 'Anna';
  forgetUser(ID);
  assert.equal(await enter(), 'Anna');
});

test('a refused token, an ended one and a failed check are never remembered', async () => {
  let asked = 0;
  fake.rows = () => ({ data: { id: ID, system_role: 'USER' }, error: null });
  const twice = async (token) => { asked = 0; const auth = { headers: { authorization: `Bearer ${token}` } }; const codes = []; for (const _ of [1, 2]) codes.push((await run(authenticateToken, { ...auth })).res.code); return [asked, ...codes]; };
  fake.getUser = () => { asked += 1; return { data: { user: null }, error: Object.assign(new Error('bad'), { status: 403 }) }; };
  assert.deepEqual(await twice(lasting(ID, 3600, 2)), [2, 401, 401]);
  fake.getUser = () => { asked += 1; return { data: { user: null }, error: outage }; };
  assert.deepEqual(await twice(lasting(ID, 3600, 3)), [2, 503, 503]);
  fake.getUser = () => { asked += 1; return { data: { user: { id: ID } }, error: null }; };
  assert.deepEqual(await twice(lasting(ID, -5, 4)), [2, 200, 200]);
});
