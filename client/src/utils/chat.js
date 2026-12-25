/** The people other than its sender who have seen a message. `seen`: { members, reads: [{ user_id, last_read_at }] }. */
export const seenBy = (seen, message) => (seen?.reads || [])
  .filter((r) => r.user_id !== message.sender_id && new Date(r.last_read_at) >= new Date(message.created_at))
  .map((r) => r.user_id);

// The server decides (server/utils/chats.js). These show the same rules before anyone taps.
export const canEdit = (count) => count === 0;
export const canDeleteForAll = (count, members) => count === 0 || count * 2 < members;

/** Someone read the chat. */
export const withRead = (seen, userId, at) => ({
  members: seen?.members || 0,
  reads: [...(seen?.reads || []).filter((r) => r.user_id !== userId), { user_id: userId, last_read_at: at }],
});

/** The server's answer, keeping any later time that came live while it was on its way. */
export const mergeReads = (known, fetched) => ({
  members: fetched.members,
  reads: fetched.reads.map((r) => {
    const live = known?.reads.find((k) => k.user_id === r.user_id);
    return live && new Date(live.last_read_at) > new Date(r.last_read_at) ? live : r;
  }).concat((known?.reads || []).filter((k) => !fetched.reads.some((r) => r.user_id === k.user_id))),
});

/**
 * A conversation with this person's unsent messages. What is still on its way comes last, because that is when it will
 * arrive. A refused message stays where it was written.
 */
export const withUnsent = (arrived, unsent) => {
  const list = [...arrived];
  for (const m of unsent) {
    if (arrived.some((a) => a.id === m.id)) continue;
    let at = list.length;
    if (m._unsent === 'failed') while (at > 0 && new Date(list[at - 1].created_at) > new Date(m.created_at)) at -= 1;
    list.splice(at, 0, m);
  }
  return list;
};

/** The id of the first message of someone else that `me` had not read, leaving out those in `known`. */
export const firstNew = (messages, me, seen, known) => {
  const read = seen?.reads.find((r) => r.user_id === me)?.last_read_at;
  if (!read) return null;
  return messages.find((m) => m.sender_id !== me && !known.has(m.id) && new Date(m.created_at) > new Date(read))?.id || null;
};

export const messageText = (m) => (m.deleted_at ? 'This message was deleted' : m.content || m.file_name || 'Attachment');

export const messageTime = (m) => (m.created_at ? new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '');

/** When something was sent, as short as it can be. */
export const shortTime = (value) => {
  const date = new Date(value);
  const now = new Date();
  if (date.toDateString() === now.toDateString()) return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const days = (now - date) / 86400000;
  return date.toLocaleDateString(undefined, days < 6 ? { weekday: 'short' } : { day: 'numeric', month: 'short' });
};
