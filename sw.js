/* Fairway Duo service worker: keeps the app itself available offline.
   Scores are kept by the app's own save queue and synced when the connection returns;
   requests to the database are never cached here. Bump VERSION when you publish changes. */
const VERSION = 'fd-v2-2026-12-19';
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'css/app.css',
  'js/store.js', 'js/calc.js', 'js/ui.js', 'js/views.js', 'js/config.js', 'js/backend.js', 'js/auth.js', 'js/past.js', 'js/app.js',
  'vendor/supabase.js', 'data/au-courses.json', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const sameOrigin = url.origin === self.location.origin;
  const fonts = /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
  if (!sameOrigin && !fonts) return;               // database, auth and everything else go straight to the network
  if (req.mode === 'navigate') {                    // pages: network first so updates arrive, cache when offline
    e.respondWith(fetch(req).then(res => { const copy = res.clone(); caches.open(VERSION).then(c => c.put('index.html', copy)); return res; })
      .catch(() => caches.match('index.html')));
    return;
  }
  // app files and fonts: answer from cache, refresh in the background
  e.respondWith(caches.open(VERSION).then(async c => {
    const hit = await c.match(req, { ignoreSearch: sameOrigin });
    const net = fetch(req).then(res => { if (res.ok || res.type === 'opaque') c.put(req, res.clone()); return res; }).catch(() => hit);
    return hit || net;
  }));
});
