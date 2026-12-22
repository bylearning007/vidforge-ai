/* VidForge AI — service worker (PWA v1.1)
 * Strategi: navigasi network-first (selalu HTML terbaru, fallback cache saat offline),
 * aset statis cache-first dengan pembaruan di background, panggilan /api/* tidak pernah di-cache.
 */
const CACHE = 'vidforge-v1.1.0';
const SHELL = [
  '/',
  '/index.html',
  '/css/style.css',
  '/js/app.js',
  '/js/engine.js',
  '/js/store.js',
  '/js/templates.js',
  '/manifest.webmanifest',
  '/icon.svg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET') return;
  if (url.pathname.startsWith('/api/')) return; // API selalu jaringan langsung

  const isNavigation = event.request.mode === 'navigate';
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      if (isNavigation) {
        try {
          const fresh = await fetch(event.request);
          cache.put('/index.html', fresh.clone());
          return fresh;
        } catch {
          const cached = await cache.match('/index.html');
          if (cached) return cached;
          throw new Error('Offline dan cache kosong');
        }
      }
      const cached = await cache.match(event.request);
      const network = fetch(event.request)
        .then((response) => {
          if (response && response.ok && url.origin === self.location.origin) {
            cache.put(event.request, response.clone());
          }
          return response;
        })
        .catch(() => cached);
      return cached || network;
    })()
  );
});
