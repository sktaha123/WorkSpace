// Appearance is a per-browser choice: theme (dark or light) and accent colour.
// index.css reads them from data-theme and data-accent on <html>.
import { useSyncExternalStore } from 'react';

export const ACCENTS = [
  { key: 'cobalt', label: 'Cobalt', swatch: '#2f62f5' },
  { key: 'ember', label: 'Ember', swatch: '#d9480f' },
  { key: 'rose', label: 'Rose', swatch: '#d81b60' },
];

const EVENT = 'ws:appearance';
const read = (key, fallback) => {
  try { return localStorage.getItem(key) || fallback; } catch { return fallback; }
};

export const getTheme = () => (read('ws_theme', 'dark') === 'light' ? 'light' : 'dark');
export const getAccent = () => {
  const saved = read('ws_accent', 'cobalt');
  return ACCENTS.some((a) => a.key === saved) ? saved : 'cobalt';
};

export function applyAppearance() {
  const root = document.documentElement;
  root.dataset.theme = getTheme();
  root.dataset.accent = getAccent();
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', getTheme() === 'dark' ? '#0b0c0f' : '#f4f5f7');
}

export function setAppearance({ theme, accent }) {
  try {
    if (theme) localStorage.setItem('ws_theme', theme);
    if (accent) localStorage.setItem('ws_accent', accent);
  } catch { /* private mode: the choice lasts for this visit only */ }
  applyAppearance();
  if (theme) document.documentElement.dataset.theme = theme;
  if (accent) document.documentElement.dataset.accent = accent;
  window.dispatchEvent(new Event(EVENT));
}

const subscribe = (callback) => {
  window.addEventListener(EVENT, callback);
  return () => window.removeEventListener(EVENT, callback);
};

export function useAppearance() {
  const theme = useSyncExternalStore(subscribe, () => document.documentElement.dataset.theme || 'dark');
  const accent = useSyncExternalStore(subscribe, () => document.documentElement.dataset.accent || 'cobalt');
  return { theme, accent };
}
