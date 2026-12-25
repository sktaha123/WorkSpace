// The invite link someone opened before signing in, kept while they sign in with Google or make an account, so that
// they come back to it (docs/join-by-link.md).
const KEY = 'ws_joining';
const KEEP_MS = 24 * 60 * 60 * 1000;

/** { token, company }, or null. */
export const joining = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    return saved && Date.now() - saved.at < KEEP_MS ? saved : null;
  } catch { return null; }
};
export const startJoining = (token, company) => {
  try { localStorage.setItem(KEY, JSON.stringify({ token, company, at: Date.now() })); } catch { /* they can open the link again */ }
};
export const stopJoining = () => { try { localStorage.removeItem(KEY); } catch { /* nothing kept */ } };
