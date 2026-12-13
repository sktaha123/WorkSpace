// Theme (dark or light) and background effects (aurora and see-through panels) are per-browser
// choices. index.css reads them from data-theme and data-effects on <html>.
import { useSyncExternalStore } from 'react';

const EVENT = 'ws:appearance';

export const getTheme = () => {
  try { return localStorage.getItem('ws_theme') === 'light' ? 'light' : 'dark'; } catch { return 'dark'; }
};

export const getEffects = () => {
  try { return localStorage.getItem('ws_effects') === 'off' ? 'off' : 'on'; } catch { return 'on'; }
};

export function applyTheme(theme = getTheme()) {
  document.documentElement.dataset.theme = theme;
  document.documentElement.dataset.effects = getEffects();
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#0b0c0f' : '#f4f5f7');
}

export function setTheme(theme) {
  try { localStorage.setItem('ws_theme', theme); } catch { /* private mode: lasts for this visit only */ }
  applyTheme(theme);
  window.dispatchEvent(new Event(EVENT));
}

export function setEffects(effects) {
  try { localStorage.setItem('ws_effects', effects); } catch { /* private mode: lasts for this visit only */ }
  document.documentElement.dataset.effects = effects;
  window.dispatchEvent(new Event(EVENT));
}

const subscribe = (callback) => {
  window.addEventListener(EVENT, callback);
  return () => window.removeEventListener(EVENT, callback);
};

export function useTheme() {
  return useSyncExternalStore(subscribe, () => document.documentElement.dataset.theme || 'dark');
}

export function useBackgroundEffects() {
  return useSyncExternalStore(subscribe, () => document.documentElement.dataset.effects || 'on');
}
