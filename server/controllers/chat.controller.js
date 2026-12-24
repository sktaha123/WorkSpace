const { supabaseAdmin } = require('../config/supabase');
const { requireChat, isChatParticipant, areActiveMembers } = require('../utils/access');
const { isUuid } = require('../utils/input');
const { privatePath, uploadPrivate, signMessageFiles } = require('../utils/storage');
const { messageRooms } = require('../src/socket');
const { lastMessages, unreadCounts, markRead } = require('../utils/chats');

// A direct chat is shown to each side under the OTHER person's name. Setting
// recipient_user_id to the other person keeps the current client matching.
const presentChats = async (chats, me) => {
  const otherId = (c) => (c.initiator_user_id === me ? c.recipient_user_id : c.initiator_user_id);
  const ids = chats.filter((c) => c.type === 'DIRECT').map(otherId).filter(Boolean);
  const { data: profiles } = ids.length
    ? await supabaseAdmin.from('profiles').select('id, name, username, avatar_url').in('id', ids)
    : { data: [] };
  const byId = Object.fromEntries((profiles || []).map((p) => [p.id, p]));
  return chats.map((c) => {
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

exports.getCompanyChats = async (req, res) => {
  try {
    const { data, error } = await supabaseAdmin
      .from('chats')
      .select('*')
      .eq('company_id', req.company.id);
    if (error) throw error;

    // Channels for every member; direct chats only for their two participants.
    const mine = data.filter((c) => isChatParticipant(c, req.user.id));
    const ids = mine.map((c) => c.id);
    // The list still opens if its extras fail.
    const extra = (promise) => promise.catch((e) => { console.error('Chat list:', e.message); return null; });
    const [chats, last, unread] = await Promise.all([
      presentChats(mine, req.user.id),
      extra(lastMessages(ids)),
      extra(unreadCounts(req.user.id, ids, req.membership.joined_at)),
    ]);
    res.status(200).json({
      success: true,
      chats: chats.map((c) => ({ ...c, last_message: last?.[c.id] || null, unread: unread?.[c.id] || 0 })),
    });
  } catch (error) {
    console.error('Get Chats Error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to fetch chats.' });
  }
};

// How many messages wait for this person in this company. Null when that cannot be stored yet.
exports.getUnread = async (req, res) => {
  try {
    const { data, error } = await supabaseAdmin
      .from('chats')
      .select('id, type, initiator_user_id, recipient_user_id')
      .eq('company_id', req.company.id);
    if (error) throw error;
    const ids = data.filter((c) => isChatParticipant(c, req.user.id)).map((c) => c.id);
    const counts = await unreadCounts(req.user.id, ids, req.membership.joined_at);
    res.status(200).json({ success: true, unread: counts && Object.values(counts).reduce((sum, n) => sum + n, 0) });
  } catch (error) {
    console.error('Get Unread Error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to count messages.' });
  }
};

exports.markChatRead = async (req, res) => {
  try {
    const { chatId } = req.params;
    if (!(await requireChat(req, res, chatId))) return;
    res.status(200).json({ success: true, saved: await markRead(req.user.id, chatId) });
  } catch (error) {
    console.error('Mark Chat Read Error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to mark the chat as read.' });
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
    res.status(500).json({ success: false, message: 'Failed to open DM chat.' });
  }
};

exports.getChatMessages = async (req, res) => {
  try {
    const { chatId } = req.params;

    // The newest 100, shown oldest first. Read while access is checked, and used only once that passed.
    const [chat, { data: newest, error }] = await Promise.all([
      requireChat(req, res, chatId),
      supabaseAdmin
        .from('messages')
        .select('*')
        .eq('chat_id', chatId)
        .order('created_at', { ascending: false })
        .limit(100),
    ]);
    if (!chat) return;

    if (error) throw error;
    const messages = newest.reverse();

    // Fetch sender profiles
    const senderIds = [...new Set(messages?.map(m => m.sender_id).filter(Boolean) || [])];
    let profilesMap = {};
    if (senderIds.length > 0) {
      const { data: profiles } = await supabaseAdmin
        .from('profiles')
        .select('id, name, username, avatar_url')
        .in('id', senderIds);
      profiles?.forEach(p => { profilesMap[p.id] = p; });
    }

    const result = await signMessageFiles(messages.map(m => ({
      ...m,
      reactions: m.reactions || [],
      sender: profilesMap[m.sender_id] || { id: m.sender_id, name: 'User', username: 'user' },
    })));

    res.status(200).json({ success: true, messages: result });
  } catch (error) {
    console.error('Get Messages Error:', error.message);
    res.status(500).json({ success: false, message: 'Error fetching messages.' });
  }
};

exports.sendMessage = async (req, res) => {
  try {
    const { chatId } = req.params;
    const chat = await requireChat(req, res, chatId);
    if (!chat) return;

    const content = typeof req.body.content === 'string' ? req.body.content.slice(0, 4000) : '';
    if (!content.trim() && !req.file) {
      return res.status(400).json({ success: false, message: 'Message cannot be empty.' });
    }

    // The attachment goes to the PRIVATE bucket; the message stores only the path.
    // A failed upload fails the request instead of silently dropping the file.
    let fileUrl = null;
    let fileName = null;

    if (req.file) {
      fileUrl = await uploadPrivate(
        privatePath('chat', req.company.id, chatId, req.file.originalname),
        req.file.buffer,
        req.file.mimetype,
      );
      fileName = req.file.originalname;
    }

    const [{ data: message, error }, bothActive] = await Promise.all([
      supabaseAdmin
        .from('messages')
        .insert({
          chat_id: chatId,
          sender_id: req.user.id,
          content,
          file_url: fileUrl,
          file_name: fileName,
          reactions: [],
        })
        .select()
        .single(),
      // Someone removed from the company must not keep receiving its direct messages.
      chat.type !== 'DIRECT' || areActiveMembers(req.company.id, [chat.initiator_user_id, chat.recipient_user_id])
        .catch((e) => { console.error('Direct message members:', e.message); return false; }),
    ]);

    if (error) throw error;

    // Everyone who receives this is authorised to read the chat, so the
    // signed URL can travel with the broadcast.
    const [fullMessage] = await signMessageFiles([{
      ...message,
      reactions: [],
      sender: {
        id: req.user.id,
        name: req.user.name || req.user.email?.split('@')[0],
        username: req.user.username || 'user',
        avatar_url: req.user.avatar_url || null,
      },
    }]);

    req.io?.to(bothActive ? messageRooms(chat) : [`chat_${chatId}`]).emit('new_message', fullMessage);
    res.status(201).json({ success: true, message: fullMessage });
  } catch (error) {
    console.error('Send Message Error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to send message.' });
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
      .select('id, chat_id, reactions')
      .eq('id', messageId)
      .single();

    if (fetchErr || !existingMsg) {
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
    res.status(500).json({ success: false, message: 'Failed to update reaction.' });
  }
};
