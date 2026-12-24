const test = require('node:test');
const assert = require('node:assert/strict');

// In-memory stand-in for the parts of the Supabase client the chat uses.
const db = {};
const query = (table) => {
  const filters = [];
  let action = 'select';
  let payload;
  let one = false;
  const result = () => {
    if (action === 'insert') { const row = { id: `m${db[table].length + 1}`, created_at: new Date().toISOString(), ...payload }; db[table].push(row); return { data: row, error: null }; }
    const rows = db[table].filter((r) => filters.every((f) => f(r)));
    return { data: one ? rows[0] || null : rows, count: rows.length, error: null };
  };
  const b = {
    select: () => b, order: () => b, limit: () => b,
    eq: (k, v) => { filters.push((r) => r[k] === v); return b; },
    in: (k, v) => { filters.push((r) => v.includes(r[k])); return b; },
    insert: (p) => { action = 'insert'; payload = p; return b; },
    single: () => { one = true; return b; },
    maybeSingle: () => { one = true; return b; },
    then: (ok, fail) => Promise.resolve(result()).then(ok, fail),
  };
  return b;
};
const supabasePath = require.resolve('../config/supabase');
require.cache[supabasePath] = { id: supabasePath, filename: supabasePath, loaded: true, exports: { supabaseAdmin: { from: query } } };

const { initSocket, evictFromCompany } = require('../src/socket');
const chat = require('../controllers/chat.controller');

const id = (n) => `${String(n).repeat(8)}-0000-4000-8000-000000000000`;
const [COMPANY, ANA, BEN, CARL, CHANNEL, DIRECT] = [1, 2, 3, 4, 5, 6].map(id);
const settle = () => new Promise((resolve) => { setTimeout(resolve, 10); });

let io;
let sockets;
test.beforeEach(() => {
  db.companies = [{ id: COMPANY, status: 'ACTIVE' }];
  db.company_members = [ANA, BEN, CARL].map((user_id) => ({ company_id: COMPANY, user_id, status: 'ACTIVE' }));
  db.chats = [{ id: CHANNEL, company_id: COMPANY, type: 'COMPANY' }, { id: DIRECT, company_id: COMPANY, type: 'DIRECT', initiator_user_id: ANA, recipient_user_id: BEN }];
  db.messages = [];
  db.profiles = [];
  db.chat_reads = [];
  db.message_hides = [];
  sockets = [];
  let connect;
  const send = (rooms, except) => ({
    emit: (event, body) => sockets.filter((s) => s !== except && [].concat(rooms).some((r) => s.rooms.has(r))).forEach((s) => s.got.push([event, body])),
  });
  io = {
    use: () => {}, on: (_, fn) => { connect = fn; },
    to: (rooms) => send(rooms),
    in: (room) => ({ socketsLeave: (rooms) => sockets.filter((s) => s.rooms.has(room)).forEach((s) => rooms.forEach((r) => s.rooms.delete(r))) }),
    open: async (userId) => {
      const on = {};
      const s = {
        id: `s${sockets.length}-${userId}`, data: { userId, username: userId === ANA ? 'Ana' : 'Other', exp: Date.now() / 1000 + 60 }, got: [], rooms: new Set(),
        join: (r) => s.rooms.add(r), leave: (r) => s.rooms.delete(r), on: (e, fn) => { on[e] = fn; }, disconnect: () => {},
        to: (rooms) => send(rooms, s), say: async (e, p) => { on[e](p); await settle(); },
      };
      s.rooms.add(s.id);
      sockets.push(s);
      connect(s);
      await s.say('user_online', { companyId: COMPANY });
      return s;
    },
  };
  initSocket(io);
});
test.afterEach(async () => { for (const s of sockets) await s.say('disconnect'); });

const heard = (s) => s.got.filter(([e]) => e.includes('typing')).map(([e, b]) => [e, b.chatId, b.username]);

test('typing in a direct chat is heard by the other person, wherever they are in the app, and by nobody else', async () => {
  const [ana, ben, carl] = [await io.open(ANA), await io.open(BEN), await io.open(CARL)];
  await ana.say('join_chat', DIRECT);
  await ana.say('typing', { chatId: DIRECT, username: 'Forged' });
  await ana.say('stop_typing', { chatId: DIRECT });
  assert.deepEqual(heard(ben), [['user_typing', DIRECT, 'Ana'], ['user_stop_typing', DIRECT, 'Ana']]);
  assert.deepEqual([heard(ana), heard(carl)], [[], []]);
});

test('typing in a channel is heard by the company', async () => {
  const [ana, ben, carl] = [await io.open(ANA), await io.open(BEN), await io.open(CARL)];
  await ana.say('join_chat', CHANNEL);
  await ana.say('typing', { chatId: CHANNEL });
  assert.deepEqual([heard(ben).length, heard(carl).length, heard(ana).length], [1, 1, 0]);
});

test('nobody can say they type in a chat they cannot enter', async () => {
  const [ben, carl] = [await io.open(BEN), await io.open(CARL)];
  await carl.say('join_chat', DIRECT);
  await carl.say('typing', { chatId: DIRECT });
  assert.deepEqual(heard(ben), []);
});

test('someone removed from the company neither hears typing nor sends it', async () => {
  const [ana, ben] = [await io.open(ANA), await io.open(BEN)];
  await ana.say('join_chat', DIRECT);
  await ben.say('join_chat', DIRECT);
  await evictFromCompany(io, BEN, COMPANY);
  await ana.say('typing', { chatId: DIRECT });
  await ben.say('typing', { chatId: DIRECT });
  assert.deepEqual([heard(ana), heard(ben)], [[], []]);
});

const call = async (handler, userId, chatId, content) => {
  const res = { code: 200, body: null, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
  await handler({ io, company: { id: COMPANY }, user: { id: userId, name: 'Ana', username: 'ana', avatar_url: 'a.png', system_role: 'USER' }, params: { chatId }, body: { content } }, res);
  return res;
};

test('a direct message reaches both people with who sent it, and nothing else about the sender', async () => {
  const [ben, carl] = [await io.open(BEN), await io.open(CARL)];
  for (const s of [ben, carl]) s.rooms.add(`user_${s.data.userId}`);
  const res = await call(chat.sendMessage, ANA, DIRECT, 'Hello');
  assert.equal(res.code, 201);
  assert.deepEqual(res.body.message.sender, { id: ANA, name: 'Ana', username: 'ana', avatar_url: 'a.png' });
  const messages = (s) => s.got.filter(([e]) => e === 'new_message').map(([, m]) => m.content);
  assert.deepEqual([messages(ben), messages(carl)], [['Hello'], []]);
  db.company_members[1].status = 'INACTIVE';
  await call(chat.sendMessage, ANA, DIRECT, 'Secret');
  assert.deepEqual(messages(ben), ['Hello']);
});

test('messages of a chat you are not in are neither sent nor returned', async () => {
  db.messages = [{ id: 'm1', chat_id: DIRECT, sender_id: ANA, content: 'Private', created_at: '2026-01-01T00:00:00Z' }];
  const read = await call(chat.getChatMessages, CARL, DIRECT);
  assert.equal(read.code, 404);
  assert.equal(read.body.messages, undefined);
  assert.equal((await call(chat.sendMessage, CARL, DIRECT, 'Hi')).code, 404);
  assert.equal(db.messages.length, 1);
  assert.equal((await call(chat.getChatMessages, BEN, DIRECT)).body.messages.length, 1);
});
