// IlmPath service worker — cache-first static assets, offline fallback to index.
// Bump CACHE_VERSION on every deploy that changes cached files.
const CACHE_VERSION = 'ilmpath-v6';
const CORE = [
  './',
  './index.html',
  './courses.html',
  './practice.html',
  './resources.html',
  './routine.html',
  './dashboard.html',
  './privacy.html',
  './terms.html',
  './style.css',
  './app.js',
  './icon.svg',
  './icon-192.png',
  './icon-512.png',
  './og.png',
  './manifest.webmanifest',
  './lessons.html',
  './course-player.html',
  './courses-data.js',
  './exam.html',
  './exam-center.html',
  './exam-center.js',
  './question-bank.js',
  './login.html',
  './results.html',
  './config.js',
  './auth.js',
  './features.js',
  './drive-notes.js',
  './certificate.html',
  './hand-note.html',
  './study-tools.html',
  './mahfil.html',
  './course.html',
  './owner-popup.js',
  './owner.jpg'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION)
      .then((cache) => cache.addAll(CORE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Never cache API/auth/backend calls — always go to network.
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((cached) => {
      if (cached) {
        // Refresh in the background so the next visit is up to date.
        fetch(req).then((res) => {
          if (res && res.ok) {
            caches.open(CACHE_VERSION).then((cache) => cache.put(req, res.clone()));
          }
        }).catch(() => {});
        return cached;
      }
      return fetch(req).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_VERSION).then((cache) => cache.put(req, copy));
        }
        return res;
      }).catch(() => {
        // Offline and not cached: pages fall back to the cached home page.
        if (req.mode === 'navigate') return caches.match('./index.html');
        return Response.error();
      });
    })
  );
});
