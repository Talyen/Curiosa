const CACHE = 'curiosa-v2';
/** The page is kept once, as index.html. A second copy under './' would go stale and ask for assets long gone. */
const CORE = ['./index.html', './favicon.svg', './manifest.webmanifest'];

/** The hashed JS and CSS that index.html asks for, under whatever base the build used. */
const bundlesOf = (html) =>
  [...html.matchAll(/(?:src|href)="([^"]*\/assets\/[^"]+)"/g)].map((match) => new URL(match[1], self.location.href).href);

/** Stores a build's bundles with its page, so the game opens offline from the first visit. */
async function precacheShell(cache) {
  await cache.addAll(CORE);
  try {
    const page = await cache.match('./index.html');
    await cache.addAll(bundlesOf(await page.text()));
  } catch {
    // Runtime caching still covers any asset missed during install.
  }
}

/**
 * Lets go of assets from earlier builds. The page, its script and its styles name every asset of the
 * current one, so nothing is removed unless all of them are here to say so.
 */
async function dropOldAssets(cache) {
  const page = await cache.match('./index.html');
  if (!page) return;
  const html = await page.text();
  const bundles = await Promise.all(bundlesOf(html).map((url) => cache.match(url)));
  if (!bundles.length || bundles.some((bundle) => !bundle)) return;
  // Preloaded fonts and cards are named by the page itself. Only scripts and styles name more files.
  const sources = bundles.filter((bundle) => /\.(js|css)$/.test(bundle.url));
  const named = [html, ...(await Promise.all(sources.map((bundle) => bundle.text())))].join('\n');
  const stale = (await cache.keys()).filter(({ url }) => {
    const { pathname } = new URL(url);
    return pathname.includes('/assets/') && !named.includes(pathname.split('/').pop());
  });
  await Promise.all(stale.map((request) => cache.delete(request)));
}

/** Keeps the page just served. A new build brings its bundles with it and replaces the last one's assets. */
async function keepPage(res) {
  const cache = await caches.open(CACHE);
  const html = await res.clone().text();
  const last = await cache.match('./index.html');
  if (last && (await last.text()) === html) return;
  // Bundles first: until they are all here, the last build is the one that opens offline.
  await cache.addAll(bundlesOf(html));
  await cache.put('./index.html', res);
  await dropOldAssets(cache);
}

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then(precacheShell));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => caches.open(CACHE))
      .then(dropOldAssets)
      .catch(() => {})
  );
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
        .catch(() => caches.match('./index.html').then((page) => page ?? Response.error()))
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
