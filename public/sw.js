const CACHE = 'curiosa-v2';
/** The page is kept once, as index.html. A second copy under './' would go stale and ask for assets long gone. */
const PAGE = './index.html';

/** The hashed JS and CSS that index.html asks for, under whatever base the build used. */
const bundlesOf = (html) =>
  [...html.matchAll(/(?:src|href)="([^"]*\/assets\/[^"]+)"/g)].map((match) => new URL(match[1], self.location.href).href);

/** Follow lazy bundles before committing the page. Keep art and fonts named by any
 * reachable script or stylesheet, without downloading those assets again. */
async function cacheBundles(cache, html) {
  const files = new Set();
  const seen = new Set();
  let pending = bundlesOf(html);
  if (!pending.some(url => url.endsWith('.js'))) throw new Error('Missing Curiosa entry script');
  while (pending.length) {
    const batch = [...new Set(pending)].filter(url => !seen.has(url));
    pending = [];
    const hits = await Promise.all(batch.map(url => cache.match(url)));
    const missing = batch.filter((_, i) => !hits[i]);
    if (missing.length) await cache.addAll(missing);
    await Promise.all(batch.map(async (url, i) => {
      seen.add(url);
      files.add(new URL(url).pathname.split('/').pop());
      if (!/\.(js|css)$/.test(url)) return;
      const response = hits[i] ?? await cache.match(url);
      if (!response) throw new Error('Missing Curiosa bundle');
      const source = await response.text();
      // A lazy bundle with nothing to preload is named only beside its importer, as import(`./name.js`).
      for (const [, file] of source.matchAll(/(?:assets\/|import\(["'`]\.\/)([\w.-]+)/g)) {
        files.add(file);
        if (/\.(js|css)$/.test(file)) pending.push(new URL(`./assets/${file}`, self.location.href).href);
      }
    }));
  }
  return files;
}

async function dropOldAssets(cache, files) {
  const stale = (await cache.keys()).filter(({ url }) => {
    const { pathname } = new URL(url);
    return pathname.includes('/assets/') && !files.has(pathname.split('/').pop());
  });
  await Promise.all(stale.map((request) => cache.delete(request)));
}

/** Keeps the page just served. A new build brings its bundles with it and replaces the last one's assets. */
async function keepPage(res, installing = false) {
  const cache = await caches.open(CACHE);
  const html = await res.clone().text();
  const last = await cache.match(PAGE);
  if (!installing && last && (await last.text()) === html) return;
  // Bundles first: until they are all here, the last build is the one that opens offline.
  const files = await cacheBundles(cache, html);
  await cache.put(PAGE, res);
  await dropOldAssets(cache, files);
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const page = await fetch(PAGE);
    if (!page.ok) throw new Error('Could not load Curiosa');
    await cache.addAll(['./favicon.svg', './apple-touch-icon.png', './icon-192.png', './icon-512.png', './manifest.webmanifest']);
    await keepPage(page, true);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  // GitHub Pages can host several games on one origin.
  event.waitUntil(caches.delete('curiosa-v1'));
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // Music streams in pieces, which the cache can't hold.
  if (request.headers.has('range')) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (res.ok && res.type === 'basic') {
            event.waitUntil(keepPage(res.clone()).catch(() => {}));
          }
          return res;
        })
        .catch(() => caches.match(PAGE, { cacheName: CACHE }).then((page) => page ?? Response.error()))
    );
    return;
  }

  event.respondWith((async () => {
    // A disabled or full cache must never block network play.
    const hit = await caches.match(request, { cacheName: CACHE }).catch(() => null);
    if (hit) return hit;
    try {
      const res = await fetch(request);
      if (res.ok && res.type === 'basic') {
        const copy = res.clone();
        event.waitUntil(caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => {}));
      }
      return res;
    } catch {
      return new Response('', { status: 503, statusText: 'Offline' });
    }
  })());
});
