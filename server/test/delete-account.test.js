const test = require('node:test');
const assert = require('node:assert/strict');

let user;
let signIn;
let due;
let files;
let removeFails;
let calls;
const stub = (path, exports) => { const file = require.resolve(path); require.cache[file] = { id: file, filename: file, loaded: true, exports }; };
const profiles = () => {
  const b = { select: () => b, is: () => b, lte: (_, day) => { calls.push(['before', day]); return b; }, limit: async () => ({ data: due, error: null }) };
  return b;
};
stub('../config/supabase', {
  supabaseAdmin: {
    from: profiles,
    auth: { admin: { getUserById: async () => (user ? { data: { user } } : { data: {}, error: new Error('down') }) } },
    rpc: async (name, args) => { calls.push([name, args.p_user]); return { data: true, error: null }; },
    storage: { from: () => ({
      list: async () => ({ data: files.map((name) => ({ name })), error: null }),
      remove: async (names) => { calls.push(['remove', names]); return { error: removeFails ? new Error('down') : null }; },
    }) },
  },
  createAuthClient: () => ({ auth: { signInWithPassword: async () => signIn, signOut: async () => ({}) } }),
});
const { proveIdentity } = require('../utils/prove-identity');
const { eraseAccounts } = require('../jobs/erase-accounts');
const { closesOn } = require('../config/account');

test.beforeEach(() => { calls = []; due = []; files = []; removeFails = false; signIn = { error: null }; });

test('people with a password type it again', async () => {
  user = { email: 'a@example.com', app_metadata: { providers: ['google', 'email'] }, last_sign_in_at: new Date().toISOString() };
  assert.equal((await proveIdentity('u')).code, 'WRONG_PASSWORD');
  assert.equal((await proveIdentity('u', { a: 1 })).code, 'WRONG_PASSWORD');
  assert.equal(await proveIdentity('u', 'secret'), null);
  signIn = { error: { status: 400 } };
  assert.equal((await proveIdentity('u', 'secret')).code, 'WRONG_PASSWORD');
  signIn = { error: Object.assign(new Error('down'), { status: 503 }) };
  await assert.rejects(proveIdentity('u', 'secret')); // never "wrong" when nobody could check
});

test('people without a password have just signed in with Google', async () => {
  user = { app_metadata: { providers: ['google'] }, last_sign_in_at: new Date().toISOString() };
  assert.equal(await proveIdentity('u'), null);
  user.last_sign_in_at = new Date(Date.now() - 11 * 60000).toISOString();
  assert.equal((await proveIdentity('u')).code, 'SIGN_IN_AGAIN');
  delete user.last_sign_in_at;
  assert.equal((await proveIdentity('u')).code, 'SIGN_IN_AGAIN');
  user = null;
  await assert.rejects(proveIdentity('u'));
});

test('an account is erased after 7 days, its own photos first', async () => {
  due = [{ id: 'ana' }];
  files = ['ana_1.png', 'ana_2.png', 'other_ana.png'];
  assert.equal(await eraseAccounts(new Date('2026-12-20T10:00:00Z')), 1);
  assert.deepEqual(calls, [['before', '2026-12-13T10:00:00.000Z'], ['remove', ['avatars/ana_1.png', 'avatars/ana_2.png']], ['erase_account', 'ana']]);
  assert.equal(closesOn('2026-12-13T10:00:00Z'), '2026-12-20T10:00:00.000Z');
});

test('when the photos cannot be removed, the account waits for the next time', async () => {
  due = [{ id: 'ana' }];
  files = ['ana_1.png'];
  removeFails = true;
  assert.equal(await eraseAccounts(), 0);
  assert.equal(calls.some(([name]) => name === 'erase_account'), false);
});
