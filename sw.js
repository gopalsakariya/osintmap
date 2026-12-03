/* ==========================================================================
   YUDDHNITI ENTERPRISE OSINT — SERVICE WORKER (v5.2 ANDROID NATIVE PWA)
   - Network-First for App Shell HTML/CSS/JS (instant updates + offline fallback)
   - Cache-First for static ./vendor/, ./assets/, and ./data/ bundles
   - Never caches live Cloudflare Worker / external OSINT API traffic
   ========================================================================== */

const CACHE_NAME = 'yuddhniti-ent-v5.2-android';

const CORE_ASSETS = [
  './',
  './index.html',
  './map.html',
  './feed.html',
  './cases.html',
  './alerts.html',
  './archive.html',
  './analytics.html',
  './graph.html',
  './tools.html',
  './settings.html',
  './wall.html',
  './manifest.json',
  './css/enterprise.css',
  './css/mobile-native.css',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/icon-maskable-512.png',
  './js/core/db.js',
  './js/core/aiCache.js',
  './js/core/themeEngine.js',
  './js/core/mobileShell.js',
  './js/core/feeds.js',
  './js/core/tacticalTools.js',
  './js/core/intelAnalyzer.js',
  './js/core/engine.js'
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.allSettled(CORE_ASSETS.map((url) => cache.add(url)))
    )
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Cache-first for heavy static vendor libraries, icons & local GeoJSON/JSON data
  const isStaticBundle =
    url.pathname.includes('/vendor/') ||
    url.pathname.includes('/assets/') ||
    url.pathname.includes('/data/');

  if (isStaticBundle) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy));
          }
          return res;
        });
      })
    );
    return;
  }

  // Network-first for HTML, CSS, and JS app modules
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req).then((hit) => hit || caches.match('./index.html')))
  );
});