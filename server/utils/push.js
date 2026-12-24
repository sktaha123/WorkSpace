const webpush = require('web-push');
const { supabaseAdmin } = require('../config/supabase');

// The server posts to whatever address a browser registers, so only the browsers' own push services are accepted.
const PUSH_HOSTS = [
  /^fcm\.googleapis\.com$/,
  /^updates\.push\.services\.mozilla\.com$/,
  /^[a-z0-9-]+\.push\.apple\.com$/,
  /^[a-z0-9.-]+\.notify\.windows\.com$/,
];
const KEY = /^[A-Za-z0-9_-]{10,200}={0,2}$/;

/** The parts of a browser's subscription that are stored, or null when it is not one. */
const parseSubscription = (body) => {
  const { endpoint, keys } = body || {};
  if (typeof endpoint !== 'string' || endpoint.length > 1000) return null;
  let url;
  try { url = new URL(endpoint); } catch { return null; }
  if (url.protocol !== 'https:' || url.port || url.username || !PUSH_HOSTS.some((host) => host.test(url.hostname))) return null;
  if (![keys?.p256dh, keys?.auth].every((key) => typeof key === 'string' && KEY.test(key))) return null;
  return { endpoint: url.href, p256dh: keys.p256dh, auth: keys.auth };
};

let configured = null;
/** The public key browsers subscribe with, or null while phone alerts are not set up on this server. */
const publicKey = () => {
  if (configured === null) {
    const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT, CLIENT_URL } = process.env;
    configured = false;
    if (VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY) {
      try {
        webpush.setVapidDetails(VAPID_SUBJECT || CLIENT_URL, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
        configured = true;
      } catch (err) {
        console.error('Phone alerts are off, the VAPID settings are not valid:', err.message);
      }
    }
  }
  return configured ? process.env.VAPID_PUBLIC_KEY : null;
};

/**
 * Shows a stored notification on the phones of the person it is for. Never throws and is not awaited by callers:
 * the notification is already in their inbox.
 */
const pushNotification = async (notification) => {
  if (!notification?.user_id || !publicKey()) return;
  try {
    const { data: devices, error } = await supabaseAdmin
      .from('push_subscriptions').select('id, endpoint, p256dh, auth').eq('user_id', notification.user_id);
    if (error) throw error;
    const payload = JSON.stringify({
      title: notification.title,
      body: String(notification.message || '').slice(0, 180),
      link: notification.link || '/notifications',
      companyId: notification.company_id || null,
    });
    await Promise.all(devices.map(async ({ id, endpoint, p256dh, auth }) => {
      try {
        await webpush.sendNotification({ endpoint, keys: { p256dh, auth } }, payload, { TTL: 24 * 60 * 60, timeout: 10000 });
      } catch (err) {
        // 404 and 410: the person removed the app or took the permission back.
        if ([404, 410].includes(err.statusCode)) await supabaseAdmin.from('push_subscriptions').delete().eq('id', id);
        else console.error('Phone alert not sent:', err.statusCode || err.message);
      }
    }));
  } catch (err) {
    console.error('Phone alerts error:', err.message);
  }
};

module.exports = { parseSubscription, publicKey, pushNotification };
