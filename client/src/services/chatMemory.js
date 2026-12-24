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
export const forgetAll = () => { owner = null; threads.clear(); };

const isLocal = (m) => m._optimistic || m._failed;
const timeOf = (m) => new Date(m.created_at || 0).getTime();

/** The server's messages, plus those only this screen knows: unsent ones, and any that arrived after the server answered. */
export const merge = (shown, fetched) => {
  const ids = new Set(fetched.map((m) => m.id));
  const newest = fetched.length ? timeOf(fetched[fetched.length - 1]) : 0;
  return [...fetched, ...shown.filter((m) => !ids.has(m.id) && (isLocal(m) || timeOf(m) > newest))];
};

/** Adds a message that arrived live. Your own takes the place of the copy shown while it was being sent. */
export const receive = (shown, message, mine) => {
  if (shown.some((m) => m.id === message.id)) return shown;
  const at = mine ? shown.findIndex((m) => m._optimistic && m.content === message.content) : -1;
  return at === -1 ? [...shown, message] : shown.map((m, i) => (i === at ? message : m));
};

/** The server confirmed a message this screen was sending. The live copy may have arrived first. */
export const confirm = (shown, localId, message) => {
  if (shown.some((m) => m.id === message.id)) return shown.filter((m) => m.id !== localId);
  return shown.some((m) => m.id === localId) ? shown.map((m) => (m.id === localId ? message : m)) : [...shown, message];
};
