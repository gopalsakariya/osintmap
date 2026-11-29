const CACHE_NAME = 'yuddhniti-enterprise-v3.0.0';
const STATIC_DATA_CACHE = 'yuddhniti-static-datasets-v3';

const CORE_ASSETS = [
  './',
  './index.html',
  './map.html',
  './feed.html',
  './cases.html',
  './alerts.html',
  './analytics.html',
  './graph.html',
  './archive.html',
  './tools.html',
  './settings.html',
  './manifest.json',
  './css/enterprise.css',
  './js/core/db.js',
  './js/core/geocoder.js',
  './js/core/feeds.js',
  './js/core/neuralAI.js',
  './js/core/intelAnalyzer.js',
  './js/core/engine.js',
  './vendor/purify.min.js',
  './vendor/compromise.min.js',
  './vendor/minisearch.min.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k !== CACHE_NAME && k !== STATIC_DATA_CACHE).map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;

  // Cache-First for immutable local datasets & vendor libraries
  if (url.pathname.includes('/data/') || url.pathname.includes('/vendor/')) {
    event.respondWith(
      caches.open(STATIC_DATA_CACHE).then((cache) =>
        cache.match(event.request).then((hit) => hit || fetch(event.request).then((res) => {
          if (res && res.status === 200) cache.put(event.request, res.clone());
          return res;
        }))
      )
    );
    return;
  }

  // Network-First for HTML/CSS/JS so updates stay synchronized
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(event.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(event.request))
  );
});