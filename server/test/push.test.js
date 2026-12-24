const test = require('node:test');
const assert = require('node:assert/strict');
const webpush = require('web-push');

process.env.SUPABASE_URL ||= 'http://localhost';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test-key';
process.env.SUPABASE_ANON_KEY ||= 'test-key';
const { supabaseAdmin } = require('../config/supabase');

const load = (env) => {
  for (const key of ['VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'VAPID_SUBJECT']) delete process.env[key];
  Object.assign(process.env, env);
  delete require.cache[require.resolve('../utils/push')];
  return require('../utils/push');
};
const pair = webpush.generateVAPIDKeys();
const KEYS = { VAPID_PUBLIC_KEY: pair.publicKey, VAPID_PRIVATE_KEY: pair.privateKey, VAPID_SUBJECT: 'mailto:ops@example.com' };
const keys = { p256dh: 'B'.repeat(87), auth: 'A'.repeat(22) };

test('only the browsers\' own push services are accepted', () => {
  const { parseSubscription } = load({});
  for (const endpoint of ['https://fcm.googleapis.com/fcm/send/x', 'https://web.push.apple.com/x', 'https://updates.push.services.mozilla.com/wpush/v2/x']) {
    assert.deepEqual(parseSubscription({ endpoint, keys }), { endpoint, ...keys });
  }
  for (const endpoint of [
    'http://fcm.googleapis.com/x', 'https://localhost/x', 'https://169.254.169.254/x', 'https://fcm.googleapis.com.evil.test/x',
    'https://evil.test/fcm.googleapis.com', 'https://fcm.googleapis.com:8443/x', 'https://a@fcm.googleapis.com/x', 'nonsense', undefined,
  ]) assert.equal(parseSubscription({ endpoint, keys }), null, String(endpoint));
  assert.equal(parseSubscription({ endpoint: 'https://web.push.apple.com/x', keys: { p256dh: 'no!', auth: keys.auth } }), null);
  assert.equal(parseSubscription(null), null);
});

test('without valid keys alerts are off and nothing is sent', async (t) => {
  t.mock.method(console, 'error', () => {});
  const from = t.mock.method(supabaseAdmin, 'from', () => { throw new Error('must not be called'); });
  const { publicKey, pushNotification } = load({});
  assert.equal(publicKey(), null);
  await pushNotification({ user_id: 'u1', title: 'x' });
  assert.equal(from.mock.callCount(), 0);
  assert.equal(load({ ...KEYS, VAPID_PRIVATE_KEY: 'broken' }).publicKey(), null);
});

test('every device gets the alert, and one that is gone is forgotten', async (t) => {
  const { publicKey, pushNotification } = load(KEYS);
  assert.equal(publicKey(), pair.publicKey);
  const removed = [];
  t.mock.method(supabaseAdmin, 'from', () => ({
    select: () => ({ in: async (_, userIds) => ({ data: userIds.includes('u1') ? [{ id: 1, endpoint: 'one' }, { id: 2, endpoint: 'two' }] : [], error: null }) }),
    delete: () => ({ eq: async (_, id) => { removed.push(id); return {}; } }),
  }));
  const sent = [];
  t.mock.method(webpush, 'sendNotification', async ({ endpoint }, payload) => {
    if (endpoint === 'two') throw Object.assign(new Error('gone'), { statusCode: 410 });
    sent.push(JSON.parse(payload));
  });
  await pushNotification({ user_id: 'u1', company_id: 'c1', title: 'New task assigned', message: 'm'.repeat(500), link: '/tasks' });
  assert.deepEqual(sent, [{ title: 'New task assigned', body: 'm'.repeat(180), link: '/tasks', companyId: 'c1' }]);
  assert.deepEqual(removed, [2]);
});
