const { supabaseAdmin } = require('../config/supabase');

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

/** { chatId: unread } for one person, or null when this database cannot store it yet. */
const unreadCounts = async (userId, chatIds, since) => {
  if (chatIds.length === 0) return {};
  const { data: reads, error } = await supabaseAdmin
    .from('chat_reads').select('chat_id, last_read_at').eq('user_id', userId).in('chat_id', chatIds);
  if (isMissingTable(error)) return null;
  if (error) throw error;

  const readAt = Object.fromEntries(reads.map((r) => [r.chat_id, r.last_read_at]));
  const times = chatIds.map((id) => readAt[id] || since);
  let query = supabaseAdmin
    .from('messages').select('chat_id, created_at').in('chat_id', chatIds).neq('sender_id', userId)
    .order('created_at', { ascending: false }).limit(COUNT_LIMIT);
  // Nothing before the oldest read time can be unread.
  if (times.every(Boolean)) query = query.gt('created_at', times.reduce((a, b) => (new Date(a) < new Date(b) ? a : b)));
  const { data: messages, error: messagesError } = await query;
  if (messagesError) throw messagesError;
  return tally(messages, readAt, since);
};

/** { chatId: newest message }. */
const lastMessages = async (chatIds) => {
  if (chatIds.length === 0) return {};
  const { data, error } = await supabaseAdmin
    .from('chats')
    .select('id, messages(content, file_name, sender_id, created_at)')
    .in('id', chatIds)
    .order('created_at', { referencedTable: 'messages', ascending: false })
    .limit(1, { referencedTable: 'messages' });
  if (error) throw error;
  return Object.fromEntries(data.map((c) => [c.id, c.messages?.[0] || null]));
};

/** Remembers that this person has read the chat up to now. False when this database cannot store it yet. */
const markRead = async (userId, chatId) => {
  const { error } = await supabaseAdmin
    .from('chat_reads')
    .upsert({ user_id: userId, chat_id: chatId, last_read_at: new Date().toISOString() }, { onConflict: 'user_id,chat_id' });
  if (isMissingTable(error)) return false;
  if (error) throw error;
  return true;
};

module.exports = { tally, unreadCounts, lastMessages, markRead, isMissingTable };
