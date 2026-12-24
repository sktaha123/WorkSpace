const { supabaseAdmin } = require('../config/supabase');
const { requireChat } = require('../utils/access');
const { isUuid } = require('../utils/input');
const { dropFiles } = require('../utils/company-files');
const { readMentions } = require('../utils/mentions');
const { messageAudience, chatReads, seenBy, canEdit, canDeleteForAll } = require('../utils/chats');

const failed = (res, what, error) => {
  console.error(`${what}:`, error.message);
  res.status(500).json({ success: false, message: 'Something went wrong. Try again.' });
};

/** { chat, message } when this person may read the message, or sends the error response and returns null. */
const findMessage = async (req, res) => {
  const { messageId } = req.params;
  const missing = () => { res.status(404).json({ success: false, message: 'Message not found.' }); return null; };
  if (!isUuid(messageId)) return missing();
  const { data: message, error } = await supabaseAdmin.from('messages').select('*').eq('id', messageId).maybeSingle();
  if (error) throw error;
  if (!message) return missing();
  const chat = await requireChat(req, res, message.chat_id);
  return chat && { chat, message };
};

/** The same for a message this person wrote and has not deleted, with how many others have seen it. */
const findOwn = async (req, res) => {
  const found = await findMessage(req, res);
  if (!found) return null;
  const { chat, message } = found;
  if (message.sender_id !== req.user.id || message.deleted_at) {
    res.status(403).json({ success: false, message: 'You can only change your own messages.' });
    return null;
  }
  const reads = await chatReads(chat);
  return { chat, message, seen: seenBy(reads, message), members: reads.members };
};

const refuse = (res, message) => res.status(409).json({ success: false, message });

const change = async (id, fields) => {
  const { data, error } = await supabaseAdmin.from('messages').update(fields).eq('id', id).select().single();
  if (error) throw error;
  return { id: data.id, chat_id: data.chat_id, content: data.content, mentions: data.mentions, edited_at: data.edited_at, deleted_at: data.deleted_at };
};

exports.editMessage = async (req, res) => {
  try {
    const content = typeof req.body.content === 'string' ? req.body.content.slice(0, 4000) : '';
    if (!content.trim()) return res.status(400).json({ success: false, message: 'Message cannot be empty.' });
    const own = await findOwn(req, res);
    if (!own) return;
    if (!canEdit(own.seen)) return refuse(res, 'Someone has seen this message, so it can no longer be edited.');

    const message = content === own.message.content
      ? { id: own.message.id, chat_id: own.chat.id, content, mentions: own.message.mentions, edited_at: own.message.edited_at, deleted_at: null }
      : await change(own.message.id, { content, mentions: await readMentions(own.chat, req.user.id, content, req.body.mentions), edited_at: new Date().toISOString() });
    req.io?.to(await messageAudience(own.chat)).emit('message_changed', message);
    res.status(200).json({ success: true, message });
  } catch (error) { failed(res, 'Edit Message Error', error); }
};

/** For everyone. Nobody saw it: it is gone. A few did: a line stays in its place. */
exports.deleteMessage = async (req, res) => {
  try {
    const own = await findOwn(req, res);
    if (!own) return;
    if (!canDeleteForAll(own.seen, own.members)) {
      return refuse(res, own.chat.type === 'DIRECT'
        ? 'They have seen this message, so it can only be deleted for you.'
        : 'Half of the members have seen this message, so it can only be deleted for you.');
    }

    const { id, chat_id: chatId, file_url: file, file_meta: meta } = own.message;
    const audience = await messageAudience(own.chat);
    let message = null;
    if (own.seen) {
      message = await change(id, { content: null, mentions: null, file_url: null, file_name: null, file_meta: null, reactions: [], deleted_at: new Date().toISOString() });
      req.io?.to(audience).emit('message_changed', message);
    } else {
      const { error } = await supabaseAdmin.from('messages').delete().eq('id', id);
      if (error) throw error;
      req.io?.to(audience).emit('message_removed', { id, chat_id: chatId });
    }
    // The message is gone either way; a file that could not be removed is only logged.
    await dropFiles([file, meta?.preview]);
    res.status(200).json({ success: true, message });
  } catch (error) { failed(res, 'Delete Message Error', error); }
};

/** For this person only. */
exports.hideMessage = async (req, res) => {
  try {
    const found = await findMessage(req, res);
    if (!found) return;
    const { id, chat_id: chatId } = found.message;
    const { error } = await supabaseAdmin
      .from('message_hides')
      .upsert({ user_id: req.user.id, message_id: id, chat_id: chatId }, { onConflict: 'user_id,message_id' });
    if (error) throw error;
    req.io?.to(`user_${req.user.id}`).emit('message_removed', { id, chat_id: chatId });
    res.status(200).json({ success: true });
  } catch (error) { failed(res, 'Hide Message Error', error); }
};
