import { AuthClient } from '@supabase/auth-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY in client/.env');
}

// Only signing in goes to Supabase from here; the data comes from our own server. So this is its sign-in client alone,
// a third of the whole library, set up as the whole one does it (same stored session, same links).
const { href, hostname } = new URL('auth/v1', `${supabaseUrl.replace(/\/+$/, '')}/`);
export const supabase = {
  auth: new AuthClient({
    url: href,
    headers: { Authorization: `Bearer ${supabaseAnonKey}`, apikey: supabaseAnonKey },
    storageKey: `sb-${hostname.split('.')[0]}-auth-token`,
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    flowType: 'implicit',
  }),
};

const storedKey = () => Object.keys(localStorage).find((name) => /^sb-.+-auth-token$/.test(name));
const storedSession = () => { try { return JSON.parse(localStorage.getItem(storedKey())); } catch { return null; } };
const RENEW_MS = 5000;

/**
 * The signed-in session. An expired one is renewed first, which fails without a connection and hangs on a bad one.
 * The person may still look at what this device kept (services/savedData.js), so then the stored one is used as it is;
 * the server refuses it if it is no longer good.
 */
export async function currentSession() {
  if (!navigator.onLine) return storedSession();
  let timer;
  const tooSlow = new Promise((resolve) => { timer = setTimeout(() => resolve(storedSession()), RENEW_MS); });
  const session = await Promise.race([supabase.auth.getSession().then(({ data }) => data.session), tooSlow]);
  clearTimeout(timer);
  return session;
}

/** Signs out on this device, also when the server cannot be reached to end the session there. */
export async function signOut() {
  const { error } = await supabase.auth.signOut();
  if (error) localStorage.removeItem(storedKey());
}

export default supabase;
