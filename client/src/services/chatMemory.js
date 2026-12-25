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
export const forget = (chatId) => { threads.delete(chatId); };
export const forgetAll = () => { owner = null; threads.clear(); previews.clear(); };

// Photos sent from here keep showing the picture on this device instead of downloading it back.
const previews = new Map();
export const sentPreview = (messageId) => previews.get(messageId);
export const setSentPreview = (messageId, url) => { previews.set(messageId, url); };

/**
 * The server's newest messages, plus any that arrived since `askedAt`, when the server was asked. Anything else it left
 * out was deleted. With `keepOlder`, older messages already on the screen stay, as long as nothing is missing in between.
 * Messages that were not sent yet are not here but in services/outbox.js.
 */
export const merge = (shown, fetched, askedAt, keepOlder) => {
  const ids = new Set(fetched.map((m) => m.id));
  const start = keepOlder ? shown.findIndex((m) => ids.has(m.id)) : -1;
  const older = start > 0 && shown[start].id === fetched[0].id ? shown.slice(0, start) : [];
  return [...older, ...fetched, ...shown.filter((m) => !ids.has(m.id) && m._at >= askedAt)];
};

/** Puts a page of older messages before those shown. */
export const prepend = (shown, page) => {
  const ids = new Set(shown.map((m) => m.id));
  return [...page.filter((m) => !ids.has(m.id)), ...shown];
};

/** Adds a message that arrived live, or that the server confirmed. */
export const receive = (shown, message) => (shown.some((m) => m.id === message.id) ? shown : [...shown, { ...message, _at: Date.now() }]);

/** A message was edited, or deleted with a line left in its place. Replies that quote it follow. */
export const amend = (shown, { id, content, mentions, edited_at, deleted_at }) => shown.map((m) => {
  if (m.id === id) return { ...m, content, mentions, edited_at, deleted_at, ...(deleted_at && { file_url: null, file_name: null, file_meta: null, shared_task: null, poll: null, reactions: [] }) };
  if (m.reply?.id !== id) return m;
  return { ...m, reply: deleted_at ? { id, gone: true } : { ...m.reply, text: content } };
});

/** A task that is shared here changed, or was deleted (`now` null). */
export const amendTask = (shown, id, now) => (shown.some((m) => m.shared_task?.id === id)
  ? shown.map((m) => (m.shared_task?.id === id ? { ...m, shared_task: now && { ...m.shared_task, ...now } } : m))
  : shown);

/** A message is gone, for everyone or for this person. */
export const remove = (shown, id) => shown
  .filter((m) => m.id !== id)
  .map((m) => (m.reply?.id === id ? { ...m, reply: { id, gone: true } } : m));

let reading = null;
/** The conversation on the screen, or null. */
export const readingChat = () => reading;
export const setReadingChat = (chatId) => { reading = chatId || null; };
