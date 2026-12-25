import toast from 'react-hot-toast';
import API from './api';

/**
 * Messages that have not reached the server yet. They are kept on the device, photos and files included, so they
 * survive a lost connection and a closed app, and are sent in the order they were written as soon as that is possible.
 * Each has its final id from the start, so sending one again never makes a second copy.
 *
 * An item: { id, seq, userId, companyId, chatId, content, reply, file, createdAt, failed, reason, tried }.
 * `task`: the one it shares, for `content` its title.
 * `poll`: { options } when `content` is a question.
 * `file`: { file, preview, photo, width, height }, or for a voice message { file, duration, levels }.
 */
const DB = 'goalstrand-outbox';
const STORE = 'messages';
const RETRY_MS = [2000, 4000, 8000, 15000, 30000];
const TEXT_TIMEOUT_MS = 60000; // a sleeping server needs most of this
const FILE_TIMEOUT_MS = 180000;
const SERVER_ERRORS = 5; // a message the server keeps failing on must not hold up the others for ever

let owner = null;
let items = [];
let busy = false;
let timer = null;
let misses = 0;
let underway = null; // stops the request that is running
const listeners = new Set();
const onSent = new Set();

/* ── On the device ── */
let database = null;
const openDatabase = () => {
  database ||= new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return database;
};
const stored = async (mode, action) => {
  try {
    const db = await openDatabase();
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE, mode);
      const request = action(transaction.objectStore(STORE));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } catch (err) {
    console.warn('Unsent messages are only kept while the app is open:', err?.message);
    return null;
  }
};
const save = (item) => stored('readwrite', (store) => store.put(item));
const erase = (id) => stored('readwrite', (store) => store.delete(id));

/* ── The list ── */
const show = (next) => { items = next; listeners.forEach((listener) => listener()); };
const update = (id, fields) => {
  show(items.map((item) => (item.id === id ? { ...item, ...fields } : item)));
  const item = items.find((i) => i.id === id);
  if (item) save(item);
};

export const subscribe = (listener) => { listeners.add(listener); return () => listeners.delete(listener); };
export const unsent = () => items;
/** Messages on their way: the app must not restart itself now. */
export const isSending = () => items.some((item) => !item.failed);
/** `listener(item, message)` hears about every message that reached the server. */
export const listenSent = (listener) => { onSent.add(listener); return () => onSent.delete(listener); };

/** Takes a message off the list: it arrived, or the person gave it up. */
export const drop = (id) => {
  if (!items.some((item) => item.id === id)) return;
  show(items.filter((item) => item.id !== id));
  erase(id);
};

/* ── Sending ── */
const send = async ({ id, companyId, chatId, content, reply, mentions, file, task, poll }) => {
  const fields = { id, content, reply_to: reply?.id, mentions: mentions?.map((m) => m.id).join(',') || undefined, shared_task_id: task?.id, poll: poll?.options };
  let body = fields;
  if (file) {
    body = new FormData();
    Object.entries({ ...fields, width: file.width, height: file.height, duration: file.duration, levels: file.levels, file: file.file, preview: file.preview })
      .forEach(([key, value]) => { if (value) body.append(key, value); });
  }
  const url = `/companies/${companyId}/communication/chats/${chatId}/messages`;
  underway = new AbortController();
  const { data } = await API.post(url, body, { timeout: file ? FILE_TIMEOUT_MS : TEXT_TIMEOUT_MS, signal: underway.signal });
  return data.message;
};

// The connection, a server that is starting, a busy moment or an expired sign-in: the same message can go later.
const isTemporary = (status) => !status || [401, 408, 429, 502, 503, 504].includes(status);

const later = () => {
  clearTimeout(timer);
  timer = setTimeout(flush, RETRY_MS[Math.min(misses, RETRY_MS.length - 1)]);
  misses += 1;
};

/** Sends what is waiting, oldest first. */
export async function flush() {
  if (busy) return;
  busy = true;
  clearTimeout(timer);
  try {
    for (;;) {
      const item = items.find((i) => !i.failed);
      if (!item) { misses = 0; return; }
      try {
        const message = await send(item);
        misses = 0;
        if (item.userId === owner) onSent.forEach((listener) => listener(item, message));
        drop(item.id);
      } catch (err) {
        const status = err.response?.status;
        const errors = (item.errors || 0) + (status === 500 ? 1 : 0);
        if (isTemporary(status) || (status === 500 && errors < SERVER_ERRORS)) {
          update(item.id, { errors });
          items.filter((i) => !i.failed && !i.tried).forEach((i) => update(i.id, { tried: true })); // those behind it wait too
          later();
          return;
        }
        const reason = err.response.data?.message || 'This message could not be sent.';
        update(item.id, { failed: true, tried: true, reason });
        toast.error(reason);
      }
    }
  } finally {
    busy = false;
  }
}

const newId = () => {
  if (crypto.randomUUID) return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const hex = [...b].map((n) => n.toString(16).padStart(2, '0')).join('');
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-');
};

/** Sends a message now, or as soon as there is a connection. */
export const post = (message) => {
  const item = { ...message, id: newId(), userId: owner, seq: Math.max(Date.now(), (items.at(-1)?.seq || 0) + 1), createdAt: new Date().toISOString() };
  show([...items, item]);
  save(item);
  misses = 0;
  flush();
};

/** Tries a refused message again. */
export const retry = (id) => { update(id, { failed: false, reason: null, errors: 0 }); misses = 0; flush(); };

/** Loads what this person left unsent on this device, and keeps trying while the app is open. */
export function startOutbox(userId) {
  let stopped = false;
  if (owner !== userId) { owner = userId; show([]); }
  stored('readonly', (store) => store.getAll()).then((kept) => {
    if (stopped || owner !== userId) return;
    const known = new Set(items.map((item) => item.id));
    const back = (kept || []).filter((item) => item.userId === userId && !known.has(item.id));
    if (back.length) show([...back, ...items].sort((a, b) => a.seq - b.seq));
    flush();
  });
  const now = () => { if (!document.hidden) { misses = 0; flush(); } };
  // A request from before the connection dropped may never answer. Sending it again is safe.
  const online = () => { underway?.abort(); now(); };
  window.addEventListener('online', online);
  document.addEventListener('visibilitychange', now);
  return () => { stopped = true; clearTimeout(timer); window.removeEventListener('online', online); document.removeEventListener('visibilitychange', now); };
}

/** Signing out removes unsent messages from the device. */
export const clearOutbox = async () => { clearTimeout(timer); owner = null; show([]); await stored('readwrite', (store) => store.clear()); };
