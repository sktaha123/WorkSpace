const { supabaseAdmin } = require('../config/supabase');
const { areActiveMembers, chatMemberIds } = require('./access');
const { isMentioned } = require('./mentions');
const { messageRooms } = require('../src/socket');

// More unread messages than this are counted as this many. The app shows "99+" long before.
const COUNT_LIMIT = 1000;

// Unread counts need a table that an older database does not have yet (migration 17).
const isMissingTable = (error) => ['42P01', 'PGRST205'].includes(error?.code);

/** How many `messages` in each chat are newer than that chat's last read time. `since` covers chats never opened. */
const tally = (messages, readAt, since) => messages.reduce((counts, m) => {
  const seen = readAt[m.chat_id] || since;
  if (!seen || new Date(m.created_at) > new Date(seen)) counts[m.chat_id] = (counts[m.chat_id] || 0) + 1;
  return counts;
}, {});

/**
 * What waits for one person: { counts: { chatId: unread }, mentions: { chatId: unread that mention them } }. Null when
 * this database cannot store it yet. `since`: when they joined the company; `added`: { chatId: when they joined the group }.
 */
const unreadChats = async (userId, chatIds, since, added = {}) => {
  if (chatIds.length === 0) return { counts: {}, mentions: {} };
  const { data: reads, error } = await supabaseAdmin
    .from('chat_reads').select('chat_id, last_read_at').eq('user_id', userId).in('chat_id', chatIds);
  if (isMissingTable(error)) return null;
  if (error) throw error;

  const readAt = { ...added };
  // What was written in a group before they were added does not wait for them.
  reads.forEach((r) => { if (!(new Date(added[r.chat_id]) > new Date(r.last_read_at))) readAt[r.chat_id] = r.last_read_at; });
  const times = chatIds.map((id) => readAt[id] || since);
  let query = supabaseAdmin
    .from('messages').select('chat_id, created_at, mentions').in('chat_id', chatIds).neq('sender_id', userId)
    .order('created_at', { ascending: false }).limit(COUNT_LIMIT);
  // Nothing before the oldest read time can be unread.
  if (times.every(Boolean)) query = query.gt('created_at', times.reduce((a, b) => (new Date(a) < new Date(b) ? a : b)));
  const { data: messages, error: messagesError } = await query;
  if (messagesError) throw messagesError;
  return {
    counts: tally(messages, readAt, since),
    mentions: tally(messages.filter((m) => isMentioned(m, userId)), readAt, since),
  };
};

/** { chatId: unread } for one person, or null when this database cannot store it yet. */
const unreadCounts = async (...args) => (await unreadChats(...args))?.counts ?? null;

/** { chatId: when this person was added } for the groups among these chats. */
const addedAt = (chats, userId) => Object.fromEntries(chats.flatMap((c) => (c.chat_members || [])
  .filter((m) => m.user_id === userId).map((m) => [c.id, m.added_at])));

// Looked through for one this person did not delete for themselves.
const LAST_LOOKED = 10;

/** { chatId: newest message this person still sees }. */
const lastMessages = async (userId, chatIds) => {
  if (chatIds.length === 0) return {};
  const [{ data, error }, hidden] = await Promise.all([
    supabaseAdmin
      .from('chats')
      .select('id, messages!messages_chat_id_fkey(id, content, file_name, sender_id, created_at, deleted_at)')
      .in('id', chatIds)
      .order('created_at', { referencedTable: 'messages', ascending: false })
      .limit(LAST_LOOKED, { referencedTable: 'messages' }),
    hiddenMessages(userId, chatIds),
  ]);
  if (error) throw error;
  return Object.fromEntries(data.map((c) => [c.id, c.messages?.find((m) => !hidden.has(m.id)) || null]));
};

/** The ids of the messages this person deleted for themselves. */
const hiddenMessages = async (userId, chatIds) => {
  const { data, error } = await supabaseAdmin
    .from('message_hides').select('message_id').eq('user_id', userId).in('chat_id', chatIds);
  if (error) throw error;
  return new Set(data.map((h) => h.message_id));
};

/** The ids of everyone in the chat: those of a direct chat or a group, or the company's active members. */
const chatPeople = async (chat) => {
  const some = chatMemberIds(chat);
  if (some) return some;
  const { data, error } = await supabaseAdmin
    .from('company_members').select('user_id').eq('company_id', chat.company_id).eq('status', 'ACTIVE');
  if (error) throw error;
  return data.map((m) => m.user_id);
};

/**
 * Who has read the chat, and when: { members, reads: [{ user_id, last_read_at }] }. `members` counts everyone in it,
 * the sender of a message included.
 */
const chatReads = async (chat) => {
  const [reads, people] = await Promise.all([
    supabaseAdmin.from('chat_reads').select('user_id, last_read_at').eq('chat_id', chat.id),
    chatPeople(chat),
  ]);
  if (reads.error) throw reads.error;
  const ids = new Set(people);
  return { members: ids.size, reads: reads.data.filter((r) => ids.has(r.user_id)) };
};

/** How many others have seen a message: they read the chat at or after the moment it was sent. */
const seenBy = ({ reads }, message) => reads
  .filter((r) => r.user_id !== message.sender_id && new Date(r.last_read_at) >= new Date(message.created_at)).length;

// The owner's rules (2026-12-24): nobody changes words someone has read, and a message stays once half have seen it.
// In a direct chat of two, one reader is half. The app shows the same rules (client/src/utils/chat.js).
const canEdit = (seen) => seen === 0;
const canDeleteForAll = (seen, members) => seen === 0 || seen * 2 < members;

/** Remembers that this person has read the chat up to now, and returns that time. Null when this database cannot store it yet. */
const markRead = async (userId, chatId) => {
  // Messages are dated by the database. Its clock may run ahead of this one, and the newest message counts as read.
  const { data: newest } = await supabaseAdmin
    .from('messages').select('created_at').eq('chat_id', chatId).order('created_at', { ascending: false }).limit(1).maybeSingle();
  const now = new Date();
  const at = newest && new Date(newest.created_at) > now ? newest.created_at : now.toISOString();
  const { error } = await supabaseAdmin
    .from('chat_reads')
    .upsert({ user_id: userId, chat_id: chatId, last_read_at: at }, { onConflict: 'user_id,chat_id' });
  if (isMissingTable(error)) return null;
  if (error) throw error;
  return at;
};

const isMuted = (read, now = new Date()) => Boolean(read.muted_until) && new Date(read.muted_until) > now;

/** The chats this person muted: { chatId: until }. */
const mutedChats = async (userId, chatIds) => {
  if (!chatIds.length) return {};
  const { data, error } = await supabaseAdmin
    .from('chat_reads').select('chat_id, muted_until').eq('user_id', userId).in('chat_id', chatIds);
  if (error) throw error;
  return Object.fromEntries(data.filter((r) => isMuted(r)).map((r) => [r.chat_id, r.muted_until]));
};

/** The rooms that hear about a message. Someone removed from the company must not keep receiving its direct messages. */
const messageAudience = async (chat) => {
  const bothActive = chat.type !== 'DIRECT'
    || await areActiveMembers(chat.company_id, [chat.initiator_user_id, chat.recipient_user_id])
      .catch((e) => { console.error('Direct message members:', e.message); return false; });
  return bothActive ? messageRooms(chat) : [`chat_${chat.id}`];
};

module.exports = {
  tally, addedAt, unreadChats, unreadCounts, lastMessages, hiddenMessages, markRead, isMuted, mutedChats, isMissingTable, messageAudience, chatPeople, chatReads, seenBy, canEdit, canDeleteForAll,
};
