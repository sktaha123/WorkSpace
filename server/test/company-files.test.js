const test = require('node:test');
const assert = require('node:assert/strict');

// In-memory stand-in for the parts of the Supabase client used here. Files live in `bucket`: path -> bytes.
const MB = 1024 * 1024;
const [COMPANY, OTHER] = ['c1', 'c2'];
let bucket;
let db;
let failUpload = null;
const soon = () => new Promise((resolve) => { setImmediate(resolve); });
const query = (table) => {
  const filters = [];
  let action = 'select';
  let payload;
  let max = Infinity;
  const run = async () => {
    await soon();
    const rows = db[table].filter((r) => filters.every((f) => f(r))).slice(0, max);
    if (action === 'insert') { db[table].push(...payload); return { data: payload, error: null }; }
    if (action === 'update') rows.forEach((r) => Object.assign(r, payload));
    return { data: rows.map((r) => ({ ...r })), error: null };
  };
  const b = {
    select: () => b,
    limit: (n) => { max = n; return b; },
    eq: (k, v) => { filters.push((r) => (k === 'chats.company_id' ? r.company : r[k]) === v); return b; },
    in: (k, v) => { filters.push((r) => v.includes(r[k])); return b; },
    lt: (k, v) => { filters.push((r) => r[k] < v); return b; },
    not: (k, op, v) => { filters.push((r) => (op === 'is' ? r[k] !== null : !String(r[k]).startsWith(v.replace('%', '')))); return b; },
    insert: (p) => { action = 'insert'; payload = p; return b; },
    update: (p) => { action = 'update'; payload = p; return b; },
    then: (ok, fail) => run().then(ok, fail),
  };
  return b;
};
const supabaseAdmin = {
  from: query,
  rpc: (_, { p_company: company }) => ({
    single: async () => {
      await soon();
      const files = Object.entries(bucket);
      const sum = (list) => list.reduce((total, [, size]) => total + size, 0);
      return { data: { used: sum(files.filter(([p]) => p.split('/')[1] === company)), total: sum(files) }, error: null };
    },
  }),
  storage: {
    from: () => ({
      upload: async (path, buffer) => { await soon(); if (failUpload?.(path)) return { error: new Error('storage is down') }; bucket[path] = buffer.length; return { error: null }; },
      remove: async (paths) => { paths.forEach((p) => delete bucket[p]); return { error: null }; },
    }),
  },
};
const supabasePath = require.resolve('../config/supabase');
require.cache[supabasePath] = { id: supabasePath, filename: supabasePath, loaded: true, exports: { supabaseAdmin } };

const { storeFiles, clearChatFiles, taskFiles } = require('../utils/company-files');
const { storageLimit } = require('../config/plans');

const company = { id: COMPANY, name: 'Acme', plan: 'FREE', storage_limit_mb: null };
const file = (name, mb) => ({ path: `chat/${COMPANY}/x/${name}`, buffer: Buffer.alloc(mb * MB), type: 'image/jpeg' });

test.beforeEach(() => {
  failUpload = null;
  bucket = {};
  db = { company_members: [{ company_id: COMPANY, user_id: 'owner', role: 'OWNER', status: 'ACTIVE' }, { company_id: COMPANY, user_id: 'ben', role: 'EMPLOYEE', status: 'ACTIVE' }], notifications: [] };
});

test('the limit is the plan\'s, unless one was agreed with the company', () => {
  assert.equal(storageLimit(company), 100 * MB);
  assert.equal(storageLimit({ ...company, storage_limit_mb: 500 }), 500 * MB);
  assert.equal(storageLimit({ ...company, storage_limit_mb: 0 }), 0);
  assert.equal(storageLimit({ plan: 'UNKNOWN' }), 100 * MB);
});

test('files are stored until the space is full, and only the company\'s own files count', async () => {
  bucket = { [`task/${COMPANY}/t/old`]: 97 * MB, [`chat/${OTHER}/x/theirs`]: 300 * MB };
  await storeFiles(company, [file('a', 2)]);
  await assert.rejects(storeFiles(company, [file('b', 2)]), { status: 413, code: 'COMPANY_FULL' });
  await storeFiles(company, [file('c', 1)]); // exactly full
  assert.deepEqual(Object.keys(bucket).filter((p) => p.startsWith('chat/c1')), ['chat/c1/x/a', 'chat/c1/x/c']);
  await storeFiles({ ...company, storage_limit_mb: 200 }, [file('d', 2)]);
});

test('files sent at the same moment cannot take the last space together', async () => {
  bucket = { [`task/${COMPANY}/t/old`]: 97 * MB };
  const results = await Promise.allSettled([1, 2, 3, 4].map((n) => storeFiles(company, [file(`f${n}`, 2)])));
  const used = Object.values(bucket).reduce((a, b) => a + b, 0);
  assert.ok(used <= 100 * MB, `${used / MB} MB`);
  assert.ok(results.some((r) => r.status === 'rejected'));
  await storeFiles(company, [file('later', (100 * MB - used) / MB)]); // nothing stays reserved
});

test('all companies together stop before the storage of the whole app is full', async (t) => {
  t.mock.method(console, 'error', () => {});
  bucket = { [`chat/${OTHER}/x/theirs`]: 799 * MB };
  await assert.rejects(storeFiles(company, [file('a', 2)]), { status: 413, code: 'TOTAL_FULL' });
  await storeFiles(company, [file('b', 1)]);
});

test('when one file of a message cannot be stored, none is', async () => {
  failUpload = (path) => path.endsWith('preview');
  await assert.rejects(storeFiles(company, [file('photo', 1), file('preview', 1)]), /storage is down/);
  assert.deepEqual(bucket, {});
});

test('owners hear once when 80% and 95% are passed', async () => {
  bucket = { [`task/${COMPANY}/t/old`]: 79 * MB };
  const told = async (mb) => { await storeFiles(company, [file(`f${mb}${Math.random()}`, mb)]); await new Promise((r) => { setTimeout(r, 20); }); return db.notifications.length; };
  assert.equal(await told(1), 1);
  assert.equal(await told(5), 1);
  assert.equal(await told(11), 2);
  assert.deepEqual([...new Set(db.notifications.map((n) => n.user_id))], ['owner']);
  assert.match(db.notifications[0].message, /80%/);
});

test('removing old chat files keeps the messages, newer files, other companies and old public links', async () => {
  const message = (id, created_at, file_url, extra) => ({ id, created_at, file_url, file_meta: null, company: COMPANY, content: 'x', ...extra });
  db.messages = [
    ...Array.from({ length: 130 }, (_, i) => message(`old${i}`, '2026-01-01', `chat/c1/x/${i}`, { file_meta: { type: 'image/jpeg', preview: `chat/c1/x/${i}p` } })),
    message('new', '2026-06-01', 'chat/c1/x/new'),
    message('text', '2026-01-01', null),
    message('legacy', '2026-01-01', 'https://x/a.png'),
    message('theirs', '2026-01-01', 'chat/c2/x/theirs', { company: OTHER }),
  ];
  db.messages.forEach((m) => { if (m.file_url) bucket[m.file_url] = 1; if (m.file_meta) bucket[m.file_meta.preview] = 1; });
  assert.equal(await clearChatFiles(COMPANY, '2026-05-01'), 130);
  assert.deepEqual(Object.keys(bucket).sort(), ['chat/c1/x/new', 'chat/c2/x/theirs', 'https://x/a.png']);
  assert.equal(db.messages.length, 134);
  assert.deepEqual([db.messages[0].file_url, db.messages[0].file_meta, db.messages[0].content], [null, { removed: true }, 'x']);
  assert.equal(await clearChatFiles(COMPANY, '2026-05-01'), 0);
});

test('the files of a project\'s tasks: attachments and proofs, of this company only', async () => {
  db.tasks = [{ id: 't1', company_id: COMPANY, project_id: 'p', verification_image_url: 'proof/1' }, { id: 't2', company_id: COMPANY, project_id: 'q' }, { id: 't3', company_id: OTHER, project_id: 'p' }];
  db.task_files = [{ task_id: 't1', file_path: 'task/1' }, { task_id: 't2', file_path: 'task/2' }, { task_id: 't3', file_path: 'task/3' }];
  db.task_photos = [{ task_id: 't1', path: 'proof/2' }, { task_id: 't3', path: 'proof/3' }];
  assert.deepEqual(await taskFiles(COMPANY, 'project_id', 'p'), ['proof/1', 'task/1', 'proof/2']);
  assert.deepEqual(await taskFiles(COMPANY, 'project_id', 'none'), []);
});
