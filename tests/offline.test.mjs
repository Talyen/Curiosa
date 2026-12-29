import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
const base = 'https://example.org/Curiosa/';
const asset = (file) => base + 'assets/' + file;
const page = '<link href="/Curiosa/assets/react.js"><script src="/Curiosa/assets/game.js"></script>';

function worker() {
  const events = {};
  const deleted = [];
  const files = new Map([
    ['./index.html', 'previous page'],
    [asset('react.js'), 'runtime'],
    [asset('old.js'), 'previous game'],
    [asset('ace.webp'), 'art'],
  ]);
  const fetched = [];
  const cache = {
    match: async url => files.has(url) ? { url, text: async () => files.get(url) } : undefined,
    addAll: async urls => {
      for (const url of urls) {
        fetched.push(url);
        files.set(url, url === asset('game.js')
          ? '"/Curiosa/assets/ace.webp" "assets/dialog.js" "assets/dialog.css"'
          : 'chunk');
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
  runInNewContext(source, { self, caches, URL, fetch: async () => new Response(page) });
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
  assert.deepEqual(fetched.filter(url => url.includes('/assets/')), [
    asset('game.js'),
    asset('dialog.js'),
    asset('dialog.css'),
  ]);
  assert.equal(files.get('./index.html'), page);
  assert.equal(files.get(asset('ace.webp')), 'art');
  assert.equal(files.get(asset('dialog.js')), 'chunk');
  assert.equal(files.get(asset('dialog.css')), 'chunk');
  assert.ok(!files.has(asset('old.js')));
  assert.deepEqual(deleted, ['curiosa-v1']);
});

test('an interrupted update leaves the previous offline game usable', async () => {
  const { dispatch, files, cache } = worker();
  const add = cache.addAll;
  cache.addAll = async urls => {
    if (urls.includes(asset('game.js'))) throw new Error('offline');
    await add(urls);
  };
  await assert.rejects(dispatch('install'), /offline/);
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
