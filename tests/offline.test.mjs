import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
const base = 'https://example.org/Curiosa/';
const asset = (file) => base + 'assets/' + file;
const page = '<link href="/Curiosa/assets/react.js"><script src="/Curiosa/assets/game.js"></script>';

function worker(html = page) {
  const events = {};
  const deleted = [];
  const files = new Map([
    ['./index.html', 'previous page'],
    [asset('react.js'), 'runtime'],
    [asset('old.js'), 'previous game'],
    [asset('ace.webp'), 'art'],
    [asset('dialog.webp'), 'dialog art'],
    [asset('font.woff2'), 'dialog font'],
  ]);
  const network = new Map([
    [asset('game.js'), '"/Curiosa/assets/ace.webp" "assets/dialog.js" "assets/dialog.css"'],
    [asset('dialog.js'), '"assets/dialog.webp" import(`./detail.js`) register("./sw.js")'],
    [asset('dialog.css'), 'url(/Curiosa/assets/font.woff2)'],
  ]);
  const fetched = [];
  const cache = {
    match: async url => files.has(url) ? { url, text: async () => files.get(url) } : undefined,
    addAll: async urls => {
      for (const url of urls) {
        fetched.push(url);
        files.set(url, network.get(url) ?? 'chunk');
      }
    },
    put: async (url, response) => files.set(url, await response.text()),
    keys: async () => [...files.keys()].map(url => ({ url: new URL(url, base).href })),
    delete: async ({ url }) => files.delete(url),
  };
  const caches = {
    open: async () => cache,
    delete: async name => deleted.push(name),
  };
  const self = {
    location: new URL('sw.js', base),
    addEventListener: (type, handler) => { events[type] = handler; },
    skipWaiting: async () => {},
  };
  runInNewContext(source, { self, caches, URL, fetch: async () => new Response(html) });
  const dispatch = async type => {
    const pending = [];
    events[type]({ waitUntil: task => pending.push(task) });
    await Promise.all(pending);
  };
  return { dispatch, cache, caches, files, fetched, deleted, events };
}

test('an update reuses hashed bundles and retains art named by the new game', async () => {
  const { dispatch, files, fetched, deleted } = worker();
  await dispatch('install');
  await dispatch('activate');
  const assets = fetched.filter(url => url.includes('/assets/'));
  assert.equal(assets.length, 4);
  assert.deepEqual(new Set(assets), new Set([
    asset('game.js'),
    asset('dialog.js'),
    asset('dialog.css'),
    asset('detail.js'),
  ]));
  assert.equal(files.get('./index.html'), page);
  assert.equal(files.get(asset('ace.webp')), 'art');
  assert.equal(files.get(asset('detail.js')), 'chunk');
  assert.equal(files.get(asset('dialog.webp')), 'dialog art');
  assert.equal(files.get(asset('font.woff2')), 'dialog font');
  assert.ok(!files.has(asset('old.js')));
  assert.deepEqual(deleted, ['curiosa-v1']);
});

test('an interrupted update leaves the previous offline game usable', async () => {
  const { dispatch, files, cache } = worker();
  const add = cache.addAll;
  cache.addAll = async urls => {
    if (urls.includes(asset('detail.js'))) throw new Error('offline');
    await add(urls);
  };
  await assert.rejects(dispatch('install'), /offline/);
  assert.equal(files.get('./index.html'), 'previous page');
  assert.equal(files.get(asset('old.js')), 'previous game');
});

test('a successful HTTP response without the game cannot replace the offline copy', async () => {
  const { dispatch, files } = worker('<html>Temporarily unavailable</html>');
  await assert.rejects(dispatch('install'));
  assert.equal(files.get('./index.html'), 'previous page');
  assert.equal(files.get(asset('old.js')), 'previous game');
});

test('a failed cache lookup still serves the network response', async () => {
  const { caches, events } = worker();
  caches.match = async () => { throw new Error('storage unavailable'); };
  /** @type {Promise<Response> | undefined} */
  let response;
  events.fetch({
    request: new Request(asset('game.js')),
    respondWith: promise => { response = promise; },
  });
  assert.equal(await (await response).text(), page);
});
