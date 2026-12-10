// Stage S3 of docs/phase-0-storage-plan.md.
// Moves legacy proof images (public bucket, full URL in tasks.verification_image_url)
// to the private bucket (path in tasks.verification_image_url).
//
//   node scripts/migrate-proofs-to-private.js            dry run, changes nothing
//   node scripts/migrate-proofs-to-private.js --apply    copy objects and update rows
//
// It NEVER deletes anything: the originals stay until stage S4 (separate approval).
// Every id, old value and new value is printed, so a row can be restored by hand.
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const { supabaseAdmin } = require('../config/supabase');
const { PRIVATE_BUCKET, signPath } = require('../utils/storage');

const APPLY = process.argv.includes('--apply');
const LEGACY_BUCKET = 'worksphere-files';
const MARKER = `/storage/v1/object/public/${LEGACY_BUCKET}/`;

(async () => {
  console.log(APPLY ? 'MODE: APPLY (copies objects, updates rows, deletes nothing)' : 'MODE: DRY RUN (changes nothing)');
  const { data: tasks, error } = await supabaseAdmin
    .from('tasks')
    .select('id, company_id, verification_image_url')
    .like('verification_image_url', 'http%');
  if (error) throw error;

  let moved = 0; let skipped = 0; let failed = 0;
  const referenced = new Set();

  for (const t of tasks) {
    const url = t.verification_image_url;
    const at = url.indexOf(MARKER);
    if (at === -1) { console.log(`SKIP  ${t.id}  not a ${LEGACY_BUCKET} public URL: ${url}`); skipped += 1; continue; }
    const oldPath = decodeURIComponent(url.slice(at + MARKER.length));
    referenced.add(oldPath);
    const newPath = `proof/${t.company_id}/${t.id}/${oldPath.split('/').pop()}`;
    console.log(`${APPLY ? 'MOVE ' : 'WOULD'}  task ${t.id}\n        old row value: ${url}\n        object: ${LEGACY_BUCKET}/${oldPath}\n        new path: ${PRIVATE_BUCKET}/${newPath}`);
    if (!APPLY) { moved += 1; continue; }

    const copy = await supabaseAdmin.storage.from(LEGACY_BUCKET).copy(oldPath, newPath, { destinationBucket: PRIVATE_BUCKET });
    if (copy.error && !/exists|Duplicate/i.test(copy.error.message)) {
      console.log(`FAIL  ${t.id}  copy: ${copy.error.message}`); failed += 1; continue;
    }
    const signed = await signPath(newPath);
    if (!signed || !(await fetch(signed)).ok) { console.log(`FAIL  ${t.id}  copied object is not readable, row NOT updated`); failed += 1; continue; }
    const upd = await supabaseAdmin.from('tasks').update({ verification_image_url: newPath }).eq('id', t.id).eq('verification_image_url', url);
    if (upd.error) { console.log(`FAIL  ${t.id}  row update: ${upd.error.message}`); failed += 1; continue; }
    console.log(`OK    ${t.id}  row updated, original kept`);
    moved += 1;
  }

  // Objects under verifications/ that no task references (report only).
  const { data: folders } = await supabaseAdmin.storage.from(LEGACY_BUCKET).list('verifications');
  for (const f of folders || []) {
    const { data: files } = await supabaseAdmin.storage.from(LEGACY_BUCKET).list(`verifications/${f.name}`);
    for (const file of files || []) {
      const p = `verifications/${f.name}/${file.name}`;
      if (file.name !== '.emptyFolderPlaceholder' && !referenced.has(p)) console.log(`NOTE  unreferenced object kept as is: ${LEGACY_BUCKET}/${p}`);
    }
  }
  console.log(`\n${APPLY ? 'moved' : 'would move'}: ${moved}, skipped: ${skipped}, failed: ${failed}`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error('Script error:', e.message); process.exit(1); });
