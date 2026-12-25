const { supabaseAdmin } = require('../config/supabase');
const { areActiveMembers } = require('./access');
const { chatPeople, isMuted } = require('./chats');
const { isMentioned } = require('./mentions');
const { publicKey, pushTo } = require('./push');

// Someone who has the chat open reads a message within this time, on any device, and needs no alert.
const WAIT_MS = 2000;

const receivers = async (chat, senderId) => {
  const people = await chatPeople(chat);
  // Someone removed from the company must not keep receiving its direct messages.
  if (chat.type === 'DIRECT' && !(await areActiveMembers(chat.company_id, people))) return [];
  return people.filter((id) => id !== senderId);
};

/**
 * Tells the others in the chat about a new message, on the phones where they switched alerts on. Never throws and is
 * not awaited by callers: the message itself has already been sent.
 */
const alertChat = async (chat, message, sender, wait = WAIT_MS) => {
  if (!publicKey()) return;
  try {
    await new Promise((resolve) => { setTimeout(resolve, wait); });
    const [{ data: current, error }, { data: reads, error: readsError }, people] = await Promise.all([
      supabaseAdmin.from('messages').select('content, file_name, deleted_at, mentions').eq('id', message.id).maybeSingle(),
      supabaseAdmin.from('chat_reads').select('user_id, last_read_at, muted_until').eq('chat_id', chat.id),
      receivers(chat, message.sender_id),
    ]);
    if (error || readsError) throw error || readsError;
    if (!current || current.deleted_at) return;
    const seen = new Set(reads.filter((r) => new Date(r.last_read_at) >= new Date(message.created_at)).map((r) => r.user_id));

    const muted = new Set(reads.filter((r) => isMuted(r)).map((r) => r.user_id));

    const text = current.content || current.file_name || 'Attachment';
    const direct = chat.type === 'DIRECT';
    const waiting = people.filter((id) => !seen.has(id));
    const channel = chat.type === 'COMPANY' ? `#${chat.name || 'channel'}` : chat.name;
    const alert = {
      title: direct ? sender.name : channel,
      message: direct ? text : `${sender.name}: ${text}`,
      link: `/chat?chat=${chat.id}`,
      company_id: chat.company_id,
      tag: `chat-${chat.id}`,
      icon: direct ? sender.avatar_url : null,
      urgency: 'high',
    };
    await Promise.all([
      pushTo(waiting.filter((id) => !isMentioned(current, id) && !muted.has(id)), alert),
      // An alert of its own: later messages of the channel do not take its place. It also comes when the chat is muted.
      pushTo(waiting.filter((id) => isMentioned(current, id)), { ...alert, title: `${sender.name} mentioned you in ${channel}`, message: text, tag: `mention-${chat.id}` }),
    ]);
  } catch (err) {
    console.error('Chat alert error:', err.message);
  }
};

module.exports = { alertChat };
