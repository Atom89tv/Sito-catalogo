const CACHE = 'ping-play-v0.3.0';
const ASSETS = [
  './',
  './index.html',
  './app.css?v=3',
  './app.js?v=3',
  './manifest.webmanifest',
  './icons/icon.svg',
  './icons/icon-192.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((k) => Promise.all(k.filter((x) => x !== CACHE).map((x) => caches.delete(x))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const u = new URL(e.request.url);
  if (u.origin !== self.location.origin || u.searchParams.has('ping') || u.searchParams.has('dl')) return;

  const fresh = e.request.mode === 'navigate' || /\.(?:html|js|css|webmanifest)$/.test(u.pathname);
  if (fresh) {
    e.respondWith(
      fetch(e.request, { cache: 'no-store' })
        .then((r) => {
          if (r && r.ok) {
            const cl = r.clone();
            caches.open(CACHE).then((c) => c.put(e.request, cl));
          }
          return r;
        })
        .catch(() => caches.match(e.request, { ignoreSearch: true }).then((c) => c || caches.match('./index.html')))
    );
  } else {
    e.respondWith(
      caches.match(e.request, { ignoreSearch: true }).then((c) => c || fetch(e.request))
    );
  }
});
