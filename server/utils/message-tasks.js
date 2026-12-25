// A task made from a chat message (docs/chat-plan.md).
const { supabaseAdmin } = require('../config/supabase');
const { isUuid } = require('./input');
const { isManager } = require('./roles');
const { findInCompany, isChatParticipant } = require('./access');
const { PRIVATE_BUCKET, isLegacyUrl, privatePath } = require('./storage');
const { storeFiles, dropFiles } = require('./company-files');

const TAKEN = { code: 409, message: 'Someone has already made a task from this message.' };

/** The message to make a task from: { message }, or { code, message } when this person cannot. */
const messageForTask = async (req, id) => {
  // Owners, admins and managers only. A department manager is an employee, and gives out work in My work.
  if (!isManager(req)) return { code: 403, message: 'Only an Owner, Admin or Manager can make a task from a message.' };
  const gone = { code: 404, message: 'This message is no longer here.' };
  if (!isUuid(id)) return gone;
  const { data: found, error } = await supabaseAdmin.from('messages')
    .select('id, chat_id, sender_id, file_url, file_meta, created_at, deleted_at, task_id').eq('id', id).maybeSingle();
  if (error) throw error;
  const chat = found && !found.deleted_at && await findInCompany('chats', found.chat_id, req.company.id);
  if (!chat || !isChatParticipant(chat, req.user.id)) return gone;
  return found.task_id ? TAKEN : { found };
};

/** Ties the message to its task, once: false when someone else was a moment earlier. */
const claimMessage = async (found, task) => {
  const { data, error } = await supabaseAdmin.from('messages')
    .update({ task_id: task.id }).eq('id', found.id).is('task_id', null).is('deleted_at', null).select('id');
  if (error) throw error;
  return data.length > 0;
};

/**
 * The photo of the message becomes the task's Before photo. A copy, because chat files can be removed to free space.
 * Resolves to what to tell the person when that failed: the task stands without it.
 */
const copyPhoto = async (req, found, task) => {
  if (!found.file_meta?.type?.startsWith('image/') || !found.file_url || isLegacyUrl(found.file_url)) return null;
  let path = null;
  try {
    const { data: blob, error } = await supabaseAdmin.storage.from(PRIVATE_BUCKET).download(found.file_url);
    if (error) throw error;
    const target = privatePath('proof', req.company.id, task.id, 'chat-photo');
    await storeFiles(req.company, [{ path: target, buffer: Buffer.from(await blob.arrayBuffer()), type: found.file_meta.type }]);
    path = target;
    const { error: writeError } = await supabaseAdmin.from('task_photos').insert({
      company_id: req.company.id, task_id: task.id, kind: 'BEFORE', path, taken_by: found.sender_id,
      taken_at: found.created_at, time_known: false, in_app: false, // when it was sent; nobody knows when it was taken
    });
    if (writeError) throw writeError;
    return null;
  } catch (error) {
    if (path) await dropFiles([path]);
    console.error('Message photo to task:', error.message);
    return error.status === 413 ? 'The photo was not added: your company has no file space left.' : 'The photo could not be added.';
  }
};

/** Everyone who has the chat open sees the mark on the message. */
const showOnMessage = (req, found, task) => {
  req.io?.to(`chat_${found.chat_id}`).emit('message_task', { id: found.id, chat_id: found.chat_id, task_id: task.id });
};

module.exports = { messageForTask, claimMessage, copyPhoto, showOnMessage, TAKEN };
