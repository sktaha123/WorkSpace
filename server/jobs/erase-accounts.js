const { supabaseAdmin } = require('../config/supabase');
const { KEEP_DAYS } = require('../config/account');
const logger = require('../utils/logger');

const BUCKET = 'worksphere-avatars';

/** Every photo this person ever uploaded of themselves. Older ones stay behind when a photo is changed. */
const removePhotos = async (userId) => {
  const { data, error } = await supabaseAdmin.storage.from(BUCKET).list('avatars', { search: userId, limit: 1000 });
  if (error) throw error;
  const names = (data || []).filter((file) => file.name.startsWith(`${userId}_`)).map((file) => `avatars/${file.name}`);
  if (!names.length) return;
  const { error: removeError } = await supabaseAdmin.storage.from(BUCKET).remove(names);
  if (removeError) throw removeError;
};

let running = false;
/** Accounts whose days to change their mind are over (docs/delete-account.md). Safe to run as often as you like. */
const eraseAccounts = async (now = new Date()) => {
  if (running) return 0;
  running = true;
  let erased = 0;
  try {
    const { data, error } = await supabaseAdmin.from('profiles').select('id')
      .is('erased_at', null).lte('closing_at', new Date(now.getTime() - KEEP_DAYS * 86400000).toISOString()).limit(100);
    if (error) throw error;
    for (const { id } of data) {
      try {
        await removePhotos(id); // first: once the account is marked as erased, nobody comes back for them
        const { data: done, error: eraseError } = await supabaseAdmin.rpc('erase_account', { p_user: id });
        if (eraseError) throw eraseError;
        if (done) erased += 1;
        else logger.warn('account_not_erased', { user: id });
      } catch (err) {
        logger.error('account_erase_failed', { user: id, message: err.message }); // tried again next time
      }
    }
    if (erased) logger.info('accounts_erased', { count: erased });
  } catch (err) {
    logger.error('account_erase_failed', { message: err.message });
  } finally {
    running = false;
  }
  return erased;
};

module.exports = { eraseAccounts };
