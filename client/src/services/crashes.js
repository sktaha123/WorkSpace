// Tells the server that a screen crashed (docs/crash-reports.md). The server keeps no text anyone wrote.
const backendUrl = import.meta.env.VITE_BACKEND_URL;
const MOST = 3; // each time the app is opened
const sent = new Set();

// Not a mistake in our code: no connection, a file of an older version, something the person cancelled.
const EXPECTED = /dynamically imported module|importing a module script|preload CSS|Network ?Error|Failed to fetch|Load failed|ResizeObserver loop|AbortError|aborted/i;

export function reportCrash(error) {
  try {
    if (!import.meta.env.PROD || !navigator.onLine || !error?.message || error.isAxiosError) return;
    const message = `${error.name || 'Error'}: ${error.message}`;
    if (EXPECTED.test(message) || sent.has(message) || sent.size >= MOST) return;
    sent.add(message);
    fetch(`${backendUrl || ''}/api/crashes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: message.slice(0, 1000), stack: String(error.stack || '').slice(0, 8000), page: window.location.pathname }),
      keepalive: true,
    }).catch(() => {});
  } catch { /* a report must never break anything itself */ }
}

/** Mistakes outside of drawing a screen, such as in a click. */
export function watchCrashes() {
  window.addEventListener('error', (event) => reportCrash(event.error));
  window.addEventListener('unhandledrejection', (event) => reportCrash(event.reason));
}
