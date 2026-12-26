// IlmPath service worker — network-first pages/data, cache-first static assets,
// offline fallback to index. Bump CACHE_VERSION on every deploy that changes cached files.
// v9 (2026-12-16): returning visitors were stuck on an old cached version
// (47 courses/64 MCQ) because background refresh was not kept alive with
// waitUntil and cache keys kept query strings. Pages and data files are now
// network-first when online; cache is only the offline fallback.
const CACHE_VERSION = 'ilmpath-v37'; // v37 (2026-12-26): Ultimate Exam course added (29 board-solve classes), courses 106→107. // v36 (2026-12-26): question bank 176→184. // v35 (2026-12-25): question bank 168→176. // v30 (2026-12-21): question bank 136→144. // v29 (2026-12-21): ICT ch3 + English passage courses. // v28 (2026-12-20): question bank 128→136. // v27 (2026-12-19): question bank 120→128. // v26 (2026-12-19): courses 100→103. // v25 (2026-12-18): question bank 112→120. // v23 (2026-12-17): course 55 HTML5 added, force cache refresh // v19 (2026-12-16): Siddique Mohsin Patwary pinned first in English + dashboard card; network-first unchanged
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
  './icon-maskable-512.png',
  './og.png',
  './manifest.webmanifest',
  './lessons.html',
  './course-player.html',
  './courses-data.js?v=55',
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
  './study-room.html',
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

  // Cache under a query-free key so ?v=... requests update the same entry
  // that ignoreSearch matching reads back.
  const cacheKey = url.origin + url.pathname;
  const putInCache = (res) => {
    if (res && res.ok) {
      const copy = res.clone();
      return caches.open(CACHE_VERSION).then((cache) => cache.put(cacheKey, copy));
    }
    return Promise.resolve();
  };
  const offlineFallback = () => caches.match(cacheKey).then((cached) => {
    if (cached) return cached;
    if (req.mode === 'navigate') return caches.match('./index.html');
    return Response.error();
  });

  // Pages and data files: fresh from network when online, cache offline.
  const networkFirst = req.mode === 'navigate'
    || url.pathname.endsWith('.html')
    || /\/(courses-data|question-bank|exam-center)\.js$/.test(url.pathname);
  if (networkFirst) {
    event.respondWith(
      fetch(req).then((res) => {
        event.waitUntil(putInCache(res));
        return res;
      }).catch(offlineFallback)
    );
    return;
  }

  event.respondWith(
    caches.match(cacheKey).then((cached) => {
      if (cached) {
        // Refresh in the background; waitUntil keeps the worker alive
        // until the refreshed copy is actually stored.
        event.waitUntil(
          fetch(req).then(putInCache).catch(() => {})
        );
        return cached;
      }
      return fetch(req).then((res) => {
        event.waitUntil(putInCache(res));
        return res;
      }).catch(offlineFallback);
    })
  );
});
