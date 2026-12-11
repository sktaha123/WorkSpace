// Read-only backup of the live project: every public table, every storage object, and the list of
// sign-in accounts. Writes to a NEW folder outside the repository and outside OneDrive.
// Prints counts only, never row contents or keys.
//
//   cd server && npm run backup                      (default folder: C:\WorkSphereBackups\<date_time>)
//   cd server && npm run backup -- "D:\Backups\x"    (custom folder; must be new or empty)
//
// What it cannot back up (the API does not expose them): password hashes, the schema itself (the
// schema lives in supabase/migrations and supabase/baseline_after_phase1.sql), and project settings.
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const fs = require('fs');
const path = require('path');
const { TABLES, BUCKETS, isMissingTable, safeOutputDir, sha256, projectRef } = require('./backup-lib');

const PAGE = 1000;

async function main() {
  const out = safeOutputDir(process.argv[2]);
  const { supabaseAdmin } = require('../config/supabase');
  fs.mkdirSync(path.join(out, 'files'), { recursive: true });

  const fetchAll = async (table) => {
    const rows = [];
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await supabaseAdmin.from(table).select('*').order('id', { ascending: true, nullsFirst: true }).range(from, from + PAGE - 1);
      if (isMissingTable(error)) return null; // table not in the live project yet
      if (error) throw new Error(`${table}: ${error.message}`);
      rows.push(...data);
      if (data.length < PAGE) break;
    }
    return rows;
  };

  const listAll = async (bucket, prefix = '') => {
    const found = [];
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await supabaseAdmin.storage.from(bucket).list(prefix, { limit: 1000, offset });
      if (error) throw new Error(`${bucket}/${prefix}: ${error.message}`);
      for (const item of data) {
        const full = prefix ? `${prefix}/${item.name}` : item.name;
        if (item.id === null) found.push(...(await listAll(bucket, full)));
        else found.push({ path: full, size: item.metadata?.size ?? null, type: item.metadata?.mimetype ?? null });
      }
      if (data.length < 1000) break;
    }
    return found;
  };

  const tables = {};
  const counts = {};
  const missingTables = [];
  for (const t of TABLES) {
    // Tables without an `id` column (none today) would fail the ordered select; surface it loudly.
    const rows = await fetchAll(t);
    if (rows === null) { missingTables.push(t); tables[t] = []; } else tables[t] = rows;
    counts[t] = tables[t].length;
  }
  if (missingTables.length > 0) {
    console.error(`WARNING: not in the live database yet (recorded as empty in the manifest): ${missingTables.join(', ')}`);
  }
  const dataFile = JSON.stringify({ exported_at: new Date().toISOString(), tables }, null, 2);
  fs.writeFileSync(path.join(out, 'data.json'), dataFile);

  // Sign-in accounts: enough to recreate users with the same ids. No passwords or hashes.
  const accounts = [];
  for (let page = 1; ; page++) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(`auth users: ${error.message}`);
    for (const u of data.users) {
      accounts.push({
        id: u.id, email: u.email, created_at: u.created_at, last_sign_in_at: u.last_sign_in_at,
        email_confirmed_at: u.email_confirmed_at, providers: u.app_metadata?.providers || [], user_metadata: u.user_metadata || {},
      });
    }
    if (data.users.length < 200) break;
  }
  fs.writeFileSync(path.join(out, 'auth_users.json'), JSON.stringify(accounts, null, 2));

  const storage = {};
  const fileHashes = {};
  let downloaded = 0;
  let failed = 0;
  for (const b of BUCKETS) {
    storage[b] = await listAll(b);
    for (const obj of storage[b]) {
      const { data: blob, error } = await supabaseAdmin.storage.from(b).download(obj.path);
      if (error || !blob) { failed++; continue; }
      const bytes = Buffer.from(await blob.arrayBuffer());
      const rel = path.posix.join('files', b, obj.path);
      const dest = path.join(out, ...rel.split('/'));
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, bytes);
      fileHashes[rel] = sha256(bytes);
      downloaded++;
    }
  }
  fs.writeFileSync(path.join(out, 'storage_manifest.json'), JSON.stringify(storage, null, 2));

  const manifest = {
    format: 1,
    created_at: new Date().toISOString(),
    project_ref: projectRef(process.env.SUPABASE_URL),
    table_counts: counts,
    missing_tables: missingTables,
    storage_counts: Object.fromEntries(Object.entries(storage).map(([k, v]) => [k, v.length])),
    storage_downloaded: downloaded,
    storage_failed: failed,
    auth_users: accounts.length,
    sha256: {
      'data.json': sha256(Buffer.from(dataFile)),
      'auth_users.json': sha256(fs.readFileSync(path.join(out, 'auth_users.json'))),
      'storage_manifest.json': sha256(fs.readFileSync(path.join(out, 'storage_manifest.json'))),
      ...fileHashes,
    },
  };
  fs.writeFileSync(path.join(out, 'backup_manifest.json'), JSON.stringify(manifest, null, 2));

  console.log('BACKUP FOLDER', out);
  console.log('TABLE COUNTS', JSON.stringify(counts));
  console.log('AUTH USERS', accounts.length);
  console.log('STORAGE', JSON.stringify(manifest.storage_counts), 'downloaded', downloaded, 'failed', failed);
  if (failed > 0) {
    console.error(`WARNING: ${failed} storage object(s) could not be downloaded. This backup is incomplete.`);
    process.exit(2);
  }
  console.log('NEXT: run  npm run backup:verify -- "' + out + '"');
}

main().catch((e) => { console.error('BACKUP FAILED:', e.message); process.exit(1); });
