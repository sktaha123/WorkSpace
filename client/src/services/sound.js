import strand from '../assets/strand.mp3';

/** The app's own sound: a strand pulled tight and let go. For news that arrives while the app is open. */
export const soundFile = strand;

const KEY = 'ws_sound';
const PLAYED = 'ws_sound_at';
const APART_MS = 1500; // several at once, or several tabs, sound once

const read = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
const write = (key, value) => { try { localStorage.setItem(key, value); } catch { /* private mode */ } };

export const soundIsOn = () => read(KEY) !== 'off';
export const setSound = (on) => write(KEY, on ? 'on' : 'off');

let context = null;
let buffer = null;

const prepare = () => {
  const Context = window.AudioContext || window.webkitAudioContext;
  if (!Context) return Promise.reject(new Error('No sound here'));
  context ||= new Context();
  buffer ||= fetch(strand)
    .then((res) => { if (!res.ok) throw new Error('Sound not loaded'); return res.arrayBuffer(); })
    .then((data) => new Promise((resolve, reject) => { context.decodeAudioData(data, resolve, reject); }))
    .catch((err) => { buffer = null; throw err; });
  return Promise.all([buffer, context.state === 'running' ? null : context.resume()]);
};

/** Browsers allow sound only after the first tap. Returns the function that stops waiting for it. */
export const readySound = () => {
  const events = ['pointerup', 'keydown'];
  const stop = () => events.forEach((name) => window.removeEventListener(name, onTap));
  function onTap() { stop(); if (soundIsOn()) prepare().catch(() => {}); }
  events.forEach((name) => window.addEventListener(name, onTap));
  return stop;
};

const play = async () => {
  const [decoded] = await prepare();
  const source = context.createBufferSource();
  source.buffer = decoded;
  source.connect(context.destination);
  source.start();
};

/** Plays it now, for someone who asked to hear it. */
export const previewSound = () => play().catch(() => {});

export const playSound = () => {
  // Without a tap yet the browser would hold the sound back and play it later, out of place.
  if (!soundIsOn() || !context) return;
  if (Date.now() - Number(read(PLAYED) || 0) < APART_MS) return;
  write(PLAYED, String(Date.now()));
  play().catch(() => {});
};
