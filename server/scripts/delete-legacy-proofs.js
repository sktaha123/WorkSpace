// Stage S4 of docs/phase-0-storage-plan.md. IRREVERSIBLE.
// Deletes the legacy public copies under worksphere-files/verifications/ that stage S3
// already copied to the private bucket. Each original is deleted only if its private copy
// is referenced by a task row, is readable through a signed URL, and has the same size.
//
//   node scripts/delete-legacy-proofs.js            dry run
//   node scripts/delete-legacy-proofs.js --apply    delete
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const { supabaseAdmin } = require('../config/supabase');
const { PRIVATE_BUCKET, signPath } = require('../utils/storage');

const APPLY = process.argv.includes('--apply');
const LEGACY = 'worksphere-files';

(async () => {
  console.log(APPLY ? 'MODE: APPLY (deletes originals)' : 'MODE: DRY RUN');
  const { data: folders } = await supabaseAdmin.storage.from(LEGACY).list('verifications');
  let deleted = 0; let kept = 0;
  for (const folder of folders || []) {
    const taskId = folder.name;
    const { data: files } = await supabaseAdmin.storage.from(LEGACY).list(`verifications/${taskId}`);
    const real = (files || []).filter((f) => f.name !== '.emptyFolderPlaceholder');
    const toRemove = [];
    for (const f of real) {
      const oldPath = `verifications/${taskId}/${f.name}`;
      const { data: task } = await supabaseAdmin.from('tasks').select('company_id, verification_image_url').eq('id', taskId).maybeSingle();
      const newPath = task ? `proof/${task.company_id}/${taskId}/${f.name}` : null;
      let ok = false; let why = '';
      if (!task || task.verification_image_url !== newPath) why = 'task row does not point at the private copy';
      else {
        const signed = await signPath(newPath);
        const res = signed ? await fetch(signed) : null;
        const bytes = res && res.ok ? (await res.arrayBuffer()).byteLength : -1;
        const size = Number(f.metadata?.size);
        if (bytes < 0) why = 'private copy not readable';
        else if (size && bytes !== size) why = `size mismatch ${bytes} vs ${size}`;
        else ok = true;
      }
      if (ok) { toRemove.push(oldPath); console.log(`${APPLY ? 'DELETE' : 'WOULD '} ${LEGACY}/${oldPath}`); }
      else { kept += 1; console.log(`KEEP   ${LEGACY}/${oldPath}  (${why})`); }
    }
    if (APPLY && toRemove.length) {
      const { error } = await supabaseAdmin.storage.from(LEGACY).remove(toRemove);
      if (error) { console.log(`FAIL   ${error.message}`); kept += toRemove.length; continue; }
    }
    deleted += toRemove.length;
    // Remove the placeholder only when nothing else is left in that folder.
    if (APPLY && toRemove.length === real.length && (files || []).some((f) => f.name === '.emptyFolderPlaceholder')) {
      await supabaseAdmin.storage.from(LEGACY).remove([`verifications/${taskId}/.emptyFolderPlaceholder`]);
    }
  }
  console.log(`\n${APPLY ? 'deleted' : 'would delete'}: ${deleted}, kept: ${kept}  (private bucket: ${PRIVATE_BUCKET})`);
  process.exit(kept ? 1 : 0);
})().catch((e) => { console.error('Script error:', e.message); process.exit(1); });
