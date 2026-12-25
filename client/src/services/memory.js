import axios from 'axios';

/**
 * Screens that were open before show at once: their requests are first answered with what they got last time, then asked
 * again. Only a screen that opens may be answered from here (useLoad.js, homeData.js); every later request goes to the
 * server. On phones the copy kept on the device serves too (savedData.js). It lives in this tab, for the signed-in person, and a change made in a company empties what is kept of it.
 */
const KEEP_MS = 30 * 60 * 1000;
const MAX_ENTRIES = 80;
const kept = new Map(); // key -> { body, at }
let changes = 0; // so that an answer asked for before a change is not kept after it
let asking = null;

/** Lets the requests that `ask` starts be answered from memory. `used` on `question` says that one was. */
export const withMemory = (question, ask) => {
  const before = asking;
  asking = question;
  try { return ask(); } finally { asking = before; }
};
/** What the code now running was asked with, to pass on past an `await`. */
export const question = () => asking;
export const forgetMemory = () => { changes += 1; kept.clear(); };

const companyIn = (url) => /^\/companies\/([0-9a-f-]{36})/.exec(url)?.[1];
const forgetCompany = (url) => {
  if (/\/communication\/|^\/push/.test(url)) return;
  const company = companyIn(url) || (url.startsWith('/notifications') ? '/notifications' : null);
  changes += 1;
  for (const key of kept.keys()) if (!company || key.includes(company)) kept.delete(key);
};

/** `API.get` that remembers with which question it was called: the request itself starts a moment later. A function, because axios copies plain objects and `used` would be set on the copy. */
export const askWith = (get) => (url, config) => {
  if (!asking || config?.noSaved) return get(url, config);
  const asked = asking;
  return get(url, { ...config, question: () => asked });
};

/** Wraps axios' network adapter. */
export const remember = (network) => async (config) => {
  if (String(config.method).toLowerCase() !== 'get') {
    const response = await network(config);
    forgetCompany(String(config.url));
    return response;
  }
  if (config.responseType || config.signal || config.noSaved) return network(config);
  const key = `${axios.getUri({ url: config.url, params: config.params })}`;
  const have = kept.get(key);
  const asked = config.question?.();
  if (asked && have && Date.now() - have.at < KEEP_MS && have.at >= (asked.since || 0)) {
    asked.used = true;
    return { data: have.body, status: 200, statusText: 'OK', headers: {}, config, request: null };
  }
  const then = changes;
  try {
    const response = await network(config);
    if (typeof response.data === 'string' && !response.saved && then === changes) {
      kept.delete(key);
      kept.set(key, { body: response.data, at: Date.now() });
      if (kept.size > MAX_ENTRIES) kept.delete(kept.keys().next().value);
    }
    return response;
  } catch (error) {
    if ([401, 403, 404].includes(error.response?.status)) kept.delete(key);
    throw error;
  }
};
