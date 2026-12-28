const CACHE = 'curiosa-v2';
/** The page is kept once, as index.html. A second copy under './' would go stale and ask for assets long gone. */
const PAGE = './index.html';

/** The hashed JS and CSS that index.html asks for, under whatever base the build used. */
const bundlesOf = (html) =>
  [...html.matchAll(/(?:src|href)="([^"]*\/assets\/[^"]+)"/g)].map((match) => new URL(match[1], self.location.href).href);

/** Hashed resources already in this cache survive a release without a network round trip. */
async function cacheBundles(cache, html) {
  const urls = [...new Set(bundlesOf(html))];
  const hits = await Promise.all(urls.map((url) => cache.match(url)));
  const missing = urls.filter((_, i) => !hits[i]);
  if (missing.length) await cache.addAll(missing);
}

/**
 * Lets go of assets from earlier builds. The page, its script and its styles name every asset of the
 * current one, so nothing is removed unless all of them are here to say so.
 */
async function dropOldAssets(cache) {
  const page = await cache.match(PAGE);
  if (!page) return;
  const html = await page.text();
  const bundles = await Promise.all(bundlesOf(html).map((url) => cache.match(url)));
  if (!bundles.length || bundles.some((bundle) => !bundle)) return;
  // Preloaded fonts and cards are named by the page itself. Only scripts and styles name more files.
  const sources = bundles.filter((bundle) => /\.(js|css)$/.test(bundle.url));
  const named = [html, ...(await Promise.all(sources.map((bundle) => bundle.text())))].join('\n');
  // Scan the sources once instead of searching the whole game for each cached picture.
  const files = new Set(Array.from(named.matchAll(/assets\/([\w.-]+)/g), (match) => match[1]));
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
  await cacheBundles(cache, html);
  await cache.put(PAGE, res);
  await dropOldAssets(cache);
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const page = await fetch(PAGE);
    if (!page.ok) throw new Error('Could not load Curiosa');
    await cache.addAll(['./favicon.svg', './manifest.webmanifest']);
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
