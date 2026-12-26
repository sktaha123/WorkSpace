const { supabaseAdmin } = require('../config/supabase');
const { PRIVATE_BUCKET } = require('../utils/storage');
const { REOPEN_DAYS } = require('../config/closing');
const logger = require('../utils/logger');

const PUBLIC_BUCKET = 'worksphere-files';
const PAGE = 1000;

/** Everything in a folder. Folders have no id. */
const list = async (bucket, prefix, search) => {
  const found = [];
  for (;;) {
    const { data, error } = await supabaseAdmin.storage.from(bucket).list(prefix, { limit: PAGE, offset: found.length, ...(search && { search }) });
    if (error) throw error;
    found.push(...data);
    if (data.length < PAGE) return found;
  }
};

const remove = async (bucket, paths) => {
  for (let from = 0; from < paths.length; from += PAGE) {
    const { error } = await supabaseAdmin.storage.from(bucket).remove(paths.slice(from, from + PAGE));
    if (error) throw error;
  }
};

/** Private files live at kind/company/owner/file (utils/storage.js), the logo in the public bucket. */
const removeFiles = async (company) => {
  const isFolder = (entry) => !entry.id;
  const files = [];
  for (const kind of (await list(PRIVATE_BUCKET, '')).filter(isFolder)) {
    for (const owner of (await list(PRIVATE_BUCKET, `${kind.name}/${company.id}`)).filter(isFolder)) {
      const folder = `${kind.name}/${company.id}/${owner.name}`;
      files.push(...(await list(PRIVATE_BUCKET, folder)).map((file) => `${folder}/${file.name}`));
    }
  }
  await remove(PRIVATE_BUCKET, files);

  const logos = (await list(PUBLIC_BUCKET, 'logos', company.id)).filter((f) => f.name.startsWith(`${company.id}_`)).map((f) => `logos/${f.name}`);
  const current = decodeURIComponent(String(company.logo || '').split(`/${PUBLIC_BUCKET}/`)[1] || ''); // the first one has the owner's id in its name
  if (current.startsWith('logos/')) logos.push(current);
  await remove(PUBLIC_BUCKET, [...new Set(logos)]);
};

let running = false;
/** Companies closed more than 30 days ago (docs/close-company.md). Safe to run as often as you like. */
const eraseCompanies = async (now = new Date()) => {
  if (running) return 0;
  running = true;
  let erased = 0;
  try {
    const { data, error } = await supabaseAdmin.from('companies').select('id, logo')
      .eq('status', 'CLOSED').lte('closed_at', new Date(now.getTime() - REOPEN_DAYS * 86400000).toISOString()).limit(20);
    if (error) throw error;
    for (const company of data) {
      try {
        await removeFiles(company); // first: nothing points to them once the company is gone
        const { data: done, error: eraseError } = await supabaseAdmin.rpc('erase_company', { p_company: company.id });
        if (eraseError) throw eraseError;
        if (done) erased += 1;
        else logger.warn('company_not_erased', { company: company.id });
      } catch (err) {
        logger.error('company_erase_failed', { company: company.id, message: err.message }); // tried again next time
      }
    }
    if (erased) logger.info('companies_erased', { count: erased });
  } catch (err) {
    logger.error('company_erase_failed', { message: err.message });
  } finally {
    running = false;
  }
  return erased;
};

module.exports = { eraseCompanies };
