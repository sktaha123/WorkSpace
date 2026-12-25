import { useEffect } from 'react';
import { isSending } from '../services/outbox';

const TRIED_KEY = 'ws:update-tried';
const RETRY_MS = 10 * 60 * 1000;

// A form, typed text or a file being chosen would be lost, and a message being sent would start again.
const busy = () => isSending() || Boolean(document.querySelector('[role="dialog"], input[type="file"], [data-unsent]'))
  || [...document.querySelectorAll('textarea, input:not([type="checkbox"]):not([type="radio"])')].some((field) => field.value);

// A slow connection can open the saved old version again, so the same version is not tried in a loop.
const triedLately = (version) => {
  try {
    const [tried, at] = (sessionStorage.getItem(TRIED_KEY) || '').split(' ');
    if (tried === version && Date.now() - Number(at) < RETRY_MS) return true;
    sessionStorage.setItem(TRIED_KEY, `${version} ${Date.now()}`);
    return false;
  } catch {
    return true;
  }
};

/**
 * An app left open keeps running the version it started with. Coming back to it loads the newest one, and so does the
 * moment a newer one is saved on this phone: on a slow connection the app opens with the old one (src/sw.js).
 */
export default function useAppUpdate() {
  useEffect(() => {
    if (!import.meta.env.PROD) return undefined;
    const check = async (saved) => {
      if (document.hidden) return;
      try {
        const res = await fetch('/version.json', { cache: 'no-store' });
        const { version } = await res.json();
        if (!version || version === import.meta.env.BUILD_VERSION || document.hidden || busy() || (!saved && triedLately(version))) return;
        window.location.reload();
      } catch { /* offline: next time */ }
    };
    const back = () => check(false);
    const saved = () => check(true);
    document.addEventListener('visibilitychange', back);
    navigator.serviceWorker?.addEventListener('controllerchange', saved);
    return () => {
      document.removeEventListener('visibilitychange', back);
      navigator.serviceWorker?.removeEventListener('controllerchange', saved);
    };
  }, []);
}
