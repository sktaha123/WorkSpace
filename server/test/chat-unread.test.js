const test = require('node:test');
const assert = require('node:assert/strict');

process.env.SUPABASE_URL ||= 'http://localhost';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test-key';
process.env.SUPABASE_ANON_KEY ||= 'test-key';
const { supabaseAdmin } = require('../config/supabase');
const { tally, unreadCounts, markRead } = require('../utils/chats');

// Answers each table with a fixed result and records the filters used.
const answer = (t, results) => {
  const calls = [];
  t.mock.method(supabaseAdmin, 'from', (table) => {
    const builder = new Proxy({}, {
      get: (_, key) => (key === 'then'
        ? (ok, fail) => Promise.resolve(results[table]).then(ok, fail)
        : (...args) => { calls.push([table, key, ...args]); return builder; }),
    });
    return builder;
  });
  return calls;
};

test('only messages after the last read time count, per chat', () => {
  const messages = [
    { chat_id: 'a', created_at: '2026-12-20T10:00:00Z' },
    { chat_id: 'a', created_at: '2026-12-20T08:00:00Z' },
    { chat_id: 'b', created_at: '2026-12-20T10:00:00+00:00' },
  ];
  assert.deepEqual(tally(messages, { a: '2026-12-20T09:00:00.000Z', b: '2026-12-20T10:00:00.000Z' }, null), { a: 1 });
});

test('a chat never opened counts from the day the person joined', () => {
  const messages = [{ chat_id: 'a', created_at: '2026-12-20' }, { chat_id: 'a', created_at: '2026-12-01' }];
  assert.deepEqual(tally(messages, {}, '2026-12-10'), { a: 1 });
  assert.deepEqual(tally(messages, {}, null), { a: 2 });
});

test('own messages are left out and the search starts at the oldest read time', async (t) => {
  const calls = answer(t, {
    chat_reads: { data: [{ chat_id: 'a', last_read_at: '2026-12-15T00:00:00Z' }], error: null },
    messages: { data: [{ chat_id: 'a', created_at: '2026-12-16' }, { chat_id: 'b', created_at: '2026-12-12' }], error: null },
  });
  assert.deepEqual(await unreadCounts('me', ['a', 'b'], '2026-12-10T00:00:00Z'), { a: 1, b: 1 });
  assert.ok(calls.some((c) => c[0] === 'messages' && c[1] === 'neq' && c[2] === 'sender_id' && c[3] === 'me'));
  assert.ok(calls.some((c) => c[1] === 'gt' && c[3] === '2026-12-10T00:00:00Z'));
});

test('a database without the table answers null instead of failing', async (t) => {
  answer(t, { chat_reads: { data: null, error: { code: 'PGRST205' } }, messages: { data: null, error: null } });
  assert.equal(await unreadCounts('me', ['a'], null), null);
  assert.equal(await markRead('me', 'a'), null);
});
