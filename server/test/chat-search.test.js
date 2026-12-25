const test = require('node:test');
const assert = require('node:assert/strict');

// Remembers what was asked of the database. The filter itself is checked against a real one (docs/chat-plan.md).
const db = {};
let asked;
const query = (table) => {
  const filters = [];
  let max = Infinity;
  const note = (name) => (...args) => { if (table === 'messages') asked.push([name, ...args]); return b; };
  const b = {
    select: () => b,
    eq: (k, v) => { filters.push((r) => r[k] === v); return b; },
    in: (k, v) => { filters.push((r) => v.includes(r[k])); return b; },
    is: note('is'), or: note('or'), lte: note('lte'),
    order: () => b,
    limit: (n) => { max = n; return b; },
    then: (ok, fail) => Promise.resolve({ data: db[table].filter((r) => filters.every((f) => f(r))).slice(0, max), error: null }).then(ok, fail),
  };
  return b;
};
const storage = { from: () => ({ createSignedUrls: async (paths) => ({ data: paths.map((path) => ({ path, signedUrl: `signed:${path}` })) }) }) };
const supabasePath = require.resolve('../config/supabase');
require.cache[supabasePath] = { id: supabasePath, filename: supabasePath, loaded: true, exports: { supabaseAdmin: { from: query, storage } } };

const { searchMessages } = require('../controllers/chat-search.controller');

const search = async (q, { user = 'ana', before } = {}) => {
  asked = [];
  const res = { status(c) { this.code = c; return this; }, json(b) { this.body = b; } };
  await searchMessages({ company: { id: 'c' }, user: { id: user }, query: { q, before } }, res);
  return res;
};
const filter = () => asked.find(([name]) => name === 'or')?.[1];
const message = (id, chat_id, more) => ({ id, chat_id, sender_id: 'ravi', content: 'x', created_at: '2026-01-01T00:00:00+00:00', ...more });

test.beforeEach(() => {
  Object.assign(db, {
    chats: [{ id: 'all', type: 'COMPANY' }, { id: 'mine', type: 'DIRECT', initiator_user_id: 'ana', recipient_user_id: 'ravi' }, { id: 'theirs', type: 'DIRECT', initiator_user_id: 'ravi', recipient_user_id: 'ben' }].map((c) => ({ ...c, company_id: 'c' })),
    company_members: ['ana', 'ravi', 'ben'].map((user_id) => ({ user_id, company_id: 'c' })),
    profiles: [{ id: 'ana', name: 'Ana' }, { id: 'ravi', name: 'Ravi Patil' }, { id: 'ben', name: null }],
    messages: [message('1', 'all'), message('2', 'mine', { file_url: 'a.jpg', file_name: 'Photo' }), message('3', 'theirs'), message('4', 'all')],
    message_hides: [{ user_id: 'ana', chat_id: 'all', message_id: '4' }],
  });
});

test('only conversations the person is in, without what they deleted for themselves', async () => {
  const { body } = await search('key');
  assert.deepEqual(body.results.map((m) => [m.id, m.sender.name, m.file_url]), [['1', 'Ravi Patil', undefined], ['2', 'Ravi Patil', 'signed:a.jpg']]);
  assert.deepEqual((await search('key', { user: 'ben' })).body.results.map((m) => m.id), ['1', '3', '4']);
  assert.deepEqual(asked.find(([name]) => name === 'is'), ['is', 'deleted_at', null]);
});

test('every word must fit, a name counts as the sender, and one word is in the text', async () => {
  await search('ravi photo');
  const has = (word) => `content.ilike."%${word}%",file_name.ilike."%${word}%"`;
  assert.equal(filter(), `and(or(${has('ravi')},sender_id.in.(ravi)),or(${has('photo')}),or(${has('ravi')},${has('photo')}))`);
});

test('what is typed cannot change the filter', async () => {
  await search('a"b\\c 50%_ x*),id.eq.1');
  assert.ok(filter().includes('"%a\\"b\\\\\\\\c%"'), filter());
  assert.ok(filter().includes('"%50\\\\%\\\\_%"'), filter());
  assert.ok(filter().includes('"%),id.eq.1%"'), filter());
  assert.ok(!filter().includes('*'));
});

test('too little or a wrong time is refused, and a full page says where the next one starts', async () => {
  for (const q of [undefined, '', ' a ', '**']) assert.equal((await search(q)).code, 400);
  assert.equal((await search('key', { before: 'soon' })).code, 400);
  assert.equal((await search('key')).body.before, null);
  db.messages = Array.from({ length: 40 }, (_, i) => message(String(i), 'all', { created_at: `2026-01-01T00:00:${59 - i}+00:00` }));
  const { body } = await search('key', { user: 'ben', before: '2026-01-02T00:00:00+00:00' });
  assert.deepEqual([body.results.length, body.before], [30, '2026-01-01T00:00:30+00:00']);
  assert.ok(asked.some(([name]) => name === 'lte'));
});
