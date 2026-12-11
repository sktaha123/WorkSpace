const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { TABLES, BUCKETS, REFERENCES, isMissingTable, liveTableMissing, safeOutputDir, sha256, projectRef, repoRoot } = require('../scripts/backup-lib');
const { verifyDump } = require('../scripts/verify-backup');
const { restore, orderTasks, orderByParent, chunk } = require('../scripts/restore');

test('TABLES lists every table the schema creates (a new table must be added to the backup)', () => {
  const sqlDir = path.join(repoRoot, 'supabase');
  const files = [path.join(sqlDir, 'baseline_after_phase1.sql')];
  // migrations after the baseline snapshot (it was taken after migration 11)
  for (const f of fs.readdirSync(path.join(sqlDir, 'migrations'))) {
    if (f >= '20261211') files.push(path.join(sqlDir, 'migrations', f));
  }
  const created = new Set();
  for (const f of files) {
    for (const m of fs.readFileSync(f, 'utf8').matchAll(/create table (?:if not exists )?public\.([a-z_]+)/gi)) created.add(m[1]);
  }
  assert.ok(created.size >= 21, 'found the baseline tables');
  const missing = [...created].filter((t) => !TABLES.includes(t));
  assert.deepEqual(missing, [], `tables missing from backup-lib TABLES: ${missing.join(', ')}`);
  const extra = TABLES.filter((t) => !created.has(t));
  assert.deepEqual(extra, [], `TABLES lists tables no migration creates: ${extra.join(', ')}`);
  assert.equal(new Set(TABLES).size, TABLES.length, 'no duplicates');
});

test('every REFERENCES entry names real tables', () => {
  for (const [table, , parent] of REFERENCES) {
    assert.ok(TABLES.includes(table) && TABLES.includes(parent), `${table} -> ${parent}`);
  }
});

test('restore order puts parents before children', () => {
  for (const [table, , parent] of REFERENCES) {
    if (table === parent) continue;
    assert.ok(TABLES.indexOf(parent) < TABLES.indexOf(table), `${parent} must come before ${table}`);
  }
});

test('safeOutputDir refuses the repo, OneDrive and non-empty folders; accepts a fresh folder', () => {
  assert.throws(() => safeOutputDir(path.join(repoRoot, 'backups')), /inside the repository/);
  // built from the temp folder so it is an absolute path on Windows and Linux alike
  assert.throws(() => safeOutputDir(path.join(os.tmpdir(), 'OneDrive', 'bk')), /OneDrive/);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ws-backup-test-'));
  try {
    assert.equal(safeOutputDir(path.join(tmp, 'new')), path.join(tmp, 'new'));
    fs.writeFileSync(path.join(tmp, 'x.txt'), 'x');
    assert.throws(() => safeOutputDir(tmp), /non-empty/);
    const old = process.env.WORKSPHERE_BACKUP_ROOT;
    process.env.WORKSPHERE_BACKUP_ROOT = tmp;
    try { assert.match(safeOutputDir(undefined, new Date(2026, 11, 11, 9, 5)), /2026-12-11_0905$/); } finally {
      if (old === undefined) delete process.env.WORKSPHERE_BACKUP_ROOT; else process.env.WORKSPHERE_BACKUP_ROOT = old;
    }
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('projectRef reads the reference from a Supabase URL', () => {
  assert.equal(projectRef('https://abcdefgh.supabase.co'), 'abcdefgh');
  assert.equal(projectRef('not a url'), null);
});

// ---- verifyDump -------------------------------------------------------------
const emptyTables = () => Object.fromEntries(TABLES.map((t) => [t, []]));
const goodDump = () => {
  const tables = emptyTables();
  tables.profiles = [{ id: 'u1' }];
  tables.companies = [{ id: 'c1' }];
  tables.projects = [{ id: 'p1', company_id: 'c1' }];
  tables.tasks = [{ id: 't1', company_id: 'c1', project_id: 'p1', parent_task_id: null }, { id: 't2', company_id: 'c1', project_id: 'p1', parent_task_id: 't1' }];
  tables.company_members = [{ id: 'm1', company_id: 'c1', user_id: 'u1' }];
  return { tables };
};
const manifestFor = (dump, files = {}) => ({
  table_counts: Object.fromEntries(TABLES.map((t) => [t, dump.tables[t].length])),
  storage_failed: 0,
  sha256: Object.fromEntries(Object.entries(files).map(([k, v]) => [k, sha256(Buffer.from(v))])),
});
const reader = (files) => (rel) => (rel in files ? Buffer.from(files[rel]) : null);
const failed = (r) => r.checks.filter((c) => !c.ok).map((c) => c.name);

test('verifyDump passes a consistent backup', () => {
  const dump = goodDump();
  const files = { 'data.json': 'abc', 'files/worksphere-files/a.txt': 'file' };
  const r = verifyDump({ dump, manifest: manifestFor(dump, files), readFile: reader(files), accounts: [{ id: 'u1' }] });
  assert.deepEqual(failed(r), []);
});

test('verifyDump catches a dangling foreign key, a count mismatch, a tampered file, a missing table and a missing account', () => {
  let dump = goodDump();
  dump.tables.tasks.push({ id: 't3', company_id: 'c1', project_id: 'gone', parent_task_id: null });
  assert.ok(failed(verifyDump({ dump, manifest: null, readFile: reader({}) })).some((n) => n.includes('foreign key')));

  dump = goodDump();
  const m = manifestFor(dump);
  m.table_counts.tasks = 99;
  assert.ok(failed(verifyDump({ dump, manifest: m, readFile: reader({}) })).includes('row counts match the manifest'));

  dump = goodDump();
  const files = { 'data.json': 'abc' };
  const m2 = manifestFor(dump, files);
  assert.ok(failed(verifyDump({ dump, manifest: m2, readFile: reader({ 'data.json': 'TAMPERED' }) })).some((n) => n.includes('checksum')));
  assert.ok(failed(verifyDump({ dump, manifest: m2, readFile: reader({}) })).some((n) => n.includes('checksum')), 'a deleted file is caught');

  dump = goodDump();
  delete dump.tables.leaves;
  assert.ok(failed(verifyDump({ dump, manifest: null, readFile: reader({}) })).includes('data.json has every expected table'));

  dump = goodDump();
  assert.ok(failed(verifyDump({ dump, manifest: null, readFile: reader({}), accounts: [] })).some((n) => n.includes('sign-in account')));
});

// ---- restore, against a fake client ------------------------------------------
function fakeClient({ existing = {}, accounts = ['u1'], buckets = BUCKETS, failUpsertOn = null } = {}) {
  const calls = [];
  return {
    calls,
    from: (t) => ({
      select: async () => ({ count: existing[t] || 0, error: null }),
      upsert: async (rows) => {
        if (t === failUpsertOn) return { error: { message: 'boom' } };
        calls.push(['upsert', t, rows.map((r) => r.id)]);
        return { error: null };
      },
    }),
    auth: { admin: { getUserById: async (id) => (accounts.includes(id) ? { data: { user: { id } }, error: null } : { data: null, error: { message: 'nf' } }) } },
    storage: {
      listBuckets: async () => ({ data: buckets.map((name) => ({ name })), error: null }),
      from: (b) => ({ upload: async (p) => { calls.push(['upload', b, p]); return { error: null }; } }),
    },
  };
}
const files = { 'files/worksphere-files/a.txt': 'file' };
const storageManifest = { 'worksphere-files': [{ path: 'a.txt', type: 'text/plain' }] };
const run = (client, extra = {}) => restore({ client, dump: goodDump(), readFile: reader(files), storageManifest, ...extra });

test('restore dry run writes nothing', async () => {
  const c = fakeClient();
  const r = await run(c, { execute: false });
  assert.deepEqual(r.problems, []);
  assert.equal(r.written, null);
  assert.deepEqual(c.calls, []);
  assert.equal(r.plan.tasks, 2);
});

test('restore refuses a target that already has rows, even with --execute', async () => {
  const c = fakeClient({ existing: { tasks: 18 } });
  const r = await run(c, { execute: true });
  assert.ok(r.problems.some((p) => p.includes('not empty') && p.includes('tasks (18)')));
  assert.deepEqual(c.calls, [], 'nothing written');
});

test('restore refuses when sign-in accounts or buckets are missing on the target', async () => {
  let r = await run(fakeClient({ accounts: [] }), { execute: true });
  assert.ok(r.problems.some((p) => p.includes('no sign-in account')));
  r = await run(fakeClient({ buckets: ['worksphere-avatars'] }), { execute: true });
  assert.ok(r.problems.some((p) => p.includes('worksphere-private')));
});

test('restore --execute writes parents first, parent tasks before children, then storage', async () => {
  const c = fakeClient();
  const r = await run(c, { execute: true });
  assert.deepEqual(r.problems, []);
  const order = c.calls.filter((x) => x[0] === 'upsert').map((x) => x[1]);
  assert.ok(order.indexOf('profiles') < order.indexOf('companies') && order.indexOf('companies') < order.indexOf('projects') && order.indexOf('projects') < order.indexOf('tasks'));
  assert.deepEqual(c.calls.find((x) => x[1] === 'tasks')[2], ['t1', 't2'], 'parent task first');
  assert.deepEqual(c.calls.filter((x) => x[0] === 'upload'), [['upload', 'worksphere-files', 'a.txt']]);
  assert.equal(r.written.tasks, 2);
  assert.equal(r.written.storage_objects, 1);
});

test('restore stops with a clear error when a write fails or a backup file is missing', async () => {
  await assert.rejects(run(fakeClient({ failUpsertOn: 'tasks' }), { execute: true }), /restoring tasks: boom/);
  await assert.rejects(restore({ client: fakeClient(), dump: goodDump(), readFile: () => null, storageManifest, execute: true }), /missing file in backup/);
});

test('orderTasks and chunk behave', () => {
  const rows = [{ id: 'c', parent_task_id: 'b' }, { id: 'b', parent_task_id: 'a' }, { id: 'a', parent_task_id: null }, { id: 'x', parent_task_id: 'missing' }];
  const ids = orderTasks(rows).map((r) => r.id);
  assert.ok(ids.indexOf('a') < ids.indexOf('b') && ids.indexOf('b') < ids.indexOf('c'));
  const objs = orderByParent([{ id: 'i', parent_id: 'd' }, { id: 'd', parent_id: 'c' }, { id: 'c', parent_id: null }], 'parent_id').map((r) => r.id);
  assert.deepEqual(objs, ['c', 'd', 'i']);
  assert.deepEqual(chunk([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
  assert.deepEqual(chunk([], 2), []);
});

test('only the table-not-found error is tolerated by the backup', () => {
  assert.equal(isMissingTable({ code: 'PGRST205', message: "Could not find the table 'public.x' in the schema cache" }), true);
  assert.equal(isMissingTable({ code: '42501', message: 'permission denied' }), false);
  assert.equal(isMissingTable({ message: 'fetch failed' }), false);
  assert.equal(isMissingTable(null), false);
});

test('verify reports tables that were not in the database when the backup was taken', () => {
  const dump = { tables: emptyTables() };
  const m = { ...manifestFor(dump), missing_tables: ['objectives'] };
  const r = verifyDump({ dump, manifest: m, readFile: reader({}) });
  const entry = r.checks.find((c) => c.name.includes('not yet in the database'));
  assert.ok(entry && entry.ok, 'listed and ok when recorded as empty');
  dump.tables.objectives = [{ id: 'o1' }];
  const bad = verifyDump({ dump, manifest: { ...manifestFor(dump), missing_tables: ['objectives'] }, readFile: reader({}) });
  assert.ok(bad.checks.find((c) => c.name.includes('not yet in the database') && !c.ok), 'a table marked missing must be empty');
});

test('verify --live recognises a missing table in both shapes it can come back in', () => {
  assert.equal(liveTableMissing({ count: null, error: null }), true, 'HEAD count: null count and no error');
  assert.equal(liveTableMissing({ count: null, error: { code: 'PGRST205' } }), true);
  assert.equal(liveTableMissing({ count: 0, error: null }), false, 'an empty table is not a missing table');
  assert.equal(liveTableMissing({ count: null, error: { code: '42501' } }), false, 'other errors still count as drift');
});
