import axios from 'axios';
import { announceChange } from '../hooks/useLive';
import { forgetMemory } from './memory';
import { forgetAll } from './chatMemory';

/**
 * Phones: keeps the last answer of each screen's requests on the device, and shows it when the connection is gone or
 * the server is still waking up. The real answer follows by itself. Everything is kept per person and removed on
 * sign-out. A request made with `{ noSaved: true }` always waits for the server; forms use it, so that nobody edits
 * and saves old values.
 */
const PREFIX = 'gs-data-';
const MAX_ENTRIES = 150;
const AWAKE_MS = 60000; // a server that answered this recently is not asleep
const OPEN_MS = 3 * 86400000; // a screen that opens may show a copy this old until the current data is there
const WAIT_AWAKE_MS = 10000;
const WAIT_MS = 1500;
const RETRY_MS = 15000;
const SAVED = /^\/(auth\/profile|notifications|companies\/[^/]+(\/(tasks|projects|customers|services|okrs|departments|attendance|dashboard|communication)(\/.*)?)?)$/;

const phone = typeof window === 'undefined' ? null : window.matchMedia('(max-width: 1023.98px)');
let lastAnswer = 0;
let pending = 0;
let signedOut = 0; // goes up on sign-out, so an answer still on its way is not stored afterwards
let since = null; // when the data on screen was saved, or null while it is current
let retry = null;
const listeners = new Set();

export const savedSince = () => since;
export const subscribeSaved = (listener) => { listeners.add(listener); return () => listeners.delete(listener); };

const setSince = (time) => {
  if (since === time) return;
  since = time;
  clearInterval(retry);
  if (time) retry = setInterval(() => { if (!document.hidden) announceChange(); }, RETRY_MS);
  listeners.forEach((listener) => listener());
};

// The signed-in person, read from the token the request carries.
const ownerOf = (config) => {
  try {
    const token = String(config.headers.Authorization).split(' ')[1];
    return JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).sub || null;
  } catch { return null; }
};

const placeFor = (config) => {
  if (!phone?.matches || !('caches' in window) || config.responseType || !SAVED.test(String(config.url).split('?')[0])) return null;
  const owner = ownerOf(config);
  return owner && { store: PREFIX + owner, key: `/saved${axios.getUri({ url: config.url, params: config.params })}` };
};

const read = async ({ store, key }) => {
  try {
    const hit = await (await caches.open(store)).match(key);
    return hit ? { body: await hit.text(), time: Number(hit.headers.get('x-saved-at')) } : null;
  } catch { return null; }
};
const write = async ({ store, key }, body, session) => {
  try {
    const cache = await caches.open(store);
    await cache.put(key, new Response(body, { headers: { 'x-saved-at': String(Date.now()) } }));
    const keys = await cache.keys();
    await Promise.all(keys.slice(0, Math.max(0, keys.length - MAX_ENTRIES)).map((old) => cache.delete(old)));
    if (session !== signedOut) await caches.delete(store);
  } catch { /* storage full or blocked: the app works without it */ }
};
const forget = async ({ store, key }) => { try { await (await caches.open(store)).delete(key); } catch { /* nothing kept */ } };

/** Removes everything kept on this device. Called on sign-out. */
export async function clearSaved() {
  signedOut += 1;
  setSince(null);
  forgetAll();
  forgetMemory();
  if (!('caches' in window)) return;
  try {
    await Promise.all((await caches.keys()).filter((name) => name.startsWith(PREFIX)).map((name) => caches.delete(name)));
  } catch { /* nothing kept */ }
}

// No answer, or a gateway saying the server behind it is not up. Other answers are real ones.
const unreachable = (error) => !error.response || [502, 503, 504].includes(error.response.status);

const answered = () => {
  lastAnswer = Date.now();
  if (!since) return;
  // Back again: whatever is on screen came from the device, so fetch it properly.
  setSince(null);
  announceChange();
};

if (phone) window.addEventListener('online', () => { if (since) announceChange(); });

/** What this phone kept of a request, or null. For showing it at once while the same request is on its way. */
export async function peekSaved(userId, url) {
  if (!phone?.matches || !('caches' in window)) return null;
  const saved = await read({ store: PREFIX + userId, key: `/saved${url}` });
  try { return saved && JSON.parse(saved.body); } catch { return null; }
}

/** Wraps axios' network adapter. */
export const withSavedData = (network) => async (config) => {
  if (String(config.method).toLowerCase() !== 'get') {
    const response = await network(config);
    lastAnswer = Date.now();
    return response;
  }
  pending += 1;
  try {
    const place = placeFor(config);
    if (!place) return await network(config);

    const answer = (body) => ({ data: body, status: 200, statusText: 'OK', headers: {}, config, request: null, saved: true });
    const question = config.question?.(); // the screen is opening and asks again right after (services/memory.js)
    if (question && !question.since) {
      const saved = await read(place);
      if (saved && Date.now() - saved.time < OPEN_MS) {
        question.used = true;
        return answer(saved.body);
      }
    }

    const session = signedOut;
    const request = network(config).then((response) => {
      answered();
      if (typeof response.data === 'string' && session === signedOut) write(place, response.data, session);
      return response;
    }, (error) => {
      if (!unreachable(error)) {
        answered();
        if ([401, 403, 404].includes(error.response.status)) forget(place);
      }
      throw error;
    });
    if (config.noSaved) return await request;

    const wait = Date.now() - lastAnswer < AWAKE_MS ? WAIT_AWAKE_MS : WAIT_MS;
    let timer;
    const first = await Promise.race([
      request.then((response) => ({ response }), (error) => ({ error })),
      new Promise((resolve) => { timer = setTimeout(() => resolve({}), wait); }),
    ]);
    clearTimeout(timer);
    if (first.response) return first.response;
    if (first.error && !unreachable(first.error)) throw first.error;

    const saved = await read(place);
    if (!saved || session !== signedOut) return await request;
    request.catch(() => {}); // still running; answered() takes it from here
    setSince(since ? Math.min(since, saved.time) : saved.time);
    return answer(saved.body);
  } finally {
    pending -= 1;
  }
};

/** Resolves once no screen is waiting for data any more. */
export async function whenLoaded(maxMs = 10000) {
  const end = Date.now() + maxMs;
  while (pending > 0 && Date.now() < end) await new Promise((resolve) => setTimeout(resolve, 100));
}
