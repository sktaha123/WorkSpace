import API from './api';

/** Phone alerts (Web Push). Needs the service worker, so it is available in the built app only. */
const OWNER_KEY = 'ws_alerts_for';

const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const isApple = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isInstalled = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

const currentSubscription = async () => {
  if (!supported()) return null;
  const registration = await navigator.serviceWorker.getRegistration();
  return registration ? registration.pushManager.getSubscription() : null;
};
const remember = (userId) => { try { if (userId) localStorage.setItem(OWNER_KEY, userId); else localStorage.removeItem(OWNER_KEY); } catch { /* private mode */ } };
const owner = () => { try { return localStorage.getItem(OWNER_KEY); } catch { return null; } };

const toBytes = (key) => Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

/** { state, key }: 'none' (not offered), 'install' (iPhone, home screen first), 'blocked', 'off' or 'on'. */
export async function alertsState() {
  const { data } = await API.get('/push/key');
  if (!data.key) return { state: 'none' };
  if (!supported()) return { state: isApple() && !isInstalled() ? 'install' : 'none' };
  if (!(await navigator.serviceWorker.getRegistration())) return { state: 'none' };
  if (Notification.permission === 'denied') return { state: 'blocked' };
  return { state: (await currentSubscription()) ? 'on' : 'off', key: data.key };
}

/** Asks for permission and registers this phone. Returns the new state. Must be called from a tap. */
export async function turnOnAlerts(key, userId) {
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return permission === 'denied' ? 'blocked' : 'off';
  const registration = await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(key) });
  try {
    await API.post('/push/subscriptions', subscription.toJSON());
  } catch (err) {
    await subscription.unsubscribe();
    throw err;
  }
  remember(userId);
  return 'on';
}

/** Stops alerts on this phone. Ending the browser's subscription is enough even if the server cannot be told. */
export async function turnOffAlerts() {
  const subscription = await currentSubscription().catch(() => null);
  remember(null);
  if (!subscription) return;
  await Promise.allSettled([
    API.delete('/push/subscriptions', { data: { endpoint: subscription.endpoint }, timeout: 3000 }),
    subscription.unsubscribe(),
  ]);
}

/** True when this device shows alerts for this person, so the app need not sound while it is hidden. */
export const alertsAreOn = (userId) => supported() && Notification.permission === 'granted' && owner() === userId;

/** Takes the alert for a chat off this phone once the chat was read here. */
export async function clearChatAlert(chatId) {
  if (!supported()) return;
  const registration = await navigator.serviceWorker.getRegistration();
  if (!registration) return;
  const shown = await Promise.all(['chat', 'mention'].map((kind) => registration.getNotifications({ tag: `${kind}-${chatId}` })));
  shown.flat().forEach((notification) => notification.close());
}

/** After signing in: alerts someone else switched on here must not keep arriving, and your own are re-registered. */
export async function checkAlerts(userId) {
  const subscription = await currentSubscription();
  if (!subscription) return;
  if (owner() !== userId) await turnOffAlerts();
  else await API.post('/push/subscriptions', subscription.toJSON());
}
