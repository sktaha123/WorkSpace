import { io } from 'socket.io-client';
import { supabase } from '../lib/supabase';

/** Opens a signed-in live connection that survives expired tokens. Returns the socket and a function that closes it. */
export function openSocket() {
  const socket = io(import.meta.env.VITE_BACKEND_URL || window.location.origin, {
    withCredentials: true,
    transports: ['websocket', 'polling'],
    tryAllTransports: true, // some networks block the first
    // Called on every (re)connect, so a refreshed token is always used.
    auth: (cb) => {
      supabase.auth.getSession()
        .then(({ data }) => cb({ token: data.session?.access_token }))
        .catch(() => cb({}));
    },
  });

  // The server disconnects when a token expires; socket.io does not retry that itself.
  socket.on('disconnect', (reason) => {
    if (reason === 'io server disconnect') socket.connect();
  });

  // A handshake rejected as unauthorized is not retried either: refresh the
  // session, then retry with backoff. Stops once there is no session to refresh.
  let retryDelay = 1000;
  let retryTimer = null;
  let closed = false;
  socket.on('connect', () => { retryDelay = 1000; });
  socket.on('connect_error', async (err) => {
    if (err.message !== 'unauthorized') return; // other errors retry automatically
    const { data } = await supabase.auth.refreshSession();
    if (!data?.session || closed) return;
    retryTimer = setTimeout(() => socket.connect(), retryDelay);
    retryDelay = Math.min(retryDelay * 2, 30000);
  });

  const close = () => {
    closed = true;
    clearTimeout(retryTimer);
    socket.disconnect();
  };
  return { socket, close };
}
