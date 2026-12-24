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

export const messageText = (m) => (m.deleted_at ? 'This message was deleted' : m.content || m.file_name || 'Attachment');

export const messageTime = (m) => (m.created_at ? new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '');
