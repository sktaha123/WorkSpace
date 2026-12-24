// Conversations opened since the app started, so that opening one again shows it at once. Never written to the device;
// phones also keep the server's last answers there (services/savedData.js).
const MAX = 30;
let owner = null;
const threads = new Map();

const open = (userId) => { if (owner !== userId) { owner = userId; threads.clear(); } };

export const recall = (userId, chatId) => { open(userId); return threads.get(chatId) || null; };
export const remember = (userId, chatId, messages) => {
  open(userId);
  threads.delete(chatId);
  threads.set(chatId, messages);
  if (threads.size > MAX) threads.delete(threads.keys().next().value);
};
export const forgetAll = () => { owner = null; threads.clear(); previews.clear(); };

// Photos sent from here keep showing the picture on this device instead of downloading it back.
const previews = new Map();
export const sentPreview = (messageId) => previews.get(messageId);

const isLocal = (m) => m._optimistic || m._failed;
const arrived = (m, sent) => { if (sent?._preview) previews.set(m.id, sent._preview); return { ...m, _at: Date.now() }; };

/**
 * The server's messages, plus those only this screen knows: unsent ones, and any that arrived since `askedAt`, when the
 * server was asked. Anything else it left out was deleted.
 */
export const merge = (shown, fetched, askedAt) => {
  const ids = new Set(fetched.map((m) => m.id));
  return [...fetched, ...shown.filter((m) => !ids.has(m.id) && (isLocal(m) || m._at >= askedAt))];
};

/** Adds a message that arrived live. Your own takes the place of the copy shown while it was being sent. */
export const receive = (shown, message, mine) => {
  if (shown.some((m) => m.id === message.id)) return shown;
  const at = mine ? shown.findIndex((m) => m._optimistic && m.content === message.content) : -1;
  return at === -1 ? [...shown, arrived(message)] : shown.map((m, i) => (i === at ? arrived(message, m) : m));
};

/** The server confirmed a message this screen was sending. The live copy may have arrived first. */
export const confirm = (shown, localId, message) => {
  if (shown.some((m) => m.id === message.id)) return shown.filter((m) => m.id !== localId);
  return shown.some((m) => m.id === localId) ? shown.map((m) => (m.id === localId ? arrived(message, m) : m)) : [...shown, arrived(message)];
};

/** A message was edited, or deleted with a line left in its place. Replies that quote it follow. */
export const amend = (shown, { id, content, edited_at, deleted_at }) => shown.map((m) => {
  if (m.id === id) return { ...m, content, edited_at, deleted_at, ...(deleted_at && { file_url: null, file_name: null, file_meta: null, reactions: [] }) };
  if (m.reply?.id !== id) return m;
  return { ...m, reply: deleted_at ? { id, gone: true } : { ...m.reply, text: content } };
});

/** A message is gone, for everyone or for this person. */
export const remove = (shown, id) => shown
  .filter((m) => m.id !== id)
  .map((m) => (m.reply?.id === id ? { ...m, reply: { id, gone: true } } : m));

let reading = null;
/** The conversation on the screen, or null. */
export const readingChat = () => reading;
export const setReadingChat = (chatId) => { reading = chatId || null; };
