// Cold-cache FOUC audit for Curiosa's production build.
// Serves dist/ with artificial WebP latency so transition barriers are genuinely exercised,
// and asserts that fonts are loaded on first paint and no <img> mounts unloaded on any screen.
//
//   npm run build && npm run audit:fouc
//   npm run audit:fouc -- --base=/Curiosa/    check the Pages build

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serializeRun } from '../src/storage.ts';

const DIST = fileURLToPath(new URL('../dist', import.meta.url));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const WEBP_DELAY_MS = 50;
const base = process.argv.find((a) => a.startsWith('--base='))?.slice(7) ?? '/';

if (!fs.existsSync(path.join(DIST, 'index.html'))) {
  console.error('Run `npm run build` first.');
  process.exit(1);
}

const { RELIC_POOL } = await import('../src/game/data.ts');
const { completeProfile } = await import('../src/game/progress.ts');
const { openShop, startFight, startRun } = await import('../src/game/run.ts');
const { REAGENT_LIST } = await import('../src/game/reagents.ts');

const everything = completeProfile();
const veteran = {
  ...everything,
  stats: { ...everything.stats, runs: 31, wins: 12, deckWins: { vellum: 5, lodestone: 4 }, deckBestOmen: { vellum: 3 } },
};
const curios = RELIC_POOL.slice(0, 5);

function makeFight(index, more = {}) {
  const run = startRun({ deck: 'vellum', omen: 2, seed: 'FOUC' });
  return { ...startFight({ ...run, gold: 88, relics: curios, satchel: REAGENT_LIST.slice(0, 2).map((r) => r.id) }, index), ...more };
}

const shopState = () => {
  const base = openShop(makeFight(2, { enemyHp: 0 }), everything).run;
  return {
    ...base,
    event: null,
    specimen: { id: 'specimen', card: { element: 'arcane', rank: 14, treatment: 'crystal', pin: 'brass' }, cost: 5, purchased: false },
    shrineOffers: ['full_house', 'pair'].map((patternKey) => ({ id: `tome-${patternKey}`, patternKey, cost: 4, purchased: false })),
  };
};

const eventState = () => ({ ...shopState(), event: 'library' });
const victoryState = () => {
  const run = makeFight(8, { phase: 'victory' });
  return { ...run, winningHand: { kind: 'full_house', damage: 9000, cards: run.hand.slice(0, 5) } };
};

const CHROME = [
  process.env.CHROME,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
].find((p) => p && fs.existsSync(p));

if (!CHROME) {
  console.error('This check needs Chrome. Set CHROME to its path.');
  process.exit(1);
}

const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.mp3': 'audio/mpeg',
  '.woff2': 'font/woff2',
};

const fileCache = new Map();
const server = http.createServer((req, res) => {
  const route = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (!route.startsWith(base)) return res.writeHead(404).end();
  const file = path.join(DIST, route.slice(base.length) || 'index.html');
  if (!file.startsWith(DIST + path.sep)) return res.writeHead(404).end();
  let cached = fileCache.get(file);
  if (!cached) {
    if (!fs.statSync(file, { throwIfNoEntry: false })?.isFile()) return res.writeHead(404).end();
    const ext = path.extname(file);
    cached = { body: fs.readFileSync(file), type: TYPES[ext] ?? 'application/octet-stream', ext };
    fileCache.set(file, cached);
  }
  const respond = () => {
    res.writeHead(200, {
      'content-type': cached.type,
      'content-length': cached.body.length,
      'cache-control': 'public, max-age=3600',
    }).end(cached.body);
  };
  if (cached.ext === '.webp') setTimeout(respond, WEBP_DELAY_MS);
  else respond();
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}${base}`;

async function connect(home) {
  const file = path.join(home, 'DevToolsActivePort');
  // A busy machine can take a while to start Chrome, and the file exists for a moment before it is written.
  const deadline = Date.now() + 30000;
  let port, pathPart;
  while (!pathPart) {
    if (Date.now() > deadline) throw new Error('Chrome did not open its debugging port');
    if (fs.existsSync(file)) [port, pathPart] = fs.readFileSync(file, 'utf8').trim().split('\n');
    if (!pathPart) await wait(50);
  }
  const ws = new WebSocket(`ws://127.0.0.1:${port}${pathPart}`);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let nextId = 0;
  const settle = (id) => {
    const p = inflight.get(id);
    clearTimeout(p?.timer);
    inflight.delete(id);
    return p;
  };
  const inflight = new Map();
  ws.onmessage = ({ data }) => {
    const msg = JSON.parse(data);
    if (!msg.id) return;
    const p = settle(msg.id);
    if (msg.error) p?.rej(new Error(msg.error.message));
    else p?.res(msg.result);
  };
  ws.onclose = () => {
    for (const id of inflight.keys()) settle(id).rej(new Error('Chrome closed'));
  };
  return (method, params = {}, sessionId) =>
    new Promise((res, rej) => {
      if (ws.readyState !== WebSocket.OPEN) return rej(new Error('Chrome closed'));
      const id = ++nextId;
      const timer = setTimeout(() => settle(id)?.rej(new Error(`Chrome timed out on ${method}`)), 30000);
      inflight.set(id, { res, rej, timer });
      ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
    });
}

const OBSERVER_SCRIPT = `
(() => {
  window.__foucViolations = [];
  window.__foucStage = 'boot';
  let firstMounted = false;
  const broke = (detail) => window.__foucViolations.push({ stage: window.__foucStage, kind: 'page-error', detail: String(detail), src: '' });
  addEventListener('error', (e) => broke(e.message));
  addEventListener('unhandledrejection', (e) => broke(e.reason));

  const inspectImg = (img) => {
    if (!img.getAttribute('src')) return;
    if (img.closest('.rehearsal')) return;
    const stage = window.__foucStage;
    // Check on the pre-paint animation frame (<=16ms, well under the 50ms WebP latency).
    requestAnimationFrame(() => {
      if (!img.isConnected) return;
      if (!img.complete || img.naturalWidth === 0) {
        window.__foucViolations.push({
          stage,
          kind: 'unloaded-img',
          detail: (img.className || 'img') + ' (complete=' + img.complete + ', w=' + img.naturalWidth + ', fetches=' + performance.getEntriesByName(img.src).length + ')',
          src: img.src,
        });
      }
    });
  };

  const startObserving = () => {
    const root = document.getElementById('root');
    if (!root) {
      requestAnimationFrame(startObserving);
      return;
    }
    const observer = new MutationObserver((records) => {
      if (!firstMounted && root.childElementCount > 0) {
        firstMounted = true;
        if (document.fonts && document.fonts.status !== 'loaded') {
          window.__foucViolations.push({
            stage: window.__foucStage,
            kind: 'unloaded-fonts',
            detail: document.fonts.status,
            src: '',
          });
        }
      }
      for (const rec of records) {
        for (const node of rec.addedNodes) {
          if (!(node instanceof Element)) continue;
          if (node instanceof HTMLImageElement) inspectImg(node);
          for (const img of node.querySelectorAll('img')) inspectImg(img);
        }
      }
    });
    observer.observe(root, { childList: true, subtree: true });
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startObserving, { once: true });
  } else {
    startObserving();
  }
})();
`;

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'curiosa-fouc-'));
const browser = spawn(CHROME, [
  '--headless=new',
  '--remote-debugging-port=0',
  `--user-data-dir=${home}`,
  '--no-first-run',
  '--mute-audio',
  '--hide-scrollbars',
  '--disable-background-timer-throttling',
  '--disable-renderer-backgrounding',
  ...(process.env.CI ? ['--no-sandbox'] : []),
  'about:blank',
], { stdio: 'ignore' });
const exited = new Promise((r) => browser.once('exit', r));
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.once(signal, () => {
    browser.kill('SIGKILL');
    fs.rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    process.exit(128 + os.constants.signals[signal]);
  });
}

const allViolations = [];
let checkedStages = 0;

try {
  const browse = await connect(home);

  /**
   * Plays a scenario, and again if it goes wrong. The game stops waiting for a picture after a second and a half, which a
   * machine that stalls can use up by itself. A picture nothing loads ahead of time is missing on every visit.
   */
  async function runScenario(...scenario) {
    const stages = checkedStages;
    let trouble;
    try {
      const violations = await playScenario(...scenario);
      if (!violations.length) return;
      trouble = violations.map((v) => `${v.kind} at ${v.stage}, ${v.src}`).join('; ');
    } catch (error) {
      trouble = error.message;
    }
    checkedStages = stages;
    const retry = await playScenario(...scenario);
    allViolations.push(...retry);
    if (!retry.length) console.log(`${process.env.CI ? '::warning title=First paint passed on a second try::' : 'Passed on a second try: '}${trouble}`);
  }

  async function playScenario(name, savedRun, play) {
    const { browserContextId } = await browse('Target.createBrowserContext');
    const { targetId } = await browse('Target.createTarget', { url: 'about:blank', browserContextId });
    const { sessionId } = await browse('Target.attachToTarget', { targetId, flatten: true });
    const send = (method, params = {}) => browse(method, params, sessionId);
    const evalJs = async (expression) => {
      const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (exceptionDetails) throw new Error(exceptionDetails.text);
      return result.value;
    };

    await send('Page.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });

    // Seed localStorage on a cold origin visit before installing the observer for the real app load.
    await send('Page.navigate', { url: `${url}favicon.svg` });
    await wait(120);
    await evalJs(`
      localStorage.setItem('curiosa.profile', ${JSON.stringify(JSON.stringify(veteran))});
      ${savedRun ? `localStorage.setItem('curiosa.run', ${JSON.stringify(serializeRun(savedRun))})` : "localStorage.removeItem('curiosa.run')"}
    `);

    await send('Page.addScriptToEvaluateOnNewDocument', { source: OBSERVER_SCRIPT });
    await send('Page.navigate', { url });

    const waitFor = async (selector, text = '', tries = 80) => {
      for (let i = 0; i < tries; i++) {
        const found = await evalJs(`(() => {
          const els = [...document.querySelectorAll(${JSON.stringify(selector)})];
          const el = ${JSON.stringify(text)} ? els.find((e) => e.textContent.trim().startsWith(${JSON.stringify(text)})) : els[0];
          if (!el) return false;
          const r = el.getBoundingClientRect();
          return r.width > 0 && r.height > 0;
        })()`);
        if (found) return true;
        await wait(50);
      }
      throw new Error(`[${name}] timed out waiting for ${selector} ${text}`);
    };

    const click = async (selector, text = '') => {
      await waitFor(selector, text);
      await evalJs(`(() => {
        const els = [...document.querySelectorAll(${JSON.stringify(selector)})];
        const el = ${JSON.stringify(text)} ? els.find((e) => e.textContent.trim().startsWith(${JSON.stringify(text)})) : els[0];
        el.click();
      })()`);
      await wait(100);
    };

    const setStage = async (stage) => {
      checkedStages++;
      await evalJs(`window.__foucStage = ${JSON.stringify(`${name}:${stage}`)}`);
    };

    await waitFor('.menu-item');
    await setStage('title');
    // Keep the HTML hints in sync with the title hand and Latin fonts. Whether there is a run to continue isn't known that early.
    const missing = await evalJs(`(() => {
      const hints = new Set([...document.querySelectorAll('link[rel=preload]')].map(link => link.href));
      const cards = [...document.querySelectorAll('.title-hand [data-card]:not([data-card="frost-14"]) img')].map(img => img.src);
      const fonts = performance.getEntriesByType('resource').map(r => r.name)
        .filter(url => /-latin-(opsz|wght)-/.test(url) && url.endsWith('.woff2'));
      // The smallest pictures are built into the page.
      return [...cards, ...fonts].filter(url => !url.startsWith('data:') && !hints.has(url));
    })()`);
    if (missing.length) throw new Error('Missing title preloads: ' + missing.join(', '));
    await play({ waitFor, click, setStage, evalJs });

    const violations = await evalJs('window.__foucViolations');
    await browse('Target.disposeBrowserContext', { browserContextId });
    return violations;
  }

  // 1. Fresh cold boot -> Setup -> First Curio -> Fight -> Deck -> Enemy Inspect
  await runScenario('new-run-fight', null, async ({ waitFor, click, setStage }) => {
    await setStage('setup');
    await click('.menu-item', 'New Run');
    await waitFor('.new-run');

    await setStage('fight');
    await click('.nr-do');
    await waitFor('.opening-thing .card-illustration');
    await click('.opening-thing');
    await waitFor('.enemy-card-stage');
    await waitFor('.card-fan .p-card');

    await setStage('deck-dialog');
    await click('[data-deck]');
    await waitFor('dialog[open] .card-illustration');
    await click('dialog[open] :is(form[method=dialog] button, .way-out)');
    await wait(250);

    await setStage('enemy-inspect');
    await click('button.monster-card');
    await waitFor('dialog[open] .plate-art');
  });

  // 2. Cold boot -> Continue into Shop
  await runScenario('shop', shopState(), async ({ waitFor, click, setStage }) => {
    await setStage('shop-screen');
    await click('.menu-item', 'Continue');
    await waitFor('.shop-display');
    await wait(300);
  });

  // 3. Cold boot -> Continue into Event
  await runScenario('event', eventState(), async ({ waitFor, click, setStage }) => {
    await setStage('event-screen');
    await click('.menu-item', 'Continue');
    await waitFor('.event-felt');
    await wait(300);
  });

  // 4. Cold boot -> Collection (every collection)
  await runScenario('collection', null, async ({ waitFor, click, setStage, evalJs }) => {
    await setStage('collection');
    await click('.menu-item', 'Collection');
    await waitFor('.coll-dialog[open] .coll-name');
    const count = await evalJs(`document.querySelectorAll('.coll-name').length`);
    for (let i = 0; i < count; i++) {
      await setStage(`collection-${i}`);
      await evalJs(`(() => { const name = document.querySelectorAll('.coll-name')[${i}]; if (name.ariaExpanded !== 'true') name.click(); })()`);
      await wait(400);
      await evalJs(`[...document.querySelectorAll('.coll-tile')].at(-1)?.click()`);
      await wait(300);
    }
  });

  // 5. Cold boot -> Victory end screen
  await runScenario('victory', victoryState(), async ({ waitFor, click, setStage }) => {
    await setStage('victory-screen');
    await click('.menu-item', 'Continue');
    await waitFor('.end-hand');
    await wait(250);
  });
} finally {
  browser.kill();
  await exited;
  fs.rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  server.close();
}

if (allViolations.length > 0) {
  console.error(`FOUC audit failed with ${allViolations.length} violation(s):\n`);
  for (const v of allViolations) {
    console.error(`  [${v.stage}] ${v.kind}: ${v.detail} ${v.src}`);
  }
  process.exit(1);
}

console.log(`FOUC audit passed (${checkedStages} stages checked under ${WEBP_DELAY_MS}ms cold WebP latency, 0 unloaded fonts or images).`);
