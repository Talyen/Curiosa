const CACHE = 'curiosa-v2';
const CORE = ['./', './index.html', './favicon.svg', './manifest.webmanifest'];

/** Extract hashed JS/CSS bundle URLs from index.html, under whatever base the build used, so first-visit offline works immediately. */
async function precacheShell(cache) {
  await cache.addAll(CORE);
  try {
    const res = await cache.match('./index.html');
    if (!res) return;
    const html = await res.text();
    const urls = new Set();
    for (const match of html.matchAll(/(?:src|href)="([^"]*\/assets\/[^"]+)"/g)) {
      urls.add(new URL(match[1], self.location.href).href);
    }
    if (urls.size) await cache.addAll([...urls]);
  } catch {
    // Runtime caching still covers any asset missed during install.
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then(precacheShell));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (res.ok && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put('./index.html', copy));
          }
          return res;
        })
        .catch(() => caches.match(request).then((hit) => hit || caches.match('./index.html')))
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((hit) => {
      if (hit) return hit;
      return fetch(request)
        .then((res) => {
          if (res.ok && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put(request, copy));
          }
          return res;
        })
        .catch(() => new Response('', { status: 503, statusText: 'Offline' }));
    })
  );
});
