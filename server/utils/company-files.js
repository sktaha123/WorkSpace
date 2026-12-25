const { supabaseAdmin } = require('../config/supabase');
const { MB, storageLimit } = require('../config/plans');
const { uploadPrivate, removePrivate } = require('./storage');
const { pushNotification } = require('./push');

// All companies share the storage of the Supabase plan. Going over it would block every file in the app, profile
// pictures included, so new files stop before that. Raise it together with that plan.
const totalLimit = () => (Number(process.env.STORAGE_TOTAL_LIMIT_MB) || 800) * MB;

// Owners hear once when their company passes each of these.
const WARN_AT = [0.95, 0.8];

// Files being stored right now, by company: two at the same moment must not both take the last space.
const underway = new Map();
const add = (companyId, bytes) => {
  const next = (underway.get(companyId) || 0) + bytes;
  if (next > 0) underway.set(companyId, next); else underway.delete(companyId);
};

const refusal = (message, code) => Object.assign(new Error(message), { status: 413, code });

/** Bytes: { used, chat, chat_30, chat_90, chat_180, total }. chat_30: chat files older than 30 days. total: every company. */
const usage = async (companyId) => {
  const { data, error } = await supabaseAdmin.rpc('company_storage', { p_company: companyId }).single();
  if (error) throw error;
  return Object.fromEntries(Object.entries(data).map(([key, value]) => [key, Number(value)]));
};

const warnOwners = async (company, before, after, limit) => {
  const passed = WARN_AT.find((share) => before < share * limit && after >= share * limit);
  if (!passed) return;
  const { data: owners, error } = await supabaseAdmin
    .from('company_members').select('user_id').eq('company_id', company.id).eq('role', 'OWNER').eq('status', 'ACTIVE');
  if (error) throw error;
  const { data: rows, error: insertError } = await supabaseAdmin.from('notifications').insert(owners.map(({ user_id: userId }) => ({
    user_id: userId,
    company_id: company.id,
    title: 'File space is running out',
    message: `${company.name} has used ${Math.round((after / limit) * 100)}% of its file space. You can remove old chat files in Company profile.`,
    type: 'STORAGE',
    link: '/company-profile',
  }))).select();
  if (insertError) throw insertError;
  (rows || []).forEach(pushNotification);
};

/**
 * Stores files for a company, all or none. `files`: [{ path, buffer, type }]. Throws an error with a `status` and a
 * message for people when there is no space.
 */
const storeFiles = async (company, files) => {
  const size = files.reduce((sum, f) => sum + f.buffer.length, 0);
  const stored = [];
  add(company.id, size);
  // Counted before asking: a file that lands in between is then counted twice at worst, never missed.
  const ours = underway.get(company.id);
  const everyone = [...underway.values()].reduce((a, b) => a + b, 0);
  try {
    const { used, total } = await usage(company.id);
    const limit = storageLimit(company);
    if (used + ours > limit) {
      throw refusal('Your company has no file space left. An Owner or Admin can remove old chat files in Company profile.', 'COMPANY_FULL');
    }
    if (total + everyone > totalLimit()) {
      console.error(`File uploads are paused: all companies together use ${Math.round(total / MB)} MB.`);
      throw refusal('Files cannot be added right now. Text still works.', 'TOTAL_FULL');
    }
    for (const { path, buffer, type } of files) {
      await uploadPrivate(path, buffer, type);
      stored.push(path);
    }
    warnOwners(company, used, used + size, limit).catch((e) => console.error('Storage warning:', e.message));
  } catch (error) {
    await dropFiles(stored);
    throw error;
  } finally {
    add(company.id, -size);
  }
};

/** Removes stored files whose rows are gone. A failure is logged: nobody can reach those files any more. */
const dropFiles = async (paths) => {
  await removePrivate([...new Set(paths)]).catch((e) => console.error('Remove files:', e.message));
};

/** The stored files of these tasks, read before the tasks are deleted. */
const taskFiles = async (companyId, column, value) => {
  const { data: tasks, error } = await supabaseAdmin
    .from('tasks').select('id, verification_image_url').eq('company_id', companyId).eq(column, value);
  if (error) throw error;
  if (!tasks.length) return [];
  const { data: files, error: filesError } = await supabaseAdmin
    .from('task_files').select('file_path').in('task_id', tasks.map((t) => t.id));
  const { data: photos, error: photosError } = await supabaseAdmin
    .from('task_photos').select('path').in('task_id', tasks.map((t) => t.id));
  if (filesError || photosError) throw filesError || photosError;
  return [...tasks.map((t) => t.verification_image_url), ...files.map((f) => f.file_path), ...photos.map((p) => p.path)];
};

const BATCH = 100;

/** Removes the chat files a company sent before `before`, or those of one chat. The messages stay and say so. Returns how many. */
const clearChatFiles = async (companyId, before, chatId) => {
  let removed = 0;
  for (;;) {
    let query = supabaseAdmin
      .from('messages').select('id, file_url, file_meta, chats!messages_chat_id_fkey!inner(company_id)')
      .eq('chats.company_id', companyId).lt('created_at', before)
      .not('file_url', 'is', null).not('file_url', 'like', 'http%');
    if (chatId) query = query.eq('chat_id', chatId);
    const { data: messages, error } = await query.limit(BATCH);
    if (error) throw error;
    if (!messages.length) return removed;
    await removePrivate(messages.flatMap((m) => [m.file_url, m.file_meta?.preview]));
    const { error: writeError } = await supabaseAdmin
      .from('messages').update({ file_url: null, file_meta: { removed: true } }).in('id', messages.map((m) => m.id));
    if (writeError) throw writeError;
    removed += messages.length;
  }
};

/** Answers a refused upload. False when the error is something else. */
const answerRefusal = (res, error) => {
  if (error.status !== 413) return false;
  res.status(413).json({ success: false, code: error.code, message: error.message });
  return true;
};

module.exports = { usage, storeFiles, dropFiles, taskFiles, clearChatFiles, answerRefusal };
