/* The app's service worker: opens the app without a connection and shows phone alerts.
   vite.config.js fills in the two constants and writes it to /sw.js. Company data is not kept here
   (see services/savedData.js). */
const VERSION = '__VERSION__';
const FILES = __FILES__;
const APP = `gs-app-${VERSION}`;
const FONTS = 'gs-fonts';
const SLOW_MS = 3000;
const MAX_LINES = 5;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(APP);
    await cache.add(new Request('/', { cache: 'reload' }));
    await cache.addAll(FILES);
    await self.skipWaiting();
  })());
});

// The version before this one stays, for a tab that still runs it.
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = (await caches.keys()).filter((name) => name.startsWith('gs-app-') && name !== APP).sort();
    await Promise.all(names.slice(0, -1).map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

const page = async (request) => {
  const saved = await (await caches.open(APP)).match('/');
  const network = fetch(request);
  if (!saved) return network;
  const slow = new Promise((resolve) => { setTimeout(() => resolve(saved), SLOW_MS); });
  return Promise.race([network.catch(() => saved), slow]);
};

const file = async (request) => (await caches.match(request)) || fetch(request);

const font = async (request) => {
  const cache = await caches.open(FONTS);
  const saved = await cache.match(request);
  if (saved) return saved;
  const response = await fetch(request);
  if (response.ok || response.type === 'opaque') await cache.put(request, response.clone());
  return response;
};

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (request.mode === 'navigate' && url.origin === self.location.origin) event.respondWith(page(request));
  else if (url.origin === self.location.origin && url.pathname.startsWith('/assets/')) event.respondWith(file(request));
  else if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') event.respondWith(font(request));
});

self.addEventListener('push', (event) => {
  let alert = {};
  try { alert = event.data.json(); } catch { /* shown with the defaults below */ }
  event.waitUntil((async () => {
    const { tag } = alert;
    // Messages of one chat are one alert, with the latest lines in it.
    const [shown] = tag ? await self.registration.getNotifications({ tag }) : [];
    const lines = [...(shown?.data?.lines || []), alert.body || ''].slice(-MAX_LINES);
    const count = (shown?.data?.count || 0) + 1;
    // Someone looking at the app hears its own sound instead (services/sound.js).
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const looking = windows.some((client) => client.visibilityState === 'visible');
    await self.registration.showNotification(`${alert.title || 'Goalstrand'}${count > 1 ? ` (${count})` : ''}`, {
      body: lines.join('\n'),
      icon: alert.icon || '/icon-192.png',
      badge: '/badge-96.png',
      timestamp: Date.now(),
      ...(tag && { tag, renotify: true }),
      ...(looking ? { silent: true } : { vibrate: [60, 40, 120] }),
      data: { link: alert.link || '/notifications', companyId: alert.companyId || null, lines, count },
    });
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const { link, companyId } = event.notification.data;
  event.waitUntil((async () => {
    const [open] = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (open) {
      open.postMessage({ type: 'open-alert', link, companyId });
      await open.focus();
      return;
    }
    await self.clients.openWindow(companyId ? `${link}${link.includes('?') ? '&' : '?'}company=${encodeURIComponent(companyId)}` : link);
  })());
});
