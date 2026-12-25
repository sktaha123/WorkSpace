const test = require('node:test');
const assert = require('node:assert/strict');

// In-memory stand-in for the parts of the Supabase client these handlers use.
const db = {};
const removedFiles = [];
let usedBytes = 0;
const query = (table) => {
  const filters = [];
  let action = 'select';
  let payload;
  let one = false;
  let max = Infinity;
  const run = () => {
    const rows = db[table].filter((r) => filters.every((f) => f(r))).slice(0, max);
    if (action === 'insert' && payload.id && db[table].some((r) => r.id === payload.id)) return { data: null, error: { code: '23505', message: 'duplicate key' } };
    if (action === 'insert') { const row = { id: id(80 + db[table].length), created_at: new Date().toISOString(), ...payload }; db[table].push(row); return { data: row, error: null }; }
    if (action === 'upsert') {
      const known = db[table].find((r) => r.user_id === payload.user_id && r.chat_id === payload.chat_id && r.message_id === payload.message_id);
      if (known) Object.assign(known, payload); else db[table].push(payload);
      return { error: null };
    }
    if (action === 'update') rows.forEach((r) => Object.assign(r, payload));
    if (action === 'delete') db[table] = db[table].filter((r) => !rows.includes(r));
    return { data: one ? rows[0] || null : [...rows], count: rows.length, error: null };
  };
  const b = {
    select: () => b,
    range: () => b,
    limit: (n) => { max = n; return b; },
    gte: (k, v) => { filters.push((r) => new Date(r[k]) >= new Date(v)); return b; },
    lte: (k, v) => { filters.push((r) => new Date(r[k]) <= new Date(v)); return b; },
    order: (key) => { db[table].sort((x, y) => new Date(y[key]) - new Date(x[key])); return b; },
    eq: (k, v) => { filters.push((r) => r[k] === v); return b; },
    in: (k, v) => { filters.push((r) => v.includes(r[k])); return b; },
    is: (k, v) => { filters.push((r) => (r[k] ?? null) === v); return b; },
    not: (k) => { filters.push((r) => r[k] != null); return b; },
    insert: (p) => { action = 'insert'; payload = p; return b; },
    upsert: (p) => { action = 'upsert'; payload = p; return b; },
    update: (p) => { action = 'update'; payload = p; return b; },
    delete: () => { action = 'delete'; return b; },
    single: () => { one = true; return b; },
    maybeSingle: () => { one = true; return b; },
    then: (ok, fail) => Promise.resolve().then(run).then(ok, fail),
  };
  return b;
};
const uploaded = {};
const storage = { from: () => ({ upload: async (path, buffer, { contentType }) => { uploaded[path] = contentType; return { error: null }; }, remove: async (paths) => { removedFiles.push(...paths); return { error: null }; }, createSignedUrls: async (p) => ({ data: p.map((path) => ({ path, signedUrl: `signed:${path}` })) }) }) };
const supabasePath = require.resolve('../config/supabase');
require.cache[supabasePath] = { id: supabasePath, filename: supabasePath, loaded: true, exports: { supabaseAdmin: { from: query, storage, rpc: () => ({ single: async () => ({ data: { used: usedBytes, total: usedBytes }, error: null }) }) } } };

const chats = require('../controllers/chat.controller');
const messages = require('../controllers/message.controller');
const { canEdit, canDeleteForAll, mutedChats } = require('../utils/chats');

const id = (n) => `${String(n).padStart(8, '0')}-0000-4000-8000-000000000000`;
const [COMPANY, CHANNEL, DIRECT, FIRST, OTHER] = [1, 2, 3, 4, 5].map(id);
const PEOPLE = Array.from({ length: 10 }, (_, i) => id(11 + i));
const [ANA, BEN, CARL] = PEOPLE;
const at = (minute) => new Date(Date.UTC(2026, 0, 1, 9, minute)).toISOString();
const read = (user, chat, minute) => db.chat_reads.push({ user_id: user, chat_id: chat, last_read_at: at(minute) });

let sent;
test.beforeEach(() => {
  sent = [];
  removedFiles.length = 0;
  db.company_members = PEOPLE.map((user_id, i) => ({ company_id: COMPANY, user_id, status: 'ACTIVE', id: i }));
  db.profiles = PEOPLE.map((user_id, i) => ({ id: user_id, name: `Person ${i + 1}` }));
  db.chats = [
    { id: CHANNEL, company_id: COMPANY, type: 'COMPANY' },
    { id: DIRECT, company_id: COMPANY, type: 'DIRECT', initiator_user_id: ANA, recipient_user_id: BEN },
  ];
  db.messages = [
    { id: FIRST, chat_id: CHANNEL, sender_id: ANA, content: 'To all', created_at: at(10), reactions: [], file_url: 'chat/a.png' },
    { id: OTHER, chat_id: DIRECT, sender_id: ANA, content: 'To Ben', created_at: at(10), reactions: [] },
  ];
  db.chat_reads = [{ user_id: ANA, chat_id: CHANNEL, last_read_at: at(30) }, { user_id: ANA, chat_id: DIRECT, last_read_at: at(30) }];
  db.message_hides = [];
});
const io = { to: (rooms) => ({ emit: (event, body) => sent.push([event, [].concat(rooms), body]) }) };
const call = async (handler, userId, params, body = {}, files, query) => {
  const res = { code: 200, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
  await handler({ io, company: { id: COMPANY }, membership: { role: userId === ANA ? 'MANAGER' : 'EMPLOYEE' }, user: { id: userId, name: 'Someone' }, params, body, files, query }, res);
  return res;
};
const find = (messageId) => db.messages.find((m) => m.id === messageId);

test('the rules: edit until anyone has seen it, delete for everyone until half have', () => {
  assert.deepEqual([canEdit(0), canEdit(1)], [true, false]);
  assert.deepEqual([[0, 10], [4, 10], [5, 10], [0, 2], [1, 2], [1, 3], [2, 3], [0, 1]].map(([s, m]) => canDeleteForAll(s, m)), [true, true, false, true, false, true, false, true]);
});

test('an unseen message can be edited, and everyone in the chat hears it', async () => {
  read(BEN, DIRECT, 9); // before it was sent
  const res = await call(messages.editMessage, ANA, { messageId: OTHER }, { content: 'To Ben, fixed' });
  assert.equal(res.code, 200);
  assert.equal(find(OTHER).content, 'To Ben, fixed');
  assert.ok(find(OTHER).edited_at);
  assert.equal(sent[0][0], 'message_changed');
  assert.deepEqual(sent[0][1], [`chat_${DIRECT}`, `user_${ANA}`, `user_${BEN}`]);
});

test('a seen message cannot be edited or, in a direct chat, deleted for everyone', async () => {
  read(BEN, DIRECT, 10); // the same moment counts
  assert.equal((await call(messages.editMessage, ANA, { messageId: OTHER }, { content: 'I never said that' })).code, 409);
  assert.equal((await call(messages.deleteMessage, ANA, { messageId: OTHER })).code, 409);
  assert.equal(find(OTHER).content, 'To Ben');
  assert.equal(sent.length, 0);
});

test('nobody changes the message of someone else, or one in a chat they are not in', async () => {
  assert.equal((await call(messages.editMessage, BEN, { messageId: OTHER }, { content: 'x' })).code, 403);
  assert.equal((await call(messages.deleteMessage, BEN, { messageId: FIRST })).code, 403);
  for (const handler of [messages.editMessage, messages.deleteMessage, messages.hideMessage]) {
    assert.equal((await call(handler, CARL, { messageId: OTHER }, { content: 'x' })).code, 404);
  }
  assert.equal((await call(messages.editMessage, ANA, { messageId: 'nope' }, { content: 'x' })).code, 404);
  assert.equal((await call(messages.editMessage, ANA, { messageId: OTHER }, { content: '  ' })).code, 400);
  assert.equal(db.messages.length, 2);
});

test('unseen: deleting for everyone leaves nothing behind, the file included', async () => {
  assert.equal((await call(messages.deleteMessage, ANA, { messageId: FIRST })).code, 200);
  assert.equal(find(FIRST), undefined);
  assert.deepEqual(removedFiles, ['chat/a.png']);
  assert.deepEqual([sent[0][0], sent[0][2]], ['message_removed', { id: FIRST, chat_id: CHANNEL }]);
});

test('seen by 4 of 10: a line stays, without the words. By 5: it stays whole', async () => {
  PEOPLE.slice(1, 5).forEach((p) => read(p, CHANNEL, 20));
  read(id(99), CHANNEL, 20); // left the company, does not count
  const res = await call(messages.deleteMessage, ANA, { messageId: FIRST });
  assert.equal(res.code, 200);
  assert.deepEqual([find(FIRST).content, find(FIRST).file_url, Boolean(find(FIRST).deleted_at)], [null, null, true]);
  assert.equal(sent[0][0], 'message_changed');
  assert.equal((await call(messages.deleteMessage, ANA, { messageId: FIRST })).code, 403);

  Object.assign(find(FIRST), { content: 'To all', deleted_at: null });
  read(PEOPLE[5], CHANNEL, 20);
  assert.equal((await call(messages.deleteMessage, ANA, { messageId: FIRST })).code, 409);
  assert.equal(find(FIRST).content, 'To all');
});

test('deleting for yourself hides it from you alone', async () => {
  assert.equal((await call(messages.hideMessage, BEN, { messageId: OTHER })).code, 200);
  assert.deepEqual(sent[0], ['message_removed', [`user_${BEN}`], { id: OTHER, chat_id: DIRECT }]);
  const shown = async (user) => (await call(chats.getChatMessages, user, { chatId: DIRECT })).body.messages.length;
  assert.deepEqual([await shown(BEN), await shown(ANA)], [0, 1]);
});

test('a reply carries what it answers, and stops showing it once that was deleted or hidden', async () => {
  const res = await call(chats.sendMessage, BEN, { chatId: DIRECT }, { content: 'Yes', reply_to: OTHER });
  assert.equal(res.code, 201);
  assert.deepEqual(res.body.message.reply, { id: OTHER, sender_id: ANA, name: 'Person 1', text: 'To Ben' });
  const reply = async (user) => (await call(chats.getChatMessages, user, { chatId: DIRECT })).body.messages.find((m) => m.content === 'Yes').reply;
  assert.equal((await reply(ANA)).text, 'To Ben');
  await call(messages.hideMessage, BEN, { messageId: OTHER });
  assert.deepEqual([(await reply(BEN)).gone, (await reply(ANA)).gone], [true, undefined]);
  find(OTHER).deleted_at = at(40);
  assert.equal((await reply(ANA)).gone, true);
  assert.equal((await call(chats.sendMessage, BEN, { chatId: DIRECT }, { content: 'Again', reply_to: OTHER })).code, 409);
});

test('a reply cannot quote a message of another chat', async () => {
  assert.equal((await call(chats.sendMessage, CARL, { chatId: CHANNEL }, { content: 'Look', reply_to: OTHER })).code, 409);
});

test('reading a chat tells the people in it, and never dates before its newest message', async () => {
  const future = new Date(Date.now() + 5000).toISOString();
  find(OTHER).created_at = future;
  await call(chats.markChatRead, BEN, { chatId: DIRECT });
  assert.deepEqual(sent[0], ['chat_read', [`chat_${DIRECT}`], { chatId: DIRECT, userId: BEN, at: future }]);
  const { seen } = (await call(chats.getChatMessages, ANA, { chatId: DIRECT })).body;
  assert.deepEqual([seen.members, seen.reads.some((r) => r.user_id === BEN)], [2, true]);
});

const upload = (name, type, size = 1000) => ({ originalname: Buffer.from(name, 'utf8').toString('latin1'), mimetype: type, size, buffer: Buffer.alloc(size) });

test('a photo is sent without text, with its preview, and both are deleted with it', async () => {
  const files = { file: [upload('IMG_1.jpg', 'image/jpeg')], preview: [upload('preview.jpg', 'image/jpeg', 100)] };
  const res = await call(chats.sendMessage, ANA, { chatId: DIRECT }, { content: '', width: '1600', height: '1200' }, files);
  assert.equal(res.code, 201);
  const { message } = res.body;
  assert.equal(message.file_name, 'Photo');
  assert.match(message.file_url, /^signed:chat\/.*IMG_1\.jpg$/);
  assert.match(message.file_meta.preview, /^signed:chat\/.*preview\.jpg$/);
  assert.deepEqual([message.file_meta.width, message.file_meta.height, message.file_meta.size], [1600, 1200, 1000]);
  const row = find(message.id);
  const paths = [row.file_url, row.file_meta.preview];
  assert.ok(paths.every((path) => path.startsWith(`chat/${COMPANY}/${DIRECT}/`) && uploaded[path]));
  const shown = (await call(chats.getChatMessages, BEN, { chatId: DIRECT })).body.messages.find((m) => m.id === message.id);
  assert.equal(shown.file_meta.preview, message.file_meta.preview);
  await call(messages.deleteMessage, ANA, { messageId: message.id });
  assert.deepEqual(removedFiles, paths);
});

test('a file keeps its name in any language, and has no preview', async () => {
  const files = { file: [upload('रिपोर्ट.pdf', 'application/pdf')], preview: [upload('p.jpg', 'image/jpeg', 100)] };
  const { message } = (await call(chats.sendMessage, ANA, { chatId: DIRECT }, { content: 'Here', width: 'x' }, files)).body;
  assert.equal(message.file_name, 'रिपोर्ट.pdf');
  assert.deepEqual(message.file_meta, { type: 'application/pdf', size: 1000 });
});

test('without file space a file is refused with a reason, and text still goes', async () => {
  usedBytes = 100 * 1024 * 1024;
  const before = db.messages.length;
  const res = await call(chats.sendMessage, ANA, { chatId: DIRECT }, { content: 'x' }, { file: [upload('a.pdf', 'application/pdf')] });
  assert.deepEqual([res.code, res.body.code, db.messages.length], [413, 'COMPANY_FULL', before]);
  assert.equal((await call(chats.sendMessage, ANA, { chatId: DIRECT }, { content: 'x' })).code, 201);
  usedBytes = 0;
});

test('a message sent again because no answer came stays one message, with its reply and file', async () => {
  const again = { id: id(77), content: 'Once', reply_to: OTHER };
  const files = () => ({ file: [upload('a.pdf', 'application/pdf')] });
  const first = await call(chats.sendMessage, ANA, { chatId: DIRECT }, again, files());
  assert.deepEqual([first.code, first.body.message.id], [201, id(77)]);
  const count = Object.keys(uploaded).length;
  const second = await call(chats.sendMessage, ANA, { chatId: DIRECT }, again, files());
  assert.equal(second.code, 200);
  assert.deepEqual([second.body.message.id, second.body.message.reply.text, second.body.message.file_name], [id(77), 'To Ben', 'a.pdf']);
  assert.equal(db.messages.filter((m) => m.id === id(77)).length, 1);
  assert.equal(Object.keys(uploaded).length, count, 'the file is not stored twice');
  assert.equal(sent.filter(([event]) => event === 'new_message').length, 1);
});

test('the same message arriving twice at the same moment is stored once', async () => {
  const body = { id: id(78), content: 'Twice' };
  const results = await Promise.all([1, 2].map(() => call(chats.sendMessage, ANA, { chatId: DIRECT }, body)));
  assert.deepEqual(results.map((r) => r.code).sort(), [200, 201]);
  assert.equal(db.messages.filter((m) => m.id === id(78)).length, 1);
});

test('the id of another message cannot be used to read or replace it', async () => {
  for (const [user, chat] of [[BEN, DIRECT], [ANA, CHANNEL]]) {
    const res = await call(chats.sendMessage, user, { chatId: chat }, { id: OTHER, content: 'Mine now' });
    assert.deepEqual([res.code, res.body.message.includes('To Ben')], [409, false]);
  }
  assert.equal(find(OTHER).content, 'To Ben');
});

test('older messages come a page at a time, none missing, also with equal times', async () => {
  db.messages = Array.from({ length: 250 }, (_, i) => ({ id: id(1000 + i), chat_id: DIRECT, sender_id: ANA, content: `m${i}`, reactions: [], created_at: at(Math.floor(i / 3)) }));
  const page = async (before) => (await call(chats.getChatMessages, BEN, { chatId: DIRECT }, {}, undefined, before && { before })).body;
  const first = await page();
  assert.deepEqual([first.messages.length, first.messages.at(-1).content, Boolean(first.before)], [100, 'm249', true]);
  const all = new Set(first.messages.map((m) => m.id));
  let { before } = first;
  for (let i = 0; before && i < 5; i += 1) {
    const next = await page(before);
    next.messages.forEach((m) => all.add(m.id));
    before = next.before;
  }
  assert.deepEqual([all.size, before], [250, null]);
  for (const wrong of ['yesterday', '2026-01-01T00:00:00Z,id.eq.1', ['2026-01-01T00:00:00Z', 'x']]) {
    assert.equal((await call(chats.getChatMessages, BEN, { chatId: DIRECT }, {}, undefined, { before: wrong })).code, 400);
  }
  assert.equal((await call(chats.getChatMessages, CARL, { chatId: DIRECT }, {}, undefined, { before: at(5) })).code, 404);
});

const idOf = (name) => db.profiles.find((p) => p.name === name).id;
const say = async (chatId, content, ids, sender = ANA) => (await call(chats.sendMessage, sender, { chatId }, { content, mentions: ids })).body.message;

test('a channel message mentions active members whose name is written in it, and nobody else', async () => {
  db.company_members.find((m) => m.user_id === CARL).status = 'REMOVED';
  const all = PEOPLE.join(',');
  const message = await say(CHANNEL, 'Hi @Person 2, @Person 3 and @Person 1. Mail x@Person 4', all);
  assert.deepEqual(message.mentions, [{ id: BEN, name: 'Person 2' }]); // 3 left, 1 wrote it, 4 is inside a word
  assert.deepEqual((await say(CHANNEL, '@Person 10 only', all)).mentions, [{ id: idOf('Person 10'), name: 'Person 10' }]);
  assert.equal((await say(CHANNEL, 'Hi Person 2', all)).mentions, undefined);
  assert.equal((await say(CHANNEL, 'Hi @Person 2', undefined)).mentions, undefined);
  assert.equal((await say(CHANNEL, 'Hi @Person 2', 'x,1) or (1=1')).mentions, undefined);
  assert.equal((await say(DIRECT, 'Hi @Person 2', all)).mentions, undefined);
});

test('names with signs and other alphabets are found, and an edit changes who is mentioned', async () => {
  db.profiles.find((p) => p.id === BEN).name = 'Ana (Ops) *';
  db.profiles.find((p) => p.id === CARL).name = 'Zoë Şahin';
  const message = await say(CHANNEL, 'see @Ana (Ops) *, @Zoë Şahin!', `${BEN},${CARL}`);
  assert.deepEqual(message.mentions.map((m) => m.id), [BEN, CARL]);
  await call(messages.editMessage, ANA, { messageId: message.id }, { content: 'see @Zoë Şahin', mentions: `${BEN},${CARL}` });
  const [, , changed] = sent.findLast(([event]) => event === 'message_changed');
  assert.deepEqual(changed.mentions, [{ id: CARL, name: 'Zoë Şahin' }]);
});

test('a message far back comes with everything after it in one go', async () => {
  db.messages = Array.from({ length: 250 }, (_, i) => ({ id: id(1000 + i), chat_id: DIRECT, sender_id: ANA, content: `m${i}`, created_at: at(i), reactions: [] }));
  const page = async (query) => (await call(chats.getChatMessages, BEN, { chatId: DIRECT }, {}, undefined, query));
  const { before } = (await page()).body;
  const { body } = await page({ before, from: at(20) });
  assert.deepEqual([body.messages[0].content, body.messages.at(-1).content, body.before], ['m20', 'm150', at(20)]);
  assert.equal((await page({ before, from: 'soon' })).code, 400);
});

const pins = async (user, chatId) => (await call(messages.getPins, user, { chatId })).body.pins?.map((m) => m.content);

test('in a channel managers pin, in a direct chat both do, and nobody else sees or pins there', async () => {
  assert.equal((await call(messages.pinMessage, BEN, { messageId: FIRST })).code, 403);
  assert.equal((await call(messages.pinMessage, ANA, { messageId: FIRST })).code, 200);
  assert.deepEqual(sent.at(-1), ['chat_pins', [`chat_${CHANNEL}`], { chatId: CHANNEL }]);
  assert.deepEqual(await pins(BEN, CHANNEL), ['To all']);
  assert.equal((await call(messages.unpinMessage, BEN, { messageId: FIRST })).code, 403);
  assert.equal((await call(messages.pinMessage, BEN, { messageId: OTHER })).code, 200);
  assert.deepEqual(await pins(ANA, DIRECT), ['To Ben']);
  assert.deepEqual([(await call(messages.pinMessage, CARL, { messageId: OTHER })).code, (await call(messages.getPins, CARL, { chatId: DIRECT })).code], [404, 404]);
  await call(messages.unpinMessage, ANA, { messageId: OTHER });
  assert.deepEqual(await pins(BEN, DIRECT), []);
});

test('a pin goes with its message, and a chat holds ten', async () => {
  await call(messages.pinMessage, ANA, { messageId: FIRST });
  await call(messages.hideMessage, BEN, { messageId: FIRST });
  assert.deepEqual([await pins(BEN, CHANNEL), await pins(CARL, CHANNEL)], [[], ['To all']]);
  read(BEN, CHANNEL, 40); // seen by one: a line stays
  await call(messages.deleteMessage, ANA, { messageId: FIRST });
  assert.deepEqual(await pins(CARL, CHANNEL), []);
  assert.equal((await call(messages.pinMessage, ANA, { messageId: FIRST })).code, 409);
  db.messages = Array.from({ length: 11 }, (_, i) => ({ id: id(100 + i), chat_id: CHANNEL, sender_id: BEN, content: `m${i}`, created_at: at(i) }));
  const codes = [];
  for (const m of [...db.messages]) codes.push((await call(messages.pinMessage, ANA, { messageId: m.id })).code);
  assert.deepEqual(codes, [...Array(10).fill(200), 409]);
  assert.equal((await call(messages.pinMessage, ANA, { messageId: id(100) })).code, 200); // it is already
});

test('muting is for one person and one chat, keeps what was read, and can be undone', async () => {
  const mute = async (user, chatId, length) => (await call(chats.muteChat, user, { chatId }, { for: length })).code;
  const muted = async (user) => mutedChats(user, [CHANNEL, DIRECT]);
  assert.equal(await mute(ANA, CHANNEL, 'HOURS'), 200);
  const until = (await muted(ANA))[CHANNEL];
  assert.ok(Math.abs(new Date(until) - Date.now() - 4 * 3600000) < 5000);
  assert.deepEqual(sent.at(-1), ['chat_muted', [`user_${ANA}`], { chatId: CHANNEL, until }]);
  assert.deepEqual([Object.keys(await muted(ANA)), await muted(BEN)], [[CHANNEL], {}]);
  assert.equal(db.chat_reads.find((r) => r.user_id === ANA && r.chat_id === CHANNEL).last_read_at, at(30));
  assert.equal(await mute(ANA, CHANNEL, null), 200);
  assert.deepEqual(await muted(ANA), {});
  assert.deepEqual([await mute(CARL, DIRECT, 'DAY'), await mute(ANA, CHANNEL, 'toString'), await mute(ANA, CHANNEL, 'YEAR')], [404, 400, 400]);
});

test('a voice message keeps its length and its bars, and is refused when longer than two minutes', async () => {
  const send = (body, mimetype = 'audio/webm', size = 40000) => call(chats.sendMessage, ANA, { chatId: CHANNEL }, body, { file: [{ originalname: 'voice.webm', mimetype, size, buffer: Buffer.from('x') }] });
  const { code, body } = await send({ duration: '12', levels: '0193' });
  assert.deepEqual([code, body.message.file_name, body.message.file_meta], [201, 'Voice message', { type: 'audio/webm', size: 40000, duration: 12, levels: '0193' }]);
  assert.equal((await send({ duration: '12', levels: '<b>' })).body.message.file_meta.levels, undefined);
  const count = db.messages.length;
  assert.deepEqual([(await send({ duration: '121' })).code, (await send({})).code, (await send({ duration: '100' }, 'audio/mp4', 3e6)).code], [413, 413, 413]);
  assert.equal(db.messages.length, count);
});

test('a shared task goes out as it is now, only by who can see it', async () => {
  const task = { id: id(70), company_id: COMPANY, title: 'Fit the shelf', status: 'TODO', assigned_to: BEN, created_by: CARL };
  db.tasks = [task];
  const send = (who, body = {}) => call(chats.sendMessage, who, { chatId: CHANNEL }, { shared_task_id: task.id, content: 'Something else', ...body });
  assert.equal((await send(PEOPLE[3])).code, 404);
  assert.equal((await send(BEN, { shared_task_id: 'x' })).code, 404);
  const { code, body } = await send(BEN);
  assert.deepEqual([code, body.message.content, body.message.shared_task.status], [201, 'Fit the shelf', 'TODO']);
  task.status = 'COMPLETED';
  const list = async () => (await call(chats.getChatMessages, ANA, { chatId: CHANNEL })).body.messages.at(-1);
  assert.equal((await list()).shared_task.status, 'COMPLETED');
  assert.equal((await call(messages.editMessage, BEN, { messageId: body.message.id }, { content: 'New' })).code, 409);
  db.tasks = [];
  assert.deepEqual([(await list()).shared_task, (await list()).content], [null, 'Fit the shelf']);
});

test('everyone reads announcements, only managers write them', async () => {
  const NEWS = id(60);
  db.chats.push({ id: NEWS, company_id: COMPANY, type: 'ANNOUNCEMENT', name: 'Announcements' });
  const write = (who) => call(chats.sendMessage, who, { chatId: NEWS }, { content: 'Closed on Monday' });
  assert.deepEqual([(await write(BEN)).code, (await write(ANA)).code], [403, 201]);
  assert.equal((await call(chats.getChatMessages, BEN, { chatId: NEWS })).body.messages.length, 1);
});

test('managers make polls, everyone votes once and can change it', async () => {
  db.poll_votes = [];
  const make = (who, poll, chatId = CHANNEL) => call(chats.sendMessage, who, { chatId }, { content: 'Who can work on Sunday?', poll });
  assert.equal((await make(BEN, ['Yes', 'No'])).code, 403);
  assert.equal((await make(ANA, ['Yes', 'No'], DIRECT)).code, 403);
  for (const bad of [['Yes'], ['Yes', ' yes '], 'Yes,No', [1, 2], Array.from({ length: 11 }, (_, i) => `${i}`)]) assert.equal((await make(ANA, bad)).code, 400);
  const { code, body } = await make(ANA, [' Yes ', 'No', '']);
  assert.deepEqual([code, body.message.poll], [201, { options: ['Yes', 'No'], votes: [] }]);
  const vote = (who, option) => call(messages.vote, who, { messageId: body.message.id }, { option });
  await vote(BEN, 0);
  await vote(CARL, 0);
  assert.deepEqual((await vote(BEN, 1)).body.votes, [{ user_id: BEN, option: 1 }, { user_id: CARL, option: 0 }]);
  assert.deepEqual((await vote(CARL, null)).body.votes, [{ user_id: BEN, option: 1 }]);
  assert.deepEqual([(await vote(BEN, 2)).code, (await vote(BEN, '1')).code, (await vote(id(99), 0)).code], [400, 400, 200]);
  assert.equal((await call(messages.editMessage, ANA, { messageId: body.message.id }, { content: 'New' })).code, 409);
  assert.deepEqual((await call(chats.getChatMessages, BEN, { chatId: CHANNEL })).body.messages.at(-1).poll.votes.length, 2);
  assert.equal((await call(messages.vote, BEN, { messageId: FIRST }, { option: 0 })).code, 409);
});
