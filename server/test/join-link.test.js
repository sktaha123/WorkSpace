const test = require('node:test');
const assert = require('node:assert/strict');

const db = {};
const KEYS = { join_links: ['company_id'], join_requests: ['company_id', 'user_id'] };
const query = (table) => {
  const filters = []; let one = false; let rows = null; let change = null; let gone = false;
  const b = {
    select: () => b,
    order: () => b,
    eq: (k, v) => { filters.push((r) => r[k] === v); return b; },
    neq: (k, v) => { filters.push((r) => r[k] !== v); return b; },
    in: (k, v) => { filters.push((r) => v.includes(r[k])); return b; },
    maybeSingle: () => { one = true; return b; },
    single: () => { one = true; return b; },
    insert: (values) => { rows = [].concat(values); db[table].push(...rows); return b; },
    update: (values) => { change = values; return b; },
    delete: () => { gone = true; return b; },
    upsert: (values, { ignoreDuplicates } = {}) => {
      const old = db[table].find((r) => KEYS[table].every((k) => r[k] === values[k]));
      if (old && ignoreDuplicates) rows = [];
      else if (old) rows = [Object.assign(old, values)];
      else { rows = [{ id: `00000000-0000-4000-9000-00000000000${db[table].length + 1}`, ...values }]; db[table].push(...rows); }
      return b;
    },
    then: (ok, fail) => {
      const hit = rows || db[table].filter((r) => filters.every((f) => f(r)));
      if (gone) db[table] = db[table].filter((r) => !hit.includes(r));
      const copies = hit.map((r) => ({ ...(change ? Object.assign(r, change) : r), companies: db.companies.find((c) => c.id === r.company_id) }));
      return Promise.resolve({ data: one ? copies[0] || null : copies, error: null }).then(ok, fail);
    },
  };
  return b;
};
// What accept_join_request does (migration 28).
const rpc = async (name, { p_request, p_company }) => {
  assert.equal(name, 'accept_join_request');
  const request = db.join_requests.find((r) => r.id === p_request && r.company_id === p_company && r.status === 'PENDING');
  if (!request) return { data: null, error: null };
  Object.assign(request, { status: 'ACCEPTED', decided_at: new Date().toISOString() });
  db.company_members.push({ company_id: p_company, user_id: request.user_id, role: 'EMPLOYEE', status: 'ACTIVE' });
  return { data: request.user_id, error: null };
};
const stub = (path, exports) => { const file = require.resolve(path); require.cache[file] = { id: file, filename: file, loaded: true, exports }; };
const pushed = [];
stub('../config/supabase', { supabaseAdmin: { from: query, rpc } });
stub('../utils/push', { pushTo: (ids, alert) => pushed.push({ ids, alert }) });
const join = require('../controllers/join.controller');

const [OWN, ADM, MAN, RAVI, MIA] = [1, 2, 3, 4, 5].map((n) => `00000000-0000-4000-8000-00000000000${n}`);
const call = async (handler, user, { params = {}, body = {}, company = 'c' } = {}) => {
  const res = { status(c) { this.code = c; return this; }, json(b) { this.body = b; } };
  await handler({ user: { id: user, name: user === RAVI ? 'Ravi' : 'X' }, company: db.companies.find((c) => c.id === company), params, body }, res);
  return res;
};
const link = async (user = OWN, company = 'c') => (await call(join.makeLink, user, { company })).body.link.token;
const ask = (token, user = RAVI) => call(join.askToJoin, user, { params: { token } });
const decide = (accept, { id = db.join_requests[0].id, company } = {}) => call(join.decide, OWN, { params: { requestId: id }, body: { accept }, company });
const told = (type) => db.notifications.filter((n) => n.type === type).map((n) => n.user_id).sort();

test.beforeEach(() => {
  pushed.length = 0;
  const member = (user_id, role, status = 'ACTIVE') => ({ company_id: 'c', user_id, role, status });
  Object.assign(db, {
    companies: [{ id: 'c', name: 'Acme', status: 'ACTIVE' }, { id: 'other', name: 'Other', status: 'ACTIVE' }],
    company_members: [member(OWN, 'OWNER'), member(ADM, 'ADMIN'), member(MAN, 'MANAGER')],
    profiles: [{ id: OWN, name: 'Meera' }, { id: RAVI, name: 'Ravi' }],
    join_links: [], join_requests: [], notifications: [],
  });
});

test('a link says which company and who invited, and nothing else', async () => {
  const token = await link();
  assert.match(token, /^[\w-]{24}$/);
  assert.deepEqual((await call(join.previewLink, null, { params: { token } })).body, { success: true, company: 'Acme', invitedBy: 'Meera' });
  db.company_members[0].role = 'EMPLOYEE';
  assert.equal((await call(join.previewLink, null, { params: { token } })).body.invitedBy, null);
});

test('a link stops after 7 days, when turned off, when replaced and when the company is suspended', async () => {
  const works = async (token) => {
    const codes = [(await call(join.previewLink, null, { params: { token } })).code, (await ask(token)).code];
    assert.equal(codes[0], codes[1]);
    return codes[0] === 200;
  };
  const first = await link();
  const days = (new Date(db.join_links[0].expires_at) - Date.now()) / 86400000;
  assert.ok(days > 6.99 && days <= 7);
  assert.equal(await works(first), true);
  db.join_links[0].expires_at = new Date(Date.now() - 1).toISOString();
  assert.equal(await works(first), false);
  assert.equal((await call(join.getLink, OWN)).body.link, null);

  const second = await link();
  assert.equal(db.join_links.length, 1);
  assert.equal(await works(first), false);
  assert.equal(await works(second), true);
  db.companies[0].status = 'SUSPENDED';
  assert.equal(await works(second), false);
  db.companies[0].status = 'ACTIVE';
  await call(join.turnOffLink, OWN);
  assert.equal(await works(second), false);
  for (const odd of [undefined, '', 'mine', `${second}'`, { a: 1 }]) assert.equal(await works(odd), false);
});

test('asking gives no access and tells Owners and Admins once', async () => {
  const token = await link();
  assert.equal((await ask(token)).body.status, 'ASKED');
  assert.equal((await ask(token)).body.status, 'ASKED');
  assert.equal(db.company_members.length, 3);
  assert.deepEqual(told('JOIN_REQUEST'), [OWN, ADM]);
  assert.equal(db.notifications[0].title, 'Ravi wants to join');
  assert.equal(pushed.length, 1);
  assert.equal((await ask(token, MAN)).body.status, 'MEMBER');
  assert.equal(db.join_requests.length, 1);
});

test('accepting lets them in as an employee and tells them, once', async () => {
  await ask(await link());
  assert.equal((await decide(true)).code, 200);
  assert.deepEqual(db.company_members.at(-1), { company_id: 'c', user_id: RAVI, role: 'EMPLOYEE', status: 'ACTIVE' });
  assert.deepEqual(told('JOIN_ACCEPTED'), [RAVI]);
  assert.equal((await decide(true)).code, 409);
  assert.equal((await decide(false)).code, 409);
  assert.equal(db.company_members.length, 4);
});

test('a declined person needs a new link to ask again', async () => {
  const token = await link();
  await ask(token);
  assert.equal((await decide(false)).code, 200);
  assert.deepEqual(told('JOIN_DECLINED'), [RAVI]);
  assert.equal(db.company_members.length, 3);
  assert.equal((await ask(token)).code, 403);
  assert.equal(db.join_requests[0].status, 'DECLINED');
  db.join_requests[0].decided_at = new Date(Date.now() - 1000).toISOString();
  assert.equal((await ask(await link())).body.status, 'ASKED');
  assert.equal(db.join_requests.length, 1);
  assert.equal(db.join_requests[0].decided_at, null);
});

test('someone who left can ask again', async () => {
  db.company_members.push({ company_id: 'c', user_id: MIA, role: 'ADMIN', status: 'INACTIVE' });
  assert.equal((await ask(await link(), MIA)).body.status, 'ASKED');
});

test('another company cannot answer, and an answer must be clear', async () => {
  await ask(await link());
  for (const accept of [true, false]) assert.equal((await decide(accept, { company: 'other' })).code, 409);
  assert.equal((await decide(true, { id: 'x' })).code, 409);
  for (const accept of [undefined, 'false', 1]) assert.equal((await decide(accept)).code, 400);
  assert.equal(db.join_requests[0].status, 'PENDING');
});

test('only Owners and Admins reach the link and the requests', () => {
  const layers = require('../routes/company.routes').stack.filter((l) => /join-(link|requests)/.test(l.route?.path));
  assert.equal(layers.length, 5);
  for (const { route } of layers) {
    assert.equal(route.stack.length, 4, route.path);
    for (const [role, passes] of [['OWNER', true], ['ADMIN', true], ['MANAGER', false], ['EMPLOYEE', false]]) {
      let next = false;
      route.stack[2].handle({ membership: { role }, user: {} }, { status() { return this; }, json() {} }, () => { next = true; });
      assert.equal(next, passes, `${role} ${route.path}`);
    }
  }
});
