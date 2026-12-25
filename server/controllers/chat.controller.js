const { supabaseAdmin } = require('../config/supabase');
const { requireChat, requireTask, isChatParticipant, areActiveMembers, CHAT_PEOPLE, WHOLE_CHAT } = require('../utils/access');
const { isUuid, isTime } = require('../utils/input');
const { privatePath, signMessageFiles } = require('../utils/storage');
const { storeFiles, dropFiles, answerRefusal } = require('../utils/company-files');
const { lastMessages, addedAt, unreadCounts, unreadChats, mutedChats, markRead, messageAudience, hiddenMessages, chatReads } = require('../utils/chats');
const { withCards, pollOptions } = require('../utils/message-cards');
const { isManager } = require('../utils/roles');
const { alertChat } = require('../utils/chat-alerts');
const { readMentions } = require('../utils/mentions');

// Groups and project chats carry `member_ids`. A direct chat is shown to each side under the OTHER person's name. Setting
// recipient_user_id to the other person keeps the current client matching.
const presentChats = async (chats, me) => {
  const otherId = (c) => (c.initiator_user_id === me ? c.recipient_user_id : c.initiator_user_id);
  const ids = chats.filter((c) => c.type === 'DIRECT').map(otherId).filter(Boolean);
  const { data: profiles } = ids.length
    ? await supabaseAdmin.from('profiles').select('id, name, username, avatar_url').in('id', ids)
    : { data: [] };
  const byId = Object.fromEntries((profiles || []).map((p) => [p.id, p]));
  return chats.map(({ chat_members: members, ...c }) => {
    if (['GROUP', 'PROJECT'].includes(c.type)) return { ...c, recipient: null, member_ids: members.map((m) => m.user_id) };
    if (c.type !== 'DIRECT') return { ...c, recipient: null };
    const other = byId[otherId(c)];
    return {
      ...c,
      recipient_user_id: otherId(c),
      recipient: other || null,
      name: other?.name || other?.username || 'Direct Message',
    };
  });
};

exports.presentChats = presentChats;

exports.getCompanyChats = async (req, res) => {
  try {
    const { data, error } = await supabaseAdmin
      .from('chats')
      .select(WHOLE_CHAT)
      .eq('company_id', req.company.id);
    if (error) throw error;

    // Channels for every member; direct chats and groups only for those in them.
    const mine = data.filter((c) => isChatParticipant(c, req.user.id));
    const ids = mine.map((c) => c.id);
    // The list still opens if its extras fail.
    const extra = (promise) => promise.catch((e) => { console.error('Chat list:', e.message); return null; });
    const [chats, last, unread] = await Promise.all([
      presentChats(mine, req.user.id),
      extra(lastMessages(req.user.id, ids)),
      extra(unreadChats(req.user.id, ids, req.membership.joined_at, addedAt(mine, req.user.id))),
    ]);
    res.status(200).json({
      success: true,
      chats: chats.map((c) => ({ ...c, last_message: last?.[c.id] || null, unread: unread?.counts[c.id] || 0, mentioned: Boolean(unread?.mentions[c.id]) })),
    });
  } catch (error) {
    console.error('Get Chats Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not load chats. Try again.' });
  }
};

// How many messages wait for this person in this company, null when that cannot be stored yet, and the chats they muted.
exports.getUnread = async (req, res) => {
  try {
    const { data, error } = await supabaseAdmin
      .from('chats')
      .select(CHAT_PEOPLE)
      .eq('company_id', req.company.id);
    if (error) throw error;
    const mine = data.filter((c) => isChatParticipant(c, req.user.id));
    const ids = mine.map((c) => c.id);
    const [counts, muted] = await Promise.all([
      unreadCounts(req.user.id, ids, req.membership.joined_at, addedAt(mine, req.user.id)),
      mutedChats(req.user.id, ids).catch((e) => { console.error('Muted chats:', e.message); return {}; }),
    ]);
    res.status(200).json({ success: true, muted, unread: counts && Object.values(counts).reduce((sum, n) => sum + n, 0) });
  } catch (error) {
    console.error('Get Unread Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not count messages. Try again.' });
  }
};

exports.markChatRead = async (req, res) => {
  try {
    const { chatId } = req.params;
    if (!(await requireChat(req, res, chatId))) return;
    const at = await markRead(req.user.id, chatId);
    if (at) req.io?.to(`chat_${chatId}`).emit('chat_read', { chatId, userId: req.user.id, at });
    res.status(200).json({ success: true, saved: Boolean(at) });
  } catch (error) {
    console.error('Mark Chat Read Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not mark the chat as read. Try again.' });
  }
};

const HOUR = 60 * 60 * 1000;
// "Until I turn it back on" is a day nobody will see, so that one comparison covers every case.
const MUTE = { HOURS: () => new Date(Date.now() + 4 * HOUR), DAY: () => new Date(Date.now() + 24 * HOUR), ALWAYS: () => new Date('9999-01-01T00:00:00Z') };

/** Body: { for: 'HOURS' | 'DAY' | 'ALWAYS' | null }. For this person only; null turns alerts back on. */
exports.muteChat = async (req, res) => {
  try {
    const { chatId } = req.params;
    const length = req.body.for ?? null;
    if (length !== null && !Object.hasOwn(MUTE, length)) return res.status(400).json({ success: false, message: 'Choose for how long.' });
    if (!(await requireChat(req, res, chatId))) return;
    const until = length && MUTE[length]().toISOString();
    // A chat never opened has no row yet. A new one counts as read now, and muting is done from inside the chat.
    const { error } = await supabaseAdmin.from('chat_reads')
      .upsert({ user_id: req.user.id, chat_id: chatId, muted_until: until }, { onConflict: 'user_id,chat_id' });
    if (error) throw error;
    req.io?.to(`user_${req.user.id}`).emit('chat_muted', { chatId, until });
    res.status(200).json({ success: true, until });
  } catch (error) {
    console.error('Mute Chat Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not change the alerts. Try again.' });
  }
};

exports.getOrCreateDMChat = async (req, res) => {
  try {
    const me = req.user.id;
    const { targetUserId } = req.body;

    if (!isUuid(targetUserId) || targetUserId === me
        || !(await areActiveMembers(req.company.id, [targetUserId]))) {
      return res.status(400).json({ success: false, message: 'Choose another member of this workspace.' });
    }

    // Both ids are validated UUIDs, so this interpolation cannot inject filter syntax.
    const pair = `and(initiator_user_id.eq.${me},recipient_user_id.eq.${targetUserId}),`
      + `and(initiator_user_id.eq.${targetUserId},recipient_user_id.eq.${me})`;
    const find = () => supabaseAdmin
      .from('chats')
      .select('*')
      .eq('company_id', req.company.id)
      .eq('type', 'DIRECT')
      .or(pair)
      .maybeSingle();

    let { data: chat, error } = await find();
    if (error) throw error;

    let status = 200;
    if (!chat) {
      ({ data: chat, error } = await supabaseAdmin
        .from('chats')
        .insert({
          company_id: req.company.id,
          type: 'DIRECT',
          category: 'DIRECT',
          initiator_user_id: me,
          recipient_user_id: targetUserId,
        })
        .select()
        .single());
      if (error?.code === '23505') {
        // Created concurrently by the other participant.
        ({ data: chat, error } = await find());
      } else {
        status = 201;
      }
      if (error) throw error;
    }

    const [presented] = await presentChats([chat], me);
    res.status(status).json({ success: true, chat: presented });
  } catch (error) {
    console.error('Get/Create DM Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not open DM chat. Try again.' });
  }
};

// What a reply shows of the message it answers.
const QUOTE_LENGTH = 200;
const quote = (target, names) => (!target || target.deleted_at
  ? { id: target?.id || null, gone: true }
  : {
    id: target.id,
    sender_id: target.sender_id,
    name: names[target.sender_id]?.name || names[target.sender_id]?.username || 'Team member',
    text: (target.content || target.file_name || 'Attachment').slice(0, QUOTE_LENGTH),
  });
const QUOTED = 'id, chat_id, sender_id, content, file_name, deleted_at';

const PAGE = 100;
const JUMP = 1000; // the most rows the database gives at once

/** The newest messages, or with ?before=<time of a message> those up to that time. `before` in the answer: where the page before it ends, or null at the start of the conversation.
 * With ?from=<time> as well, everything between the two, to get to a message far back in one go. */
exports.getChatMessages = async (req, res) => {
  try {
    const { chatId } = req.params;
    const { before, from } = req.query || {};
    if ([before, from].some((time) => time !== undefined && !isTime(time))) {
      return res.status(400).json({ success: false, message: 'Not a valid time.' });
    }
    let page = supabaseAdmin.from('messages').select('*').eq('chat_id', chatId);
    // Up to and including: another message may have the very same time. The app has the one it asked from already.
    if (before) page = page.lte('created_at', before);
    const far = Boolean(before && from);
    if (far) page = page.gte('created_at', from);
    const size = far ? JUMP : PAGE;

    // One page, shown oldest first. Read while access is checked, and used only once that passed.
    const [chat, hidden, { data: newest, error }] = await Promise.all([
      requireChat(req, res, chatId),
      isUuid(chatId) ? hiddenMessages(req.user.id, [chatId]) : null,
      page.order('created_at', { ascending: false }).limit(size),
    ]);
    if (!chat) return;

    if (error) throw error;
    const messages = newest.filter((m) => !hidden.has(m.id)).reverse();

    // The messages that were answered, some of them older than the ones above.
    const targets = Object.fromEntries(newest.map((m) => [m.id, m]));
    const older = [...new Set(messages.map((m) => m.reply_to).filter((id) => id && !targets[id]))];
    const [seen, { data: found }] = await Promise.all([
      chatReads(chat),
      older.length ? supabaseAdmin.from('messages').select(QUOTED).eq('chat_id', chatId).in('id', older) : { data: [] },
    ]);
    (found || []).forEach((m) => { targets[m.id] = m; });
    const answered = (m) => (hidden.has(m.reply_to) ? null : targets[m.reply_to]);

    // Fetch sender profiles
    const senderIds = [...new Set([...messages, ...Object.values(targets)].map((m) => m.sender_id).filter(Boolean))];
    let profilesMap = {};
    if (senderIds.length > 0) {
      const { data: profiles } = await supabaseAdmin
        .from('profiles')
        .select('id, name, username, avatar_url')
        .in('id', senderIds);
      profiles?.forEach(p => { profilesMap[p.id] = p; });
    }

    const result = await signMessageFiles((await withCards(messages)).map(m => ({
      ...m,
      reactions: m.reactions || [],
      sender: profilesMap[m.sender_id] || { id: m.sender_id, name: 'User', username: 'user' },
      reply: m.reply_to ? quote(answered(m), profilesMap) : null,
    })));

    res.status(200).json({ success: true, messages: result, seen, before: newest.length === size || (far && newest.length) ? newest.at(-1).created_at : null });
  } catch (error) {
    console.error('Get Messages Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not load messages. Try again.' });
  }
};

const MAX_PREVIEW = 200 * 1024;
const side = (value) => (Number(value) >= 1 && Number(value) <= 20000 ? Math.round(Number(value)) : null);

const MAX_SECONDS = 120;
const MAX_VOICE = 2.5 * 1024 * 1024; // some phones record two minutes larger than asked
const refuseVoice = (message) => Object.assign(new Error(message), { status: 413, code: 'VOICE' });
/** How long it is and how loud it was, as the app measured it: 0 to 9 for each bar it draws. */
const voiceOf = ({ duration, levels }, { size }) => {
  const seconds = Math.round(Number(duration));
  if (!(seconds >= 1 && seconds <= MAX_SECONDS) || size > MAX_VOICE) throw refuseVoice('Voice messages can be up to 2 minutes.');
  return { duration: seconds, ...(/^\d{1,60}$/.test(levels) && { levels }) };
};

/** What a message's row and the storage need for the uploaded file, or null when there is none. */
const attachment = (req, chatId) => {
  const file = req.files?.file?.[0];
  if (!file) return null;
  const image = file.mimetype.startsWith('image/');
  const voice = file.mimetype.startsWith('audio/') ? voiceOf(req.body, file) : null;
  // Browsers send the name as UTF-8, multer reads it as Latin-1.
  const name = image ? 'Photo' : voice ? 'Voice message' : Buffer.from(file.originalname, 'latin1').toString('utf8').slice(0, 255);
  const stored = ({ buffer, mimetype }, as) => ({ path: privatePath('chat', req.company.id, chatId, as), buffer, type: mimetype });
  const files = [stored(file, file.originalname)];
  const small = req.files.preview?.[0];
  if (image && small?.mimetype === 'image/jpeg' && small.size <= MAX_PREVIEW) files.push(stored(small, 'small-preview.jpg'));
  const [width, height] = [side(req.body.width), side(req.body.height)];
  return {
    files,
    row: {
      file_url: files[0].path,
      file_name: name,
      file_meta: { type: file.mimetype, size: file.size, ...voice, ...(image && width && height && { width, height }), ...(files[1] && { preview: files[1].path }) },
    },
  };
};

const withSender = async (req, message, reply) => signMessageFiles([{
  ...(await withCards([message]))[0],
  reactions: message.reactions || [],
  reply,
  sender: {
    id: req.user.id,
    name: req.user.name || req.user.email?.split('@')[0],
    username: req.user.username || 'user',
    avatar_url: req.user.avatar_url || null,
  },
}]).then(([full]) => full);

/** The message being answered, in short. Null when it is gone. */
const findReply = async (id, chatId) => {
  const { data: target } = isUuid(id)
    ? await supabaseAdmin.from('messages').select(QUOTED).eq('id', id).eq('chat_id', chatId).maybeSingle()
    : { data: null };
  if (!target || target.deleted_at) return null;
  const { data: writer } = await supabaseAdmin.from('profiles').select('id, name, username').eq('id', target.sender_id).maybeSingle();
  return quote(target, { [target.sender_id]: writer });
};

/**
 * The app gives each message its id and sends it again when no answer came. Answers with the message that is already
 * stored under that id, without telling everyone again. False when there is none.
 */
const answerRepeat = async (req, res, id, chatId) => {
  const { data: message, error } = await supabaseAdmin.from('messages').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  if (!message) return false;
  if (message.sender_id !== req.user.id || message.chat_id !== chatId) {
    res.status(409).json({ success: false, message: 'This message could not be sent. Write it again.' });
  } else {
    const reply = message.reply_to ? await findReply(message.reply_to, chatId) || { id: message.reply_to, gone: true } : null;
    res.status(200).json({ success: true, message: await withSender(req, message, reply) });
  }
  return true;
};

const DUPLICATE = '23505';

exports.sendMessage = async (req, res) => {
  let stored = [];
  try {
    const { chatId } = req.params;
    const chat = await requireChat(req, res, chatId);
    if (!chat) return;
    const id = isUuid(req.body.id) ? req.body.id.toLowerCase() : null;
    if (id && await answerRepeat(req, res, id, chatId)) return;
    if (chat.type === 'ANNOUNCEMENT' && !isManager(req)) {
      return res.status(403).json({ success: false, message: 'Only the owner, admins and managers can write here.' });
    }

    const poll = req.body.poll ? { options: pollOptions(req.body.poll) } : null;
    if (poll) {
      if (!isManager(req) || chat.type === 'DIRECT') return res.status(403).json({ success: false, message: 'Only the owner, admins and managers can make a poll, in a chat of more than two.' });
      if (!poll.options) return res.status(400).json({ success: false, message: 'A poll needs 2 to 10 different choices.' });
    }

    // A shared task: only one this person can see. Its title is what alerts, replies and the search show.
    const task = req.body.shared_task_id && !poll ? await requireTask(req, res, req.body.shared_task_id) : null;
    if (req.body.shared_task_id && !poll && !task) return;

    const content = task ? task.title : typeof req.body.content === 'string' ? req.body.content.slice(0, 4000) : '';
    if (!content.trim() && !req.files?.file) {
      return res.status(400).json({ success: false, message: 'Message cannot be empty.' });
    }

    let reply = null;
    if (req.body.reply_to) {
      reply = await findReply(req.body.reply_to, chatId);
      if (!reply) return res.status(409).json({ success: false, message: 'The message you are answering was deleted.' });
    }

    const mentions = task ? null : await readMentions(chat, req.user.id, content, req.body.mentions);

    // The attachment goes to the PRIVATE bucket; the message stores only the path.
    // A failed upload fails the request instead of silently dropping the file.
    const attached = task || poll ? null : attachment(req, chatId);
    if (attached) {
      await storeFiles(req.company, attached.files);
      stored = attached.files.map((f) => f.path);
    }

    const [{ data: message, error }, audience] = await Promise.all([
      supabaseAdmin
        .from('messages')
        .insert({
          ...(id && { id }),
          chat_id: chatId,
          sender_id: req.user.id,
          content,
          ...attached?.row,
          reactions: [],
          ...(reply && { reply_to: reply.id }),
          ...(mentions && { mentions }),
          ...(task && { shared_task_id: task.id }),
          ...(poll && { poll }),
        })
        .select()
        .single(),
      messageAudience(chat),
    ]);

    if (error?.code === DUPLICATE && id) { // the same message arrived twice at the same moment
      await dropFiles(stored);
      stored = [];
      if (await answerRepeat(req, res, id, chatId)) return;
    }
    if (error) throw error;
    stored = []; // the message has them now

    // Everyone who receives this is authorised to read the chat, so the
    // signed URL can travel with the broadcast.
    const fullMessage = await withSender(req, message, reply);

    req.io?.to(audience).emit('new_message', fullMessage);
    alertChat(chat, message, fullMessage.sender);
    res.status(201).json({ success: true, message: fullMessage });
  } catch (error) {
    await dropFiles(stored);
    if (answerRefusal(res, error)) return;
    console.error('Send Message Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not send message. Try again.' });
  }
};

exports.toggleMessageReaction = async (req, res) => {
  try {
    const { messageId } = req.params;
    const { emoji } = req.body;

    if (typeof emoji !== 'string' || !emoji || emoji.length > 16) {
      return res.status(400).json({ success: false, message: 'Emoji is required.' });
    }
    if (!isUuid(messageId)) {
      return res.status(404).json({ success: false, message: 'Message not found.' });
    }

    const { data: existingMsg, error: fetchErr } = await supabaseAdmin
      .from('messages')
      .select('id, chat_id, reactions, deleted_at')
      .eq('id', messageId)
      .single();

    if (fetchErr || !existingMsg || existingMsg.deleted_at) {
      return res.status(404).json({ success: false, message: 'Message not found.' });
    }

    // The message must live in a chat this user can access in this company.
    if (!(await requireChat(req, res, existingMsg.chat_id))) return;

    let reactions = Array.isArray(existingMsg.reactions) ? existingMsg.reactions : [];
    const userId = req.user.id;

    // Toggle reaction logic: add if not present, remove if already reacted by user
    const existingIndex = reactions.findIndex(r => r.emoji === emoji && r.userId === userId);
    if (existingIndex > -1) {
      reactions.splice(existingIndex, 1);
    } else {
      reactions.push({ emoji, userId, username: req.user.name || req.user.username || 'User' });
    }

    const { data: updatedMsg, error: updateErr } = await supabaseAdmin
      .from('messages')
      .update({ reactions })
      .eq('id', messageId)
      .select()
      .single();

    if (updateErr) throw updateErr;

    req.io?.to(`chat_${existingMsg.chat_id}`).emit('message_reaction_updated', {
      messageId,
      reactions: updatedMsg.reactions,
    });

    res.status(200).json({ success: true, messageId, reactions: updatedMsg.reactions });
  } catch (error) {
    console.error('Toggle Reaction Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not update reaction. Try again.' });
  }
};
