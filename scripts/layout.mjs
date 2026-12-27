// Opens every screen of the production build at the sizes people play at, and fails if the page scrolls, a control or a
// line of text is cut off, or one control covers another. It runs in a hidden Chrome of its own.
//
//   npm run build && npm run layout
//   npm run layout -- --size=390x844,1440x900   only these sizes
//   npm run layout -- --only=shop,end           only these scenes
//   npm run layout -- --part=1/4                a quarter of the sizes, to share the work between machines
//   npm run layout -- --tabs=3                  override concurrent viewport tabs (default: 3 local, 4 CI)
//   npm run layout -- --large                  with Larger Text and High Contrast on
//   npm run layout -- --shots=/tmp/shots        keep a picture of every step, to look at
//
// Set CHROME to the browser's path if it isn't found.

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')));
const DIST = fileURLToPath(new URL('../dist', import.meta.url));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** The windows the game must fit. A phone's browser takes some of its screen, so both are here. */
const SIZES = [
  // Phones held upright: the screen, or what the browser's own bars leave of it.
  '320x568', '344x882', '360x640', '360x800', '375x553', '375x667', '390x664', '390x844', '412x915', '430x932',
  // Phones on their side.
  '568x320', '667x331', '667x375', '740x360', '844x340', '844x390', '932x430',
  // Tablets and folding phones.
  '717x820', '768x1024', '820x1180', '1024x768', '1180x820', '1024x1366',
  // Desktop windows, from the smallest the desktop game allows to the widest screens.
  '960x540', '1280x600', '1280x720', '1366x650', '1440x900', '1920x1080', '2560x1080', '2560x1440', '3440x1440', '3840x2160',
];

/** The only places that may scroll, which way, below what width if it matters, and why. Everything else has to fit. */
const MAY_SCROLL = {
  '.cabinet-body': 'y', // 59 Curios, and more to come
  '.cabinet-held': 'y', // the longest rules, beside a short window's shelves
  '.guide-body': 'y', // sheets the player reads: rules, options, the deck
  '.omen-rules': 'y<960', // up to six Omens in force, on a phone or a small tablet
  '.end-earned': 'y', // a first win can add two dozen things
  '.end-overlay': 'y', // the same, on a phone, where they come after the result
  '.shop-detail': 'y', // a picked-out thing's choices, on a phone
  '.setup-rack': 'x', // decks and challenges slide past under a thumb
  '.dialog-tabs': 'x', // section names, on a phone
};

if (!fs.existsSync(path.join(DIST, 'index.html'))) {
  console.error('Run `npm run build` first.');
  process.exit(1);
}

/* ---- Saves ---- */

const { RELIC_POOL } = await import('../src/game/data.ts');
const { completeProfile, newProfile } = await import('../src/game/progress.ts');
const { openShop, startFight, startRun } = await import('../src/game/run.ts');
const { REAGENT_LIST } = await import('../src/game/reagents.ts');

const everything = completeProfile();
const veteran = { ...everything, stats: { ...everything.stats, runs: 31, wins: 12, deckWins: { vellum: 5, lodestone: 4 }, deckBestOmen: { vellum: 3 } } };
const seeker = { ...newProfile(), omen: 2, mechanics: ['apothecary', 'tomes', 'traits', 'omens'], stats: { ...newProfile().stats, runs: 9, wins: 2, curioBestOmen: { 'ember-signet': 0, 'glacial-prism': 2, 'sovereign-crown': 6 } } };
/** The longest descriptions, since those are what run out of room. */
const curios = [...RELIC_POOL].sort((a, b) => b.description.length - a.description.length).slice(0, 6)
  .map((r, i) => (i ? r : { ...r, finish: 'weightless' }));

/** Everything a run can gather that lasts. */
const lasting = { charters: ['extra-hand', 'deep-tomes', 'high-interest'], extraCurioSlots: 1, handSizeMod: -1, discardPenalty: 1, pokerLevels: { flush: 6, full_house: 3, pair: 2, straight: 2, three_of_a_kind: 4 } };
function fight(index, more = {}) {
  const run = startRun({ deck: 'vellum', omen: 6, curios: everything.curios, traits: true, seed: 'LAYOUT' });
  // A secret hand is named wherever the hand it shares a level with is.
  run.runStats.hands = { full_house: 2, flush_house: 1 };
  return { ...startFight({ ...run, gold: 88, relics: curios, satchel: REAGENT_LIST.slice(0, 2).map((r) => r.id) }, index), ...more };
}
const named = ({ id, cost, finish }) => ({ id, cost, finish });
/** As storage.ts keeps it. */
const saved = (run) => JSON.stringify({
  ...run,
  version: 1,
  encounters: run.encounters.map(({ art: _, ...rest }) => rest),
  rival: run.rival && (({ art: _, ...rest }) => rest)(run.rival),
  relics: run.relics.map(named),
  shopRelics: run.shopRelics.map((r) => r && named(r)),
  crate: run.crate && { ...run.crate, items: run.crate.items?.map(named) ?? null },
});
const PREPARED = { id: 'specimen', card: { element: 'arcane', rank: 14, treatment: 'crystal', pin: 'brass' }, cost: 5, purchased: false };
/** The fullest shelves there can be: a crate as well as everything else. */
const TOMES = ['full_house', 'pair'].map((patternKey) => ({ id: `tome-${patternKey}`, patternKey, cost: 4, purchased: false }));
const stocked = (at) => ({ ...openShop(fight(at, { enemyHp: 0 }), everything).run, shrineOffers: TOMES, event: null, specimen: PREPARED, shopCharter: 'deep-tomes', crate: { cost: 6, items: null } });
const shop = () => stocked(4);
const meeting = (id) => () => ({ ...stocked(5), event: id, gold: 88 });
function ended(phase) {
  const run = fight(phase === 'victory' ? 8 : 4, { phase });
  return {
    ...run,
    runStats: { ...run.runStats, bestDamage: 128400, hands: { full_house: 9 } },
    winningHand: phase === 'victory' ? { kind: 'full_house', damage: 128400, cards: run.hand.slice(0, 5) } : undefined,
    unlocks: phase === 'victory' ? RELIC_POOL.slice(20, 28).map((r, i) => ({ kind: 'curio', id: r.id, name: r.name, sought: i === 0 })) : [],
  };
}

/* ---- What each scene does. `look` checks the screen as it stands. ---- */

const CARD = (n) => `.card-fan > :nth-child(${n}) .p-card, .card-fan > .p-card:nth-child(${n})`;
/** The shop ignores a press this soon after it opens, so that one meant for the last screen can't buy anything. */
const SHOP_OPENS = 350;
const SCENES = {
  title: { profile: veteran, run: () => fight(7), async play({ look, press, close }) {
    await look('title');
    await press('.menu-item', 'How to Play');
    for await (const tab of await press.each('dialog[open] .dialog-tab')) await look(`guide ${tab}`);
    await close();
    await press('.menu-item', 'Options');
    for await (const tab of await press.each('dialog[open] .dialog-tab')) await look(`options ${tab}`);
    await press('.option-action', 'Enter Code');
    await look('restore cabinet', '.option-backup-input');
    await press('.option-switch', 'Sandbox');
    await look('sandbox', '.option-switch[aria-checked="true"]');
    await close();
    await look('sandbox menu', '.title-screen .menu-item.is-lead:not(:has(.menu-item-note))');
  } },
  setup: { profile: veteran, run: () => fight(7), async play({ look, press }) {
    await press('.menu-item', 'New Run');
    await look('new run', '.setup-felt');
    await press('.omen-row button:last-child');
    await look('six omens');
    await press('.omen-none');
    await look('no omens');
    await press('.setup-seed-toggle');
    await look('seed');
    await press('.setup-shelf:last-child .deck-choice');
    await look('challenge');
    await press('.setup-shelf:last-child .deck-choice[aria-label="Royal Court"]');
    await look('challenge with inherited rules');
    await look('challenge, replacing a run', '.setup-replace');
  } },
  cabinet: { profile: seeker, async play({ look, press }) {
    await press('.menu-item', 'Cabinet');
    for await (const tab of await press.each('.cabinet-tabs .dialog-tab')) await look(`cabinet ${tab}`);
    await press('.cabinet-tabs .dialog-tab');
    await press('.cabinet-item.is-locked button');
    await look('cabinet, not yet found', '.cabinet[data-picked]');
  } },
  first: { profile: newProfile(), async play({ look, press, choose, settle }) {
    await press('.menu-item', 'New Run');
    await settle('.card-fan .p-card');
    await look('first fight');
    await choose(5);
    await look('first hand chosen');
  } },
  fight: { profile: veteran, run: () => fight(7, lasting), async play({ look, press, choose, close, settle }) {
    await press('.menu-item', 'Continue');
    await settle('.card-fan .p-card');
    await look('fight');
    await choose(5);
    await look('hand chosen');
    await press('.run-progress-pill');
    await look('run overview', 'dialog[open]');
    await close();
    await press('.monster-card');
    await look('opponent', 'dialog.enemy-plate[open]');
    await close();
    await press('.deck-pile');
    await look('deck', 'dialog.deck-cards-dialog[open]');
    await close();
    await press('.table-utility-cluster button:last-child');
    await look('paused', 'dialog.pause-dialog[open]');
  } },
  boss: { profile: veteran, run: () => fight(8), async play({ look, press, settle }) {
    await press('.menu-item', 'Continue');
    await settle('.card-fan .p-card');
    await look('boss');
  } },
  shop: { profile: veteran, run: shop, async play({ look, press, settle }) {
    await press('.menu-item', 'Continue');
    await settle('.shop-offer');
    await look('shop');
    await wait(SHOP_OPENS);
    await press('.curio-row .shop-offer');
    await look('shop, no room for a Curio', '.shop-refusal');
    await press('.sell-tag');
    await look('shop, a Curio sold');
    await press('.shop-carried .satchel-slot');
    await look('shop, a reagent in use', '.shop-detail');
    await press('.shop-put-back');
    for (const [what, goods] of [['a Tome', '.shop-offer.tome'], ['a specimen', '.shop-offer.is-specimen'], ['a Charter', '.shop-offer.charter']]) {
      if (await press.maybe(goods)) await look(`shop, ${what} bought`);
    }
  } },
  first_shop: { profile: newProfile(), run: () => {
    const run = startFight(startRun({ deck: 'vellum', omen: 0, curios: newProfile().curios, traits: false, seed: 'LAYOUT' }), 0);
    const open = openShop({ ...run, enemyHp: 0 }, newProfile()).run;
    // The longest rules there are.
    return { ...open, gold: 60, event: null, shopRelics: [...RELIC_POOL].sort((a, b) => b.description.length - a.description.length).slice(0, 3) };
  }, async play({ look, press, settle }) {
    await press('.menu-item', 'Continue');
    await settle('.shop-offer');
    await look('first shop');
    await wait(SHOP_OPENS);
    await press('.curio-row .shop-offer');
    await look('first shop, a Curio bought');
  } },
  choice: { profile: veteran, run: () => ({ ...stocked(5), skipReward: 'lesson' }), async play({ look, press, settle }) {
    await press('.menu-item', 'Continue');
    await settle('.shop-offer');
    await look('shop, two opponents');
    await press.maybe('.shop-peek');
    await press('.rival[aria-checked=false]');
    await look('shop, the other opponent');
    await press('.rival-skip button');
    await look('shop, a fight missed');
  } },
  crate: { profile: veteran, run: shop, async play({ look, press, settle }) {
    await press('.menu-item', 'Continue');
    await settle('.shop-offer');
    await look('shop, a crate for sale');
    await wait(SHOP_OPENS);
    await press('.shop-offer.crate');
    await look('shop, a crate opened', '.curio-row[data-crate]');
    await press('.sell-tag');
    await press('.curio-row .shop-offer');
    await look('shop, a Curio taken from the crate');
  } },
  // One with cards and one with two choices are the tallest there are.
  furnace: { profile: veteran, run: meeting('crucible'), async play({ look, press, settle }) {
    await press('.menu-item', 'Continue');
    await settle('.event-choice');
    await look('someone met, with cards');
    await press('.event-choice');
    await look('someone met, answered');
  } },
  tailor: { profile: veteran, run: meeting('aether-vellum'), async play({ look, press, settle }) {
    await press('.menu-item', 'Continue');
    await settle('.event-choice');
    await press('.event-choice');
    await look('someone met, pocket sewn', '.event-pockets');
  } },
  library: { profile: veteran, run: meeting('library'), async play({ look, press, settle }) {
    await press('.menu-item', 'Continue');
    await settle('.event-choice');
    await look('someone met, two choices');
    await press('.event-choice');
    await look('someone met, studied', '.event-felt[data-answered]');
  } },
  end: { profile: veteran, run: () => ended('victory'), async play({ look, press, settle }) {
    await press('.menu-item', 'Continue');
    await settle('.end-way');
    await look('victory');
    if (await press.maybe('.end-earned .text-link')) await look('victory, all unlocks');
  } },
  lost: { profile: seeker, run: () => fight(4, { turnsLeft: 1, enemyHp: 1e6 }), async play({ look, press, choose, settle }) {
    await press('.menu-item', 'Continue');
    await settle('.card-fan .p-card');
    await choose(1);
    await press('.arcade-btn.is-play');
    await settle('.end-way');
    await look('defeat');
  } },
};

/* ---- What must hold. This runs in the page. ---- */

function inspect(allowed) {
  const problems = [];
  const W = window.innerWidth;
  const H = window.innerHeight;
  const name = (el) => {
    const words = (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 32);
    return `${el.tagName.toLowerCase()}${[...el.classList].slice(0, 2).map((c) => `.${c}`).join('')}${words ? ` "${words}"` : ''}`;
  };
  const root = document.scrollingElement;
  if (root.scrollHeight > H + 0.5) problems.push(`the page is ${root.scrollHeight - H}px too tall`);
  if (root.scrollWidth > W + 0.5) problems.push(`the page is ${root.scrollWidth - W}px too wide`);
  if (window.scrollY || window.scrollX) problems.push('the page has scrolled');

  const dialogs = [...document.querySelectorAll('dialog[open]')];
  const top = dialogs.at(-1) ?? document.querySelector('.game-viewport');
  const mayScroll = (el, axis) => Object.entries(allowed).some(([selector, on]) => on[0] === axis && W < (Number(on.slice(2)) || Infinity) && el.matches(selector));
  const scrolls = (style) => /auto|scroll/.test(style);
  const boxes = new Map();
  for (const el of [top, ...top.querySelectorAll('*')]) {
    const style = getComputedStyle(el);
    const x = scrolls(style.overflowX) && el.scrollWidth > el.clientWidth + 1;
    const y = scrolls(style.overflowY) && el.scrollHeight > el.clientHeight + 1;
    if (x && !mayScroll(el, 'x')) problems.push(`${name(el)} scrolls sideways by ${el.scrollWidth - el.clientWidth}px`);
    if (y && !mayScroll(el, 'y')) problems.push(`${name(el)} scrolls by ${el.scrollHeight - el.clientHeight}px`);
    if (x || y) boxes.set(el, true);
    // A box that hides its overflow can still be moved, by focus for one, and then nothing brings it back.
    else if ((el.scrollTop || el.scrollLeft) && el.tagName !== 'INPUT') problems.push(`${name(el)} was moved out of place`);
  }
  /** These rise over the table on purpose, and leave when they are put back. */
  const risen = (el) => el.closest('.shop-detail, .cabinet-held, .shop-bounty');
  const inScroller = (el) => { for (let p = el.parentElement; p; p = p.parentElement) if (boxes.has(p)) return true; return false; };
  const seen = (el) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && !el.closest('[aria-hidden=true], .sr-only, .curiosa-tooltip') && getComputedStyle(el).clipPath === 'none';
  const outside = (r) => r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1;

  for (const el of top.querySelectorAll('button, summary, input, a, [role=button]')) {
    const r = el.getBoundingClientRect();
    if (!r.width || !seen(el) || inScroller(el)) continue;
    if (outside(r)) {
      problems.push(`${name(el)} is cut off at ${[r.left, r.top, r.right, r.bottom].map(Math.round).join(' ')}`);
      continue;
    }
    if (el.disabled || getComputedStyle(el).pointerEvents === 'none') continue;
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    if (hit && !el.contains(hit) && !hit.contains(el) && !el.closest('label')?.contains(hit) && !hit.closest('.card-fan') && (!risen(hit) || risen(el))) problems.push(`${name(el)} is covered by ${name(hit)}`);
  }
  const words = document.createTreeWalker(top, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  const lines = [];
  while (words.nextNode()) {
    const el = words.currentNode.parentElement;
    if (!words.currentNode.data.trim() || !seen(el) || inScroller(el) || el.closest('.p-card')) continue;
    range.selectNodeContents(words.currentNode);
    const r = range.getBoundingClientRect();
    if (!r.width) continue;
    if (outside(r) && !el.closest('button')) problems.push(`the words ${name(el)} are cut off at ${[r.left, r.top, r.right, r.bottom].map(Math.round).join(' ')}`);
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    if (hit && getComputedStyle(el).pointerEvents !== 'none' && !el.contains(hit) && !hit.contains(el) && (!risen(hit) || risen(el))) problems.push(`the words ${name(el)} are covered by ${name(hit)}`);
    lines.push({ el, r });
  }
  for (const [i, a] of lines.entries()) {
    for (const b of lines.slice(i + 1)) {
      const across = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
      const down = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
      if (across > 3 && down > 5 && !a.el.contains(b.el) && !b.el.contains(a.el) && Boolean(risen(a.el)) === Boolean(risen(b.el))) problems.push(`the words ${name(a.el)} run into ${name(b.el)}`);
    }
  }
  return [...new Set(problems)];
}

/* ---- The browser ---- */

const CHROME = [
  process.env.CHROME, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
].find((p) => p && fs.existsSync(p));
if (!CHROME) {
  console.error('This check needs Chrome. Set CHROME to its path.');
  process.exit(1);
}
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
const fileCache = new Map();
const server = http.createServer((req, res) => {
  const pathname = req.url === '/' ? '/index.html' : decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const file = path.join(DIST, pathname);
  if (!file.startsWith(DIST)) return res.writeHead(404).end();
  let cached = fileCache.get(file);
  if (!cached) {
    if (!fs.existsSync(file)) return res.writeHead(404).end();
    cached = { body: fs.readFileSync(file), type: TYPES[path.extname(file)] ?? 'application/octet-stream' };
    fileCache.set(file, cached);
  }
  const headers = { 'content-type': cached.type, 'content-length': cached.body.length };
  if (pathname.startsWith('/assets/')) headers['cache-control'] = 'public, max-age=31536000, immutable';
  res.writeHead(200, headers).end(cached.body);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/`;

const activeChildren = new Set();
async function launch() {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'curiosa-layout-'));
  const browser = spawn(CHROME, [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${home}`, '--no-first-run', '--no-default-browser-check',
    '--mute-audio', '--hide-scrollbars', '--disable-extensions', '--disable-sync', '--disable-default-apps',
    '--disable-background-networking', '--disable-component-update',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
    ...(process.env.CI ? ['--no-sandbox'] : []), 'about:blank',
  ], { stdio: 'ignore' });
  const entry = { browser, home };
  activeChildren.add(entry);
  const exited = new Promise((r) => browser.once('exit', r));
  const close = async () => {
    activeChildren.delete(entry);
    if (!browser.killed) browser.kill();
    await exited;
    fs.rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  };
  try {
    return { browse: await connect(home), close };
  } catch (error) {
    await close();
    throw error;
  }
}

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    for (const { browser, home } of activeChildren) {
      try { browser.kill('SIGKILL'); } catch {}
      try { fs.rmSync(home, { recursive: true, force: true }); } catch {}
    }
    server.close();
    process.exit(128 + (signal === 'SIGINT' ? 2 : 15));
  });
}

async function connect(home) {
  const portFile = path.join(home, 'DevToolsActivePort');
  for (let i = 0; i < 300 && !fs.existsSync(portFile); i++) await wait(100);
  await wait(200);
  const [port, address] = fs.readFileSync(portFile, 'utf8').trim().split('\n');
  const socket = new WebSocket(`ws://127.0.0.1:${port}${address}`);
  await new Promise((r, fail) => { socket.onopen = r; socket.onerror = fail; });
  const waiting = new Map();
  const listeners = new Map();
  let id = 0;
  socket.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (!m.id) {
      if (m.method) {
        const key = `${m.sessionId ?? ''}:${m.method}`;
        const list = listeners.get(key);
        if (list) {
          listeners.delete(key);
          for (const fn of list) fn(m.params);
        }
      }
      return;
    }
    const entry = waiting.get(m.id);
    if (!entry) return;
    waiting.delete(m.id);
    if (m.error) entry.fail(new Error(m.error.message));
    else entry.done(m.result);
  };
  const browse = (method, params = {}, sessionId) => new Promise((done, fail) => {
    waiting.set(++id, { done, fail });
    socket.send(JSON.stringify({ id, method, params, sessionId }));
  });
  browse.once = (method, sessionId, timeoutMs = 15000) => new Promise((resolve) => {
    const key = `${sessionId ?? ''}:${method}`;
    let settled = false;
    const finish = (val) => { if (!settled) { settled = true; clearTimeout(timer); resolve(val); } };
    const timer = setTimeout(() => finish(null), timeoutMs);
    const list = listeners.get(key) ?? [];
    list.push(finish);
    listeners.set(key, list);
  });
  return browse;
}

const found = [];
let looked = 0;
/** One window size, with storage of its own, played through every scene. */
async function visit(browse, size, scenes) {
  const [width, height] = size.split('x').map(Number);
  const touch = Math.min(width, height) < 500 || width === 717;
  const { browserContextId } = await browse('Target.createBrowserContext');
  const { targetId } = await browse('Target.createTarget', { url: `${url}favicon.svg`, browserContextId });
  const { sessionId } = await browse('Target.attachToTarget', { targetId, flatten: true });
  const send = (method, params) => browse(method, params, sessionId);
  await send('Page.enable');
  // Only where things are matters, so a wide screen is painted coarsely. Painting it in full takes most of the time.
  const deviceScaleFactor = args.shots || width * height < 1.5e6 ? 1 : 0.4;
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor, mobile: touch });
  if (touch) await send('Emulation.setTouchEmulationEnabled', { enabled: true });
  await send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  const run = async (expression) => {
    const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  };
  const mouse = (type, at, more = {}) => send('Input.dispatchMouseEvent', { type, ...at, ...more });
  const until = async (selector, text = '', timeoutMs = 15000) => {
    return run(`new Promise((resolve) => {
      const deadline = performance.now() + ${timeoutMs};
      const check = () => {
        const el = [...document.querySelectorAll(${JSON.stringify(selector)})].find((el) => !el.disabled && el.checkVisibility({ visibilityProperty: true }) && el.textContent.includes(${JSON.stringify(text)}));
        if (el) {
          el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
          const r = el.getBoundingClientRect();
          return resolve({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
        }
        if (performance.now() >= deadline) return resolve(null);
        requestAnimationFrame(check);
      };
      check();
    })`).catch(() => null);
  };
  const click = async (at) => {
    if (touch) {
      await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at] });
      await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else {
      await mouse('mousePressed', at, { button: 'left', buttons: 1, clickCount: 1 });
      await mouse('mouseReleased', at, { button: 'left', clickCount: 1 });
    }
    await wait(50);
  };
  const press = async (selector, text) => {
    const at = await until(selector, text);
    if (!at) throw new Error(`could not find ${selector} ${text ?? ''}`);
    await click(at);
  };
  press.maybe = async (selector) => {
    const at = await until(selector, '', 50);
    if (at) await click(at);
    return Boolean(at);
  };
  /** Presses each in turn, handing back its name once it is open. */
  press.each = async (selector) => {
    if (!await until(selector)) throw new Error(`could not find ${selector}`);
    const labels = await run(`[...document.querySelectorAll(${JSON.stringify(selector)})].map((el) => el.textContent)`);
    return (async function* () {
      for (let i = 0; i < labels.length; i++) {
        await run(`document.querySelectorAll(${JSON.stringify(selector)})[${i}].click()`);
        yield labels[i].replace(/\d.*/, '');
      }
    })();
  };
  const key = async (k) => {
    const code = k.length === 1 ? { text: k, windowsVirtualKeyCode: k.toUpperCase().charCodeAt(0) } : { windowsVirtualKeyCode: 27 };
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, ...code });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: k });
    await wait(50);
  };
  /** Waits until no exit transitions are running and frames stay stable for at least 80ms, up to two seconds. */
  const still = async () => {
    await run(`new Promise((resolve) => {
      const deadline = performance.now() + 2000;
      let last = '';
      let calmSince = 0;
      let calmFrames = 0;
      const snap = () => [...document.querySelectorAll('button, h1, h2')].map((el) => {
        const r = el.getBoundingClientRect();
        return Math.round(r.x) + ',' + Math.round(r.y);
      }).join();
      const step = () => {
        const busy = document.querySelectorAll('.is-leaving, [data-closing]').length > 0;
        const now = snap();
        const t = performance.now();
        if (!busy && now === last) {
          calmFrames++;
          if (calmFrames >= 2 && t - calmSince >= 80) return resolve();
        } else {
          calmFrames = 0;
          calmSince = t;
          last = now;
        }
        if (t >= deadline) return resolve();
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    })`);
  };
  const open = async () => {
    const loaded = browse.once('Page.loadEventFired', sessionId, 15000);
    await send('Page.navigate', { url });
    await loaded;
    if (!await until('.menu-item', '', 15000)) throw new Error('the title screen never came');
  };
  let scene = '';
  const shoot = async (what) => {
    if (!args.shots) return;
    const { data } = await send('Page.captureScreenshot');
    fs.writeFileSync(path.join(args.shots, `${size}-${what.replace(/\W+/g, '-')}.png`), Buffer.from(data, 'base64'));
  };
  const hands = {
    press, key,
    /** As a player would: with its own button where there is one. */
    close: async () => {
      if (!await press.maybe('dialog[open] form[method=dialog] button')) await key('Escape');
      await run(`new Promise((resolve) => {
        const deadline = performance.now() + 1000;
        const check = () => {
          if (!document.querySelector('dialog[open]') || performance.now() >= deadline) return resolve();
          requestAnimationFrame(check);
        };
        requestAnimationFrame(check);
      })`);
    },
    choose: async (count) => { for (let i = 1; i <= count; i++) await press(CARD(i)); },
    settle: async (selector) => { if (!await until(selector)) throw new Error(`never saw ${selector}`); await still(); },
    /** Checks the screen, once what it should show is there. */
    look: async (what, shows) => {
      if (shows && !await until(shows, '', 5000)) throw new Error(`${what} never showed ${shows}`);
      if (!touch) await mouse('mouseMoved', { x: 1, y: height - 1 });
      await still();
      looked++;
      const problems = await run(`(${inspect})(${JSON.stringify(MAY_SCROLL)})`);
      for (const problem of problems) found.push({ size, what, problem });
      await shoot(what);
    },
  };
  try {
    await until('svg', '', 5000);
    for (scene of scenes) {
      const { profile, run: start, play } = SCENES[scene];
      const held = start && saved(start());
      await run(`localStorage.setItem('curiosa.preferences', ${JSON.stringify(JSON.stringify('large' in args ? { largeText: true, highContrast: true } : {}))});
        localStorage.setItem('curiosa.profile', ${JSON.stringify(JSON.stringify(profile))});
        ${held ? `localStorage.setItem('curiosa.run', ${JSON.stringify(held)})` : "localStorage.removeItem('curiosa.run')"}`);
      await open();
      await still();
      await play(hands);
    }
  } catch (error) {
    found.push({ size, what: scene, problem: `could not be played: ${error.message}` });
    await shoot(`${scene}-stopped`).catch(() => {});
  }
  await browse('Target.disposeBrowserContext', { browserContextId });
}

const began = Date.now();
let failed = false;
let browsers = [];
try {
  if (args.shots) fs.mkdirSync(args.shots, { recursive: true });
  const [part, parts] = (args.part ?? '1/1').split('/').map(Number);
  const sizes = args.size?.split(',') ?? SIZES.filter((_, i) => i % parts === part - 1);
  const scenes = args.only?.split(',') ?? Object.keys(SCENES);
  const queue = [...sizes];
  // One shared Chrome instance avoids duplicating GPU/network/storage processes and shares decoded asset caches.
  const tabs = Math.min(sizes.length, Math.max(1, Number(args.tabs ?? (process.env.CI ? 4 : 3))));
  let doneSizes = 0;
  browsers = [await launch()];
  const [{ browse }] = browsers;
  await Promise.all(Array.from({ length: tabs }, async () => {
    while (queue.length) {
      const size = queue.shift();
      await visit(browse, size, scenes);
      doneSizes++;
      if (!process.env.CI) process.stdout.write(`  [${doneSizes}/${sizes.length}] ${size}\n`);
    }
  }));
  // The same fault at many sizes is one thing to fix.
  const faults = new Map();
  for (const { size, what, problem } of found) {
    const fault = `${what}: ${problem.replace(/ at [-\d ]+$| by \d+px$/, '')}`;
    faults.set(fault, [...(faults.get(fault) ?? []), `${size}${problem.match(/(?: at| by) ([-\d ]+(?:px)?)$/)?.[1].replace(/^/, ' (') ?? ''}${/(?: at| by) [-\d ]+(px)?$/.test(problem) ? ')' : ''}`]);
  }
  for (const [fault, where] of faults) console.log(`${fault}\n    ${where.join(', ')}`);
  failed = found.length > 0;
  console.log(`${failed ? '\n' : ''}${looked} screens at ${sizes.length} sizes, ${faults.size || 'no'} ${faults.size === 1 ? 'fault' : 'faults'}, in ${Math.round((Date.now() - began) / 1000)}s`);
} catch (error) {
  failed = true;
  console.error(error);
} finally {
  await Promise.all(browsers.map(({ close }) => close()));
  server.close();
}
process.exit(failed ? 1 : 0);
