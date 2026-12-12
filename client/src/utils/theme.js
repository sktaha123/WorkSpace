// Theme (dark or light) is a per-browser choice. index.css reads it from data-theme on <html>.
import { useSyncExternalStore } from 'react';

const EVENT = 'ws:appearance';

export const getTheme = () => {
  try { return localStorage.getItem('ws_theme') === 'light' ? 'light' : 'dark'; } catch { return 'dark'; }
};

export function applyTheme(theme = getTheme()) {
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#0b0c0f' : '#f4f5f7');
}

export function setTheme(theme) {
  try { localStorage.setItem('ws_theme', theme); } catch { /* private mode: lasts for this visit only */ }
  applyTheme(theme);
  window.dispatchEvent(new Event(EVENT));
}

const subscribe = (callback) => {
  window.addEventListener(EVENT, callback);
  return () => window.removeEventListener(EVENT, callback);
};

export function useTheme() {
  return useSyncExternalStore(subscribe, () => document.documentElement.dataset.theme || 'dark');
}
