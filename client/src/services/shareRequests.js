import axios, { AxiosError } from 'axios';

/**
 * Keeps equal requests from piling up. Several parts of the app ask again by themselves (a lost connection, saved data
 * on screen), and while the server wakes up none of those requests gets an answer. Of equal requests, one runs and one
 * waits behind it; whoever asks meanwhile gets the answer of the waiting one. That one starts after they asked, so
 * nobody gets an answer older than their question.
 */
const LIMIT_MS = 20000; // a request that takes longer may be lost, so the waiting one starts anyway
const running = new Map();

const start = (key, network, config) => {
  const entry = { next: null };
  running.set(key, entry);
  const request = network(config);
  entry.done = request.catch(() => {}).then(() => { if (running.get(key) === entry) running.delete(key); });
  return request;
};

// axios changes the answer it gets, so everyone needs their own.
const answerFor = (config) => (response) => ({ ...response, config });
const errorFor = (config) => (error) => {
  throw new AxiosError(error.message, error.code, config, error.request, error.response && { ...error.response, config });
};

/** Wraps axios' network adapter. */
export const shareRequests = (network) => (config) => {
  if (String(config.method).toLowerCase() !== 'get' || config.responseType || config.signal || config.timeout) return network(config);
  const key = `${config.headers.Authorization} ${axios.getUri({ url: config.url, params: config.params })}`;
  const current = running.get(key);
  if (!current) return start(key, network, config);
  if (!current.next) {
    let timer;
    const limit = new Promise((resolve) => { timer = setTimeout(resolve, LIMIT_MS); });
    current.next = Promise.race([current.done, limit]).then(() => { clearTimeout(timer); return start(key, network, config); });
  }
  return current.next.then(answerFor(config), errorFor(config));
};
