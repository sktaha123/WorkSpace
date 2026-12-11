// Offline check that a backup folder is complete and internally consistent. Needs no network and no keys.
//   cd server && npm run backup:verify -- "C:\WorkSphereBackups\<folder>"
// Add --live to also compare row counts with the live project (read-only, needs server/.env).
// Exit code 0 = every check passed, 1 = at least one failed.
const fs = require('fs');
const path = require('path');
const { TABLES, REFERENCES, liveTableMissing, sha256 } = require('./backup-lib');

/** Pure function so it can be unit tested. Returns { checks: [{name, ok, detail}] }. */
function verifyDump({ dump, manifest, readFile, accounts }) {
  const checks = [];
  const add = (name, ok, detail = '') => checks.push({ name, ok, detail });

  add('data.json has every expected table', TABLES.every((t) => Array.isArray(dump.tables?.[t])),
    TABLES.filter((t) => !Array.isArray(dump.tables?.[t])).join(', '));

  if (manifest) {
    const bad = TABLES.filter((t) => dump.tables?.[t]?.length !== manifest.table_counts?.[t]);
    add('row counts match the manifest', bad.length === 0, bad.join(', '));
    const hashBad = Object.entries(manifest.sha256 || {}).filter(([rel, h]) => {
      const bytes = readFile(rel);
      return !bytes || sha256(bytes) !== h;
    }).map(([rel]) => rel);
    add(`every file matches its checksum (${Object.keys(manifest.sha256 || {}).length} files)`, hashBad.length === 0, hashBad.slice(0, 5).join(', '));
    add('no storage download failed when the backup was taken', manifest.storage_failed === 0, String(manifest.storage_failed));
    const absent = manifest.missing_tables || [];
    if (absent.length > 0) add(`tables not yet in the database when this backup was taken: ${absent.join(', ')}`, absent.every((t) => dump.tables?.[t]?.length === 0), 'recorded as empty');
  } else {
    add('manifest present (older backups have none: checksums skipped)', true, 'skipped');
  }

  const ids = {};
  for (const t of TABLES) ids[t] = new Set((dump.tables?.[t] || []).map((r) => r.id));
  const dangling = [];
  for (const [table, col, parent] of REFERENCES) {
    for (const row of dump.tables?.[table] || []) {
      const v = row[col];
      if (v !== null && v !== undefined && !ids[parent].has(v)) dangling.push(`${table}.${col}`);
    }
  }
  add('every foreign key points at a row that is in the backup', dangling.length === 0, [...new Set(dangling)].join(', '));

  if (accounts) {
    const accountIds = new Set(accounts.map((a) => a.id));
    const orphan = (dump.tables?.profiles || []).filter((p) => !accountIds.has(p.id));
    add('every profile has a sign-in account in auth_users.json', orphan.length === 0, String(orphan.length));
  }
  return { checks };
}

async function main() {
  const dir = process.argv[2];
  if (!dir || dir.startsWith('--')) { console.error('Usage: npm run backup:verify -- "<backup folder>" [--live]'); process.exit(1); }
  const readFile = (rel) => { try { return fs.readFileSync(path.join(dir, ...rel.split('/'))); } catch { return null; } };
  const json = (rel) => { const b = readFile(rel); return b ? JSON.parse(b.toString('utf8')) : null; };

  const dump = json('data.json');
  if (!dump) { console.error('data.json not found or unreadable in', dir); process.exit(1); }
  const manifest = json('backup_manifest.json');
  const { checks } = verifyDump({ dump, manifest, readFile, accounts: json('auth_users.json') });

  if (process.argv.includes('--live')) {
    require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
    const { supabaseAdmin } = require('../config/supabase');
    const drift = [];
    for (const t of TABLES) {
      const { count, error } = await supabaseAdmin.from(t).select('*', { count: 'exact', head: true });
      if (liveTableMissing({ count, error }) && (manifest?.missing_tables || []).includes(t)) continue; // absent then, absent now
      if (error) { drift.push(`${t}: ${error.message}`); continue; }
      if (count !== dump.tables[t].length) drift.push(`${t}: backup ${dump.tables[t].length}, live ${count}`);
    }
    checks.push({ name: 'row counts equal the live project right now', ok: drift.length === 0, detail: drift.join('; ') });
  }

  let failed = 0;
  for (const c of checks) {
    if (!c.ok) failed++;
    console.log(`${c.ok ? 'OK   ' : 'FAIL '} ${c.name}${c.ok || !c.detail ? '' : '  -> ' + c.detail}`);
  }
  console.log(failed === 0 ? '\nBackup verified.' : `\n${failed} check(s) failed.`);
  process.exit(failed === 0 ? 0 : 1);
}

if (require.main === module) main().catch((e) => { console.error('VERIFY FAILED:', e.message); process.exit(1); });
module.exports = { verifyDump };
