const { supabaseAdmin } = require('../config/supabase');
const { requireChat } = require('../utils/access');
const { isUuid } = require('../utils/input');
const { dropFiles } = require('../utils/company-files');
const { readMentions } = require('../utils/mentions');
const { isManager } = require('../utils/roles');
const { signMessageFiles } = require('../utils/storage');
const { votesOn } = require('../utils/message-cards');
const { hiddenMessages, messageAudience, chatReads, seenBy, canEdit, canDeleteForAll } = require('../utils/chats');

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
    if (own.message.shared_task_id) return refuse(res, 'A shared task cannot be edited here.');
    if (own.message.poll) return refuse(res, 'A poll cannot be edited. Delete it and make a new one.');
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
      message = await change(id, { content: null, mentions: null, file_url: null, file_name: null, file_meta: null, shared_task_id: null, poll: null, reactions: [], deleted_at: new Date().toISOString() });
      req.io?.to(audience).emit('message_changed', message);
      if (own.message.poll) {
        const { error } = await supabaseAdmin.from('poll_votes').delete().eq('message_id', id);
        if (error) console.error('Votes of a deleted poll:', error.message);
      }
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

/** Body: { option: number | null }. One choice for each person; null takes it back. */
exports.vote = async (req, res) => {
  try {
    const found = await findMessage(req, res);
    if (!found) return;
    const { id, chat_id: chatId, poll, deleted_at: deleted } = found.message;
    if (!poll || deleted) return refuse(res, 'This poll is no longer here.');
    const option = req.body.option ?? null;
    if (option !== null && !(Number.isInteger(option) && option >= 0 && option < poll.options.length)) {
      return res.status(400).json({ success: false, message: 'Choose one of the choices.' });
    }
    const { error } = option === null
      ? await supabaseAdmin.from('poll_votes').delete().eq('message_id', id).eq('user_id', req.user.id)
      : await supabaseAdmin.from('poll_votes').upsert({ message_id: id, user_id: req.user.id, option, voted_at: new Date().toISOString() }, { onConflict: 'message_id,user_id' });
    if (error) throw error;
    const votes = (await votesOn([id]))[id];
    req.io?.to(`chat_${chatId}`).emit('poll_votes', { id, chat_id: chatId, votes });
    res.status(200).json({ success: true, votes });
  } catch (error) { failed(res, 'Vote Error', error); }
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

// Pinned messages (docs/chat-plan.md): what everyone should find at once, at the top of the chat.
const MAX_PINS = 10;
const PINNED = 'id, chat_id, sender_id, content, file_url, file_name, file_meta, created_at, pinned_at, pinned_by';

/** In a channel the Owner, admins and managers. In a direct chat both people. */
const mayPin = (req, chat) => chat.type === 'DIRECT' || isManager(req);

const pinnedIn = async (chatId, columns) => {
  const { data, error } = await supabaseAdmin.from('messages').select(columns)
    .eq('chat_id', chatId).is('deleted_at', null).not('pinned_at', 'is', null).order('pinned_at', { ascending: false });
  if (error) throw error;
  return data;
};

/** Newest pin first, without the messages this person deleted for themselves. */
exports.getPins = async (req, res) => {
  try {
    const chat = await requireChat(req, res, req.params.chatId);
    if (!chat) return;
    const [rows, hidden] = await Promise.all([pinnedIn(chat.id, PINNED), hiddenMessages(req.user.id, [chat.id])]);
    const pins = rows.filter((m) => !hidden.has(m.id));
    const ids = [...new Set(pins.flatMap((m) => [m.sender_id, m.pinned_by]).filter(Boolean))];
    const { data: people, error } = ids.length ? await supabaseAdmin.from('profiles').select('id, name, avatar_url').in('id', ids) : { data: [] };
    if (error) throw error;
    const byId = new Map(people.map((p) => [p.id, p]));
    const person = (id) => byId.get(id) || { id, name: 'Team member', avatar_url: null };
    res.status(200).json({
      success: true,
      pins: await signMessageFiles(pins.map((m) => ({ ...m, sender: person(m.sender_id), pinned_by: person(m.pinned_by) }))),
    });
  } catch (error) { failed(res, 'Get Pins Error', error); }
};

/** The chat and message to pin or unpin, or null after sending why not. */
const findToPin = async (req, res) => {
  const found = await findMessage(req, res);
  if (!found) return null;
  if (!mayPin(req, found.chat)) {
    res.status(403).json({ success: false, message: 'Only an Owner, Admin or Manager can pin messages here.' });
    return null;
  }
  return found;
};

const setPin = async (req, { id, chat_id: chatId }, fields) => {
  const { error } = await supabaseAdmin.from('messages').update(fields).eq('id', id);
  if (error) throw error;
  // Only that something changed: each person asks for the list as they may see it.
  req.io?.to(`chat_${chatId}`).emit('chat_pins', { chatId });
};

exports.pinMessage = async (req, res) => {
  try {
    const found = await findToPin(req, res);
    if (!found) return;
    const { chat, message } = found;
    if (message.deleted_at) return refuse(res, 'This message was deleted.');
    if (!message.pinned_at) {
      if ((await pinnedIn(chat.id, 'id')).length >= MAX_PINS) return refuse(res, `This chat has ${MAX_PINS} pinned messages already. Unpin one first.`);
      await setPin(req, message, { pinned_at: new Date().toISOString(), pinned_by: req.user.id });
    }
    res.status(200).json({ success: true });
  } catch (error) { failed(res, 'Pin Message Error', error); }
};

exports.unpinMessage = async (req, res) => {
  try {
    const found = await findToPin(req, res);
    if (!found) return;
    if (found.message.pinned_at) await setPin(req, found.message, { pinned_at: null, pinned_by: null });
    res.status(200).json({ success: true });
  } catch (error) { failed(res, 'Unpin Message Error', error); }
};
