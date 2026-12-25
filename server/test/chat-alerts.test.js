const test = require('node:test');
const assert = require('node:assert/strict');
const webpush = require('web-push');

process.env.SUPABASE_URL ||= 'http://localhost';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test-key';
process.env.SUPABASE_ANON_KEY ||= 'test-key';
const pair = webpush.generateVAPIDKeys();
Object.assign(process.env, { VAPID_PUBLIC_KEY: pair.publicKey, VAPID_PRIVATE_KEY: pair.privateKey, VAPID_SUBJECT: 'mailto:ops@example.com' });
const { supabaseAdmin } = require('../config/supabase');
const { alertChat } = require('../utils/chat-alerts');

// Member checks accept real ids only.
const [ANA_ID, BEN, CARL] = [1, 2, 3].map((n) => `${n}0000000-0000-4000-8000-000000000000`);
const SENT_AT = '2026-01-01T09:00:00.000Z';
const CHANNEL = { id: 'c1', type: 'COMPANY', name: 'general', company_id: 'co' };
const DIRECT = { id: 'd1', type: 'DIRECT', company_id: 'co', initiator_user_id: ANA_ID, recipient_user_id: BEN };
const ANA = { id: ANA_ID, name: 'Ana', avatar_url: 'https://x.test/ana.png' };

/** Runs one alert against a small database. Returns { user: payload } and the options of the sends. */
const run = async (t, chat, { members = [ANA_ID, BEN, CARL], reads = [], muted = {}, message = { content: 'Hello' } } = {}) => {
  const db = {
    company_members: members.map((user_id) => ({ user_id, company_id: 'co', status: 'ACTIVE' })),
    messages: message ? [{ id: 'm1', content: null, file_name: null, deleted_at: null, ...message }] : [],
    chat_reads: reads.map(([user_id, last_read_at]) => ({ chat_id: chat.id, user_id, last_read_at, muted_until: muted[user_id] || null })),
    push_subscriptions: [ANA_ID, BEN, CARL].map((user_id) => ({ id: user_id, user_id, endpoint: user_id })),
  };
  t.mock.method(supabaseAdmin, 'from', (table) => {
    let rows = db[table];
    let one = false;
    const b = {
      select: () => b,
      eq: (k, v) => { rows = rows.filter((r) => !(k in r) || r[k] === v); return b; },
      in: (k, v) => { rows = rows.filter((r) => v.includes(r[k])); return b; },
      maybeSingle: () => { one = true; return b; },
      then: (ok, fail) => Promise.resolve({ data: one ? rows[0] || null : rows, count: rows.length, error: null }).then(ok, fail),
    };
    return b;
  });
  const sent = {};
  const options = [];
  t.mock.method(webpush, 'sendNotification', async ({ endpoint }, payload, opts) => { sent[endpoint] = JSON.parse(payload); options.push(opts); });
  await alertChat(chat, { id: 'm1', sender_id: ANA_ID, created_at: SENT_AT }, ANA, 0);
  return { sent, options };
};

test('a direct message alerts the other person, at once, and opens that chat', async (t) => {
  const { sent, options } = await run(t, DIRECT);
  assert.deepEqual(sent, { [BEN]: { title: 'Ana', body: 'Hello', link: '/chat?chat=d1', companyId: 'co', tag: 'chat-d1', icon: ANA.avatar_url } });
  assert.equal(options[0].urgency, 'high');
});

test('a channel message alerts every other active member and says who wrote', async (t) => {
  const { sent } = await run(t, CHANNEL);
  assert.deepEqual(Object.keys(sent), [BEN, CARL]);
  assert.deepEqual([sent[BEN].title, sent[BEN].body], ['#general', 'Ana: Hello']);
});

test('someone who already read it is not alerted; someone who read earlier messages is', async (t) => {
  const { sent } = await run(t, CHANNEL, { reads: [[BEN, SENT_AT], [CARL, '2026-01-01T08:59:59.000Z']] });
  assert.deepEqual(Object.keys(sent), [CARL]);
});

test('people who left the company hear nothing', async (t) => {
  assert.deepEqual(Object.keys((await run(t, CHANNEL, { members: [ANA_ID, CARL] })).sent), [CARL]);
  assert.deepEqual((await run(t, DIRECT, { members: [ANA_ID, CARL] })).sent, {});
});

test('a message deleted right away sends nothing, an edited one sends the new words, a file its name', async (t) => {
  assert.deepEqual((await run(t, DIRECT, { message: null })).sent, {});
  assert.deepEqual((await run(t, DIRECT, { message: { deleted_at: SENT_AT } })).sent, {});
  assert.equal((await run(t, DIRECT, { message: { content: 'Fixed' } })).sent[BEN].body, 'Fixed');
  assert.equal((await run(t, DIRECT, { message: { file_name: 'plan.pdf' } })).sent[BEN].body, 'plan.pdf');
});

test('a failing database never reaches the sender', async (t) => {
  t.mock.method(console, 'error', () => {});
  t.mock.method(supabaseAdmin, 'from', () => { throw new Error('down'); });
  await alertChat(DIRECT, { id: 'm1', sender_id: ANA_ID, created_at: SENT_AT }, ANA, 0);
});

test('someone who is mentioned gets an alert that says so, in place of the ordinary one', async (t) => {
  const { sent, options } = await run(t, CHANNEL, { message: { content: 'Hi @Ben', mentions: [{ id: BEN, name: 'Ben' }] } });
  assert.equal(options.length, 2);
  assert.deepEqual([sent[BEN].title, sent[BEN].body, sent[BEN].tag], ['Ana mentioned you in #general', 'Hi @Ben', 'mention-c1']);
  assert.deepEqual([sent[CARL].title, sent[CARL].tag], ['#general', 'chat-c1']);
});

test('a muted chat is quiet until its time is over, except for a mention', async (t) => {
  const EARLIER = '2026-01-01T08:00:00.000Z';
  const reads = [[BEN, EARLIER], [CARL, EARLIER]];
  const soon = new Date(Date.now() + 60000).toISOString();
  assert.deepEqual(Object.keys((await run(t, CHANNEL, { reads, muted: { [BEN]: soon } })).sent), [CARL]);
  assert.deepEqual(Object.keys((await run(t, CHANNEL, { reads, muted: { [BEN]: new Date(Date.now() - 1000).toISOString() } })).sent), [BEN, CARL]);
  assert.deepEqual((await run(t, DIRECT, { reads, muted: { [BEN]: '9999-01-01T00:00:00Z' } })).sent, {});
  const message = { content: 'Hi @Ben', mentions: [{ id: BEN, name: 'Ben' }] };
  assert.equal((await run(t, CHANNEL, { reads, message, muted: { [BEN]: soon, [CARL]: soon } })).sent[BEN].title, 'Ana mentioned you in #general');
});
