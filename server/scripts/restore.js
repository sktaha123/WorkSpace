// Restores a backup folder into a Supabase project. DISASTER RECOVERY ONLY: it is meant for a new,
// empty project that already has the schema applied (supabase/baseline_after_phase1.sql, then later
// migrations) and whose sign-in accounts already exist with the same ids.
//
// Safe by default:
//   - without --execute it only prints a plan and checks the target (dry run, writes nothing);
//   - with --execute it ALSO needs  --confirm-ref <project ref>  that matches SUPABASE_URL in server/.env;
//   - it refuses any target that already has rows (so it cannot overwrite the live project);
//   - it never deletes anything and never recreates sign-in accounts.
//
//   cd server && npm run restore -- "<backup folder>"                                  (dry run)
//   cd server && npm run restore -- "<backup folder>" --execute --confirm-ref <ref>
//
// STATUS: the logic is unit tested against a fake client. It has NOT been run against a real empty
// project, because none exists on the free plan. Read docs/backup-and-restore.md before relying on it.
const fs = require('fs');
const path = require('path');
const { TABLES, BUCKETS, projectRef } = require('./backup-lib');

const BATCH = 200;
const chunk = (arr, n) => Array.from({ length: Math.ceil(arr.length / n) }, (_, i) => arr.slice(i * n, i * n + n));

/** Rows that point at a parent row in the same table must be written after their parent. */
function orderByParent(rows, key) {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const depth = (r, seen = new Set()) => {
    if (!r[key] || !byId.has(r[key]) || seen.has(r.id)) return 0;
    seen.add(r.id);
    return 1 + depth(byId.get(r[key]), seen);
  };
  return [...rows].sort((a, b) => depth(a) - depth(b));
}
const orderTasks = (rows) => orderByParent(rows, 'parent_task_id');

// Tables whose rows reference their own table (parent first).
const SELF_REFERENCE = { tasks: 'parent_task_id', objectives: 'parent_id', messages: 'reply_to' };

/**
 * client: a Supabase service-role client (or a fake with the same methods, for tests).
 * Returns { plan, written, problems }. Throws on the first write error.
 */
async function restore({ client, dump, accounts, readFile, storageManifest, execute = false, allowNonEmpty = false, log = () => {} }) {
  const problems = [];
  const plan = Object.fromEntries(TABLES.map((t) => [t, (dump.tables[t] || []).length]));

  // 1. target must be empty (unless explicitly allowed)
  const occupied = [];
  for (const t of TABLES) {
    const { count, error } = await client.from(t).select('*', { count: 'exact', head: true });
    if (error) problems.push(`cannot read ${t} on the target: ${error.message}`);
    else if (count > 0) occupied.push(`${t} (${count})`);
  }
  if (occupied.length && !allowNonEmpty) problems.push(`target is not empty: ${occupied.join(', ')}. Refusing.`);

  // 2. sign-in accounts must already exist with the same ids (profiles reference them)
  const missingAccounts = [];
  for (const p of dump.tables.profiles || []) {
    const { data, error } = await client.auth.admin.getUserById(p.id);
    if (error || !data?.user) missingAccounts.push(p.id);
  }
  if (missingAccounts.length) problems.push(`${missingAccounts.length} profile(s) have no sign-in account on the target; create the accounts first.`);

  // 3. storage buckets must exist
  const { data: buckets, error: bErr } = await client.storage.listBuckets();
  if (bErr) problems.push(`cannot list buckets: ${bErr.message}`);
  else for (const b of BUCKETS) if (!buckets.some((x) => x.name === b)) problems.push(`bucket ${b} does not exist on the target`);

  if (!execute || problems.length) return { plan, written: null, problems, accounts: accounts?.length ?? null };

  // 4. write tables, parents first
  const written = {};
  for (const t of TABLES) {
    let rows = dump.tables[t] || [];
    if (SELF_REFERENCE[t]) rows = orderByParent(rows, SELF_REFERENCE[t]);
    for (const part of chunk(rows, BATCH)) {
      const { error } = await client.from(t).upsert(part, { onConflict: 'id' });
      if (error) throw new Error(`restoring ${t}: ${error.message}`);
    }
    written[t] = rows.length;
    log(`restored ${t}: ${rows.length}`);
  }

  // 5. write storage objects
  let uploaded = 0;
  for (const b of BUCKETS) {
    for (const obj of storageManifest?.[b] || []) {
      const bytes = readFile(path.posix.join('files', b, obj.path));
      if (!bytes) throw new Error(`missing file in backup: ${b}/${obj.path}`);
      const { error } = await client.storage.from(b).upload(obj.path, bytes, { upsert: true, contentType: obj.type || undefined });
      if (error) throw new Error(`uploading ${b}/${obj.path}: ${error.message}`);
      uploaded++;
    }
  }
  log(`uploaded ${uploaded} storage object(s)`);
  return { plan, written: { ...written, storage_objects: uploaded }, problems };
}

async function main() {
  const args = process.argv.slice(2);
  const dir = args.find((a) => !a.startsWith('--'));
  const flag = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
  if (!dir) { console.error('Usage: npm run restore -- "<backup folder>" [--execute --confirm-ref <ref>] [--allow-nonempty]'); process.exit(1); }

  require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
  const ref = projectRef(process.env.SUPABASE_URL);
  const execute = args.includes('--execute');
  if (execute && flag('--confirm-ref') !== ref) {
    console.error(`Refusing: --execute needs  --confirm-ref ${ref || '<ref>'}  (the project in server/.env). Check this is the project you mean to restore INTO.`);
    process.exit(1);
  }

  const readFile = (rel) => { try { return fs.readFileSync(path.join(dir, ...rel.split('/'))); } catch { return null; } };
  const json = (rel) => { const b = readFile(rel); return b ? JSON.parse(b.toString('utf8')) : null; };
  const dump = json('data.json');
  if (!dump) { console.error('data.json not found in', dir); process.exit(1); }

  console.log(`TARGET PROJECT: ${ref}   MODE: ${execute ? 'EXECUTE' : 'dry run'}`);
  const { supabaseAdmin } = require('../config/supabase');
  const result = await restore({
    client: supabaseAdmin, dump, accounts: json('auth_users.json'), readFile, storageManifest: json('storage_manifest.json'),
    execute, allowNonEmpty: args.includes('--allow-nonempty'), log: (m) => console.log(m),
  });

  console.log('PLAN (rows per table)', JSON.stringify(result.plan));
  if (result.problems.length) {
    console.error('PROBLEMS:\n - ' + result.problems.join('\n - '));
    process.exit(1);
  }
  console.log(execute ? 'RESTORE COMPLETE ' + JSON.stringify(result.written) : 'Dry run clean: the target is ready. Re-run with --execute --confirm-ref ' + ref + ' to restore.');
}

if (require.main === module) main().catch((e) => { console.error('RESTORE FAILED:', e.message); process.exit(1); });
module.exports = { restore, orderTasks, orderByParent, chunk };
