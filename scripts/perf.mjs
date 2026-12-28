// Plays the production build in the desktop game's browser and reports how evenly it draws. The window stays
// behind your others and never takes the focus, so you can keep working. Heavy work elsewhere still shows up.
//
//   npm run build && npm run perf
//   npm run perf -- --rounds=3           more passes, for a steadier figure
//   npm run perf -- --slow=4             with the processor slowed four times
//   npm run perf -- --only=boss,shop     some of the scenes
//   npm run perf -- --size=2560x1440     another window size (1440x860 by default)
//   npm run perf -- --front              in front of everything, to compare
//   npm run perf -- --uncapped           as fast as it can go, past the screen's refresh rate
//   npm run perf -- --dist=../old/dist   another build, to compare
//   npm run perf -- --cold               as the game's first launch on this Mac
//   npm run perf -- --cold --only=idle --settle=0 --verbose   interrupt the idle graphics rehearsal
//   npm run perf -- --home=/tmp/player   keep the caches there, so the next run is a return visit
//   npm run perf -- --settle=0           press the first button the moment there is one
//   npm run perf -- --only=shop --built  list the graphics programs the scene had to build, after play began
//   npm run perf -- --trace=out.json     keep the trace, to open in Chrome's Performance panel
//   npm run motion                       only the faults that don't depend on speed, in a hidden Chrome (CI runs this)
//   npm run motion -- --base=/Curiosa/   the same, for the Pages build
//
// Timing means nothing on a busy machine, so run the rest on a quiet one. "npm run motion" plays the same scenes and
// fails only when two animations move one element at once or an animation needs layout or paint. Jumps and flip
// flashes are judged between frames, so they stay with the timed run.
//
// "1% low" is the average speed over the slowest hundredth of frames, in whole refreshes. A frame is late when it took more than
// one and a half refreshes. "dropped" is what Chrome's compositor says it failed to show in time, which also
// catches slow drawing that the page's own clock can't see. Each run starts with an empty browser cache,
// but macOS remembers the graphics programs it built for earlier runs. Add --cold for a true first visit.

import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { RELIC_POOL } from '../src/game/data.ts';
import { completeProfile } from '../src/game/progress.ts';
import { startFight, startRun } from '../src/game/run.ts';

const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')));
const ROUNDS = Number(args.rounds ?? 1);
const [WIDTH, HEIGHT] = (args.size ?? '1440x860').split('x').map(Number);
const DIST = args.dist ? path.resolve(args.dist) : fileURLToPath(new URL('../dist', import.meta.url));
// Two running animations clash however slowly they are drawn, so this needs no graphics card, quiet machine or Electron.
const motion = 'motion' in args;
const base = args.base ?? '/';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

if (!fs.existsSync(path.join(DIST, 'index.html'))) {
  console.error('Run `npm run build` first.');
  process.exit(1);
}

/* ---- A demanding table: a boss, a full shelf of Curios, and every treatment and pin ---- */

const TREATMENTS = ['gilded', 'etched', 'runed', 'crystal', 'fossil', 'chimera', 'talisman'];
const PINS = ['brass', 'copper', 'iron'];
const CURIOS = ['ember-signet', 'glacial-prism', 'thornwood-idol', 'astral-astrolabe', 'elemental-chalice'];

function save({ fight = 5, hp, satchel = ['ember-salts', 'gold-leaf'] } = {}) {
  let run = startRun({ deck: 'vellum', omen: 0, curios: [], traits: true, seed: 'SMOOTH' });
  run = {
    ...run,
    gold: 60,
    satchel,
    relics: CURIOS.map((id) => RELIC_POOL.find((r) => r.id === id)),
    template: run.template.map((c, i) => ({ ...c, treatment: TREATMENTS[i % 9], pin: PINS[i % 5] })),
  };
  run = startFight(run, fight);
  run.enemyHp = hp ?? 1e6;
  run.encounters = run.encounters.map((e, i) => (i === fight ? { ...e, maxHp: hp ? e.maxHp : 1e6 } : e));
  return JSON.stringify({
    ...run,
    version: 1,
    encounters: run.encounters.map(({ art: _, ...rest }) => rest),
    relics: run.relics.map(({ id, cost }) => ({ id, cost })),
    shopRelics: [],
  });
}

/* ---- What each scene does. Every one starts from the title screen. ---- */

// Opt in separately so a rehearsal cannot warm the cold gameplay measurements.
const SCENES = {
  async idle({ idle, key, rehearsal, painted }) {
    await rehearsal();
    await idle(600);
    const start = Date.now();
    await key('Shift');
    if (await painted()) throw new Error('Rehearsal did not yield to input.');
    console.log(`  interrupted rehearsal and drew again in ${Date.now() - start}ms`);
  },
  async menus({ press, idle }) {
    await idle(600);
    for (const name of ['Cabinet', 'How to Play', 'Options']) {
      await press('.menu-item', name);
      await idle(700);
      await press('dialog[open] form[method="dialog"] button');
      await idle(450);
    }
  },
  async boss({ press, move, choose, key, idle, scored, laid }) {
    await press('.menu-item', 'Continue');
    await laid();
    await idle(1700);
    await move('.card-fan .p-card');
    for (let play = 0; play < 2; play++) {
      await choose(5);
      if (play < 1) {
        await press('.arcade-btn.is-discard');
        await idle(1100);
        await choose(5);
      }
      await press('.arcade-btn.is-play');
      await scored();
    }
    await key('v');
    await idle(700);
    await key('Escape');
    await idle(450);
  },
  async reagents({ press, idle }) {
    await press('.menu-item', 'Continue');
    await idle(1700);
    for (let i = 0; i < 2; i++) {
      await press('.satchel-slot');
      await idle(250);
      await press('.p-card:not(.is-ineligible)');
      await idle(250);
      await press('.arcade-btn.is-play');
      await idle(1500);
    }
  },
  async shop({ press, choose, idle, scored }) {
    await press('.menu-item', 'Continue');
    await idle(1700);
    await choose(5);
    await press('.arcade-btn.is-play');
    await scored();
    await idle(1300);
    // A boss's fight always leads to someone before the shop.
    await press('.event-choice');
    await idle(700);
    await press('.event-leave');
    await idle(900);
    for (const goods of ['.tome', '.reagent-offer']) {
      await press(`.shop-offer${goods}:not(:disabled)`);
      await idle(700);
    }
    await press('.shop-reroll');
    await idle(1100);
    await press('.shop-next');
    await idle(1900);
  },
  async victory({ press, choose, idle, scored }) {
    await press('.menu-item', 'Continue');
    await idle(1700);
    await choose(5);
    await press('.arcade-btn.is-play');
    await scored();
    await idle(4000);
  },
};
const SAVES = { boss: {}, reagents: {}, shop: { fight: 5, hp: 1, satchel: ['ember-salts'] }, victory: { fight: 8, hp: 1 } };
const names = args.only ? args.only.split(',') : Object.keys(SCENES).filter((name) => name !== 'idle');

/* ---- The browser ---- */

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const route = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (!route.startsWith(base)) return res.writeHead(404).end();
  const file = path.join(DIST, route.slice(base.length) || 'index.html');
  if (!file.startsWith(DIST) || !fs.existsSync(file)) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
// Saves and caches belong to the address, so a kept home needs the same one each time.
await new Promise((r) => server.listen(args.home ? 5177 : 0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}${base}`;

const home = args.home ? path.resolve(args.home) : fs.mkdtempSync(path.join(os.tmpdir(), 'curiosa-perf-'));
fs.mkdirSync(home, { recursive: true });
fs.rmSync(path.join(home, 'DevToolsActivePort'), { force: true });
const CHROME = [
  process.env.CHROME, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
].find((p) => p && fs.existsSync(p));
if (motion && !CHROME) {
  console.error('This check needs Chrome. Set CHROME to its path.');
  process.exit(1);
}
const electron = motion ? null : (await import('electron')).default;
/** macOS keeps built graphics programs by app, so a copy under a new name has none. It shares its disk space. */
const nickname = `curiosa.perf.${process.pid}`;
function unknownBrowser() {
  const copy = path.join(home, `${nickname}.app`);
  execFileSync('cp', ['-Rc', electron.replace(/\/Contents\/MacOS\/.*$/, ''), copy]);
  const helpers = path.join(copy, 'Contents/Frameworks');
  for (const app of [copy, ...fs.readdirSync(helpers).filter((f) => f.endsWith('.app')).map((f) => path.join(helpers, f))]) {
    execFileSync('plutil', ['-replace', 'CFBundleIdentifier', '-string', app === copy ? nickname : `${nickname}.helper`, path.join(app, 'Contents/Info.plist')]);
  }
  return path.join(copy, 'Contents/MacOS/Electron');
}
const cold = !motion && 'cold' in args && process.platform === 'darwin';
const browser = motion ? spawn(CHROME, [
  '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${home}`, `--window-size=${WIDTH},${HEIGHT}`,
  '--no-first-run', '--no-default-browser-check', '--mute-audio', '--disable-extensions', '--disable-sync',
  '--disable-background-networking', '--disable-component-update', '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
  ...(process.env.CI ? ['--no-sandbox'] : []), 'about:blank',
], { stdio: 'ignore' }) : spawn(cold ? unknownBrowser() : electron, [
  fileURLToPath(new URL('perf-window.mjs', import.meta.url)), String(WIDTH), String(HEIGHT), home, 'front' in args ? 'front' : 'behind', 'uncapped' in args ? 'uncapped' : 'capped',
], { stdio: 'ignore' });
const exited = new Promise((r) => browser.once('exit', r));

async function connect() {
  const portFile = path.join(home, 'DevToolsActivePort');
  for (let i = 0; i < 300 && !fs.existsSync(portFile); i++) await wait(100);
  await wait(600);
  const [port] = fs.readFileSync(portFile, 'utf8').split('\n');
  const pages = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const socket = new WebSocket(pages.find((p) => p.type === 'page').webSocketDebuggerUrl);
  await new Promise((r, fail) => { socket.onopen = r; socket.onerror = fail; });
  const waiting = new Map();
  const heard = new Map();
  let id = 0;
  socket.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (!m.id) return heard.get(m.method)?.(m.params);
    const { done, fail } = waiting.get(m.id);
    waiting.delete(m.id);
    if (m.error) fail(new Error(m.error.message));
    else done(m.result);
  };
  return {
    send: (method, params = {}) => new Promise((done, fail) => {
      waiting.set(++id, { done, fail });
      socket.send(JSON.stringify({ id, method, params }));
    }),
    on: (method, act) => heard.set(method, act),
  };
}

/** Notes the time of every frame, any main-thread holds, and visual continuity / compositor violations. */
const RECORDER = `(() => {
  const p = window.__perf = { frames: [], long: [], teleports: [], flipFlashes: [], conflicts: [], nonComposited: [] };
  const tracked = new WeakMap();
  const flipHistory = new WeakMap();
  const seenConflicts = new Set();
  const seenNonComp = new Set();
  const BANNED_PROPS = new Set(['width', 'height', 'top', 'left', 'right', 'bottom', 'boxShadow', 'filter', 'backdropFilter', 'maskPosition', 'backgroundPositionX', 'backgroundPositionY']);

  const readFacing = (el) => {
    const t = getComputedStyle(el).transform;
    if (!t || t === 'none') return 1;
    const m = t.match(/matrix3d\\(([^)]+)\\)/);
    if (m) return parseFloat(m[1].split(',')[0]);
    return 1;
  };

  const labelOf = (el) => el.dataset?.card || el.closest?.('[data-card]')?.dataset?.card || el.className?.toString().split(' ')[0] || el.tagName;

  const tick = (now) => {
    p.frames.push(now);
    const t0 = p.frames[0];
    const at = Math.round(now - t0);

    // 1. Track card positions for single-frame teleports or sharp mid-flight reversals.
    for (const el of document.querySelectorAll('.card-flip-slot, .stage-cards .p-card')) {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const prev = tracked.get(el);
      if (prev && now - prev.t < 40) {
        const dx = cx - prev.x;
        const dy = cy - prev.y;
        const dist = Math.hypot(dx, dy);
        // Jump from rest (>65px in one frame) or sharp reversal (>45px opposite previous velocity).
        const dot = dx * prev.dx + dy * prev.dy;
        if ((prev.dist < 4 && dist > 65) || (prev.dist > 8 && dist > 45 && dot < -200)) {
          // Ignore legitimate off-screen wrap or initial mount outside fan
          if (prev.seen > 2) {
            p.teleports.push({ at, el: labelOf(el), dist: Math.round(dist), prevDist: Math.round(prev.dist), cls: el.className });
          }
        }
        tracked.set(el, { x: cx, y: cy, dx, dy, dist, t: now, seen: prev.seen + 1 });
      } else {
        tracked.set(el, { x: cx, y: cy, dx: 0, dy: 0, dist: 0, t: now, seen: 1 });
      }
    }

    // 2. Track 3D flip faces for 1-2 frame face-up/face-down flashes.
    for (const inner of document.querySelectorAll('.flip-card-inner')) {
      const sign = readFacing(inner) >= 0 ? 1 : -1;
      const hist = flipHistory.get(inner) || [];
      const last = hist[hist.length - 1];
      if (!last || last.sign !== sign) {
        if (hist.length >= 2) {
          const prev = hist[hist.length - 1];
          const prev2 = hist[hist.length - 2];
          if (prev2.sign === sign && now - prev.t < 60) {
            p.flipFlashes.push({ at, el: labelOf(inner), ms: Math.round(now - prev.t), cls: inner.className });
          }
        }
        hist.push({ sign, t: now });
        if (hist.length > 6) hist.shift();
        flipHistory.set(inner, hist);
      }
    }

    // 3. Check active Web/CSS animations for conflicting animations on the same target or non-composited properties.
    const byTarget = new Map();
    for (const anim of document.getAnimations()) {
      if (anim.playState !== 'running') continue;
      const target = anim.effect?.target;
      if (!target) continue;
      const kfs = anim.effect.getKeyframes?.() || [];
      const props = new Set();
      for (const kf of kfs) {
        for (const k of Object.keys(kf)) {
          if (k === 'offset' || k === 'computedOffset' || k === 'easing' || k === 'composite') continue;
          props.add(k);
          if (BANNED_PROPS.has(k)) {
            const key = labelOf(target) + ':' + k + ':' + (anim.animationName || 'waapi');
            if (!seenNonComp.has(key)) {
              seenNonComp.add(key);
              p.nonComposited.push({ at, el: labelOf(target), prop: k, name: anim.animationName || 'waapi' });
            }
          }
        }
      }
      if (!byTarget.has(target)) byTarget.set(target, []);
      byTarget.get(target).push({ name: anim.animationName || 'waapi', props });
    }
    for (const [target, anims] of byTarget) {
      if (anims.length < 2) continue;
      for (let i = 0; i < anims.length; i++) {
        for (let j = i + 1; j < anims.length; j++) {
          for (const prop of anims[i].props) {
            if (anims[j].props.has(prop) && (prop === 'transform' || prop === 'translate' || prop === 'rotate')) {
              const key = labelOf(target) + ':' + prop + ':' + anims[i].name + '+' + anims[j].name;
              if (!seenConflicts.has(key)) {
                seenConflicts.add(key);
                p.conflicts.push({ at, el: labelOf(target), prop, a: anims[i].name, b: anims[j].name });
              }
            }
          }
        }
      }
    }

    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  new PerformanceObserver((list) => {
    for (const e of list.getEntries()) p.long.push({ at: e.startTime, ms: Math.round(e.duration),
      acting: [...document.querySelectorAll('.is-popping, .is-acting, [class*=phase-], .is-discarding, .is-cracking, .is-shattering, dialog[open], .curiosa-tooltip')]
        .map((el) => el.className + ' ' + [...el.querySelectorAll('.card-mark, .card-pin')].map((m) => m.className).join('+')).join(' | '),
      scripts: e.scripts.map((s) => s.invoker + ' ' + Math.round(s.duration) + 'ms') });
  }).observe({ type: 'long-animation-frame' });
})()`;

const TRACE = ['cc,benchmark', 'blink.user_timing', 'disabled-by-default-devtools.timeline.frame'];
/** Names each graphics program as it is built. A first launch stalls on every one of these. */
if ('built' in args) TRACE.push('disabled-by-default-skia.shaders');
const FULL_TRACE = [...TRACE, 'devtools.timeline', 'v8.execute', 'toplevel', 'gpu', 'viz', 'disabled-by-default-devtools.timeline', 'disabled-by-default-v8.cpu_profiler'];

function summarize(frames) {
  const gaps = frames.slice(1).map((t, i) => t - frames[i]);
  const refresh = [...gaps].sort((a, b) => a - b)[gaps.length >> 1];
  // A frame can only appear on a refresh, so count whole ones. The clock itself wanders by a millisecond or so.
  const shown = gaps.map((g) => Math.max(1, Math.round(g / refresh)) * refresh);
  const slowest = [...shown].sort((a, b) => b - a).slice(0, Math.max(1, Math.round(gaps.length / 100)));
  return {
    frames: gaps.length,
    hz: 1000 / refresh,
    low: 1000 / (slowest.reduce((a, b) => a + b, 0) / slowest.length),
    worst: Math.max(...gaps),
    late: gaps.flatMap((g, i) => (g > refresh * 1.5 ? [Math.round(frames[i] - frames[0])] : [])),
  };
}

/** Frames the compositor meant to show and couldn't, by when they fell after the scene began. */
function droppedIn(events) {
  const start = events.find((e) => e.name === 'scene-start')?.ts ?? 0;
  const end = events.find((e) => e.name === 'scene-end')?.ts ?? Infinity;
  const drops = [];
  for (const e of events) {
    const report = e.args?.chrome_frame_reporter ?? e.args?.frame_reporter;
    if (!report || e.ts < start || e.ts > end) continue;
    if (report.state === 'STATE_DROPPED' && report.affects_smoothness) drops.push(Math.round((e.ts - start) / 1000));
  }
  return drops;
}

let failed = false;
try {
  const { send, on } = await connect();
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setFocusEmulationEnabled', { enabled: true });
  // A headless window's own frame would take some of the height.
  if (motion) await send('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: HEIGHT, deviceScaleFactor: 1, mobile: false });
  const run = async (expression) => {
    const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  };
  const load = async (page = '') => {
    const loaded = new Promise((r) => on('Page.loadEventFired', r));
    await send('Page.navigate', { url: url + page });
    await loaded;
  };

  const counted = [];
  let pointer = { x: WIDTH / 2, y: HEIGHT / 2 };
  const mouse = (type, more = {}) => send('Input.dispatchMouseEvent', { type, ...pointer, ...more });
  const find = async (selector, text = '') => {
    // A cold graphics cache can delay the first interactive frame.
    for (let i = 0; i < 900; i++) {
      const at = await run(`(() => {
        const el = [...document.querySelectorAll(${JSON.stringify(selector)})].find((el) => !el.disabled && el.textContent.includes(${JSON.stringify(text)}));
        if (!el) return null;
        // A cold GPU can hold the guide midway through its entrance beyond
        // the menu delay. Its close button would move out from under the mouse.
        if (el.closest('dialog')?.getAnimations().some(a => a.playState === 'running')) return null;
        const r = el.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      })()`);
      if (at) return at;
      await wait(100);
    }
    const { data } = await send('Page.captureScreenshot');
    const shot = path.join(os.tmpdir(), 'curiosa-perf-failed.png');
    fs.writeFileSync(shot, Buffer.from(data, 'base64'));
    throw new Error(`Could not find ${selector} ${text}. The page looked like ${shot}`);
  };
  const moveTo = async (to) => {
    const from = pointer;
    for (let i = 1; i <= 8; i++) {
      pointer = { x: from.x + (to.x - from.x) * i / 8, y: from.y + (to.y - from.y) * i / 8 };
      await mouse('mouseMoved');
      await wait(12);
    }
  };
  const hands = {
    idle: wait,
    rehearsal: () => find('.rehearsal'),
    // A timer can fire while the compositor is still blocked. Record the gap
    // through the next paint before stopping the frame recorder.
    painted: () => run(`new Promise(resolve => requestAnimationFrame(() =>
      requestAnimationFrame(() => resolve(Boolean(document.querySelector('.rehearsal'))))))`),
    laid: () => find('.card-fan .p-card'),
    /** Until the hand just played has been counted and the table has settled. */
    scored: async () => {
      const start = Date.now();
      await wait(1000);
      while (await run("Boolean(document.querySelector('.felt-arena.is-casting'))")) await wait(50);
      counted.push(Date.now() - start);
      await wait(800);
    },
    move: async (...where) => moveTo(await find(...where)),
    press: async (...where) => {
      await run(`performance.mark(${JSON.stringify('press ' + where.join(' '))})`);
      await moveTo(await find(...where));
      await mouse('mousePressed', { button: 'left', buttons: 1, clickCount: 1 });
      await wait(40);
      await mouse('mouseReleased', { button: 'left', clickCount: 1 });
    },
    key: async (key) => {
      const code = key.length === 1 ? { text: key, windowsVirtualKeyCode: key.toUpperCase().charCodeAt(0) } : { windowsVirtualKeyCode: 27 };
      await send('Input.dispatchKeyEvent', { type: 'keyDown', key, ...code });
      await send('Input.dispatchKeyEvent', { type: 'keyUp', key });
    },
    choose: async (count) => {
      for (let i = 0; i < count; i++) {
        await hands.press(`.card-fan > :nth-child(${i + 1}) .p-card, .card-fan > .p-card:nth-child(${i + 1})`);
        await wait(110);
      }
      await wait(200);
    },
  };

  // Saves need a page of the game's address, but the game itself would start loading.
  await load('favicon.svg');
  const profile = JSON.stringify({ ...completeProfile(), stats: { ...completeProfile().stats, runs: 9 } });
  const everything = [];
  let dropped = 0;
  const totals = { teleports: 0, flipFlashes: 0, conflicts: 0, nonComposited: 0, long: 0 };
  const gateFailures = [];
  const gate = 'gate' in args;
  if (motion) console.log('scene       frames  conflicts  paint');
  else console.log(`${WIDTH} by ${HEIGHT} window${args.slow ? `, processor slowed ${args.slow} times` : ''}, system load ${os.loadavg()[0].toFixed(1)} over ${os.cpus().length} cores\n`);
  if (!motion) console.log('scene       frames     Hz   1% low    worst   late  dropped  jumps  flash  confl  paint');
  for (let round = 1; round <= ROUNDS; round++) {
    for (const name of names) {
      await run(`for (const key of ['profile', 'run', 'preferences']) localStorage.removeItem('curiosa.' + key);
        localStorage.setItem('curiosa.profile', ${JSON.stringify(profile)});
        ${SAVES[name] ? `localStorage.setItem('curiosa.run', ${JSON.stringify(save(SAVES[name]))});` : ''}`);
      await load();
      const opening = Date.now();
      await find('.menu-item');
      if (args.slow) await send('Emulation.setCPUThrottlingRate', { rate: Number(args.slow) });
      await wait(Number(args.settle ?? 1200));
      const opened = Date.now() - opening;

      if (motion) {
        await run(RECORDER);
        await SCENES[name](hands);
        const { frames, conflicts, nonComposited } = await run('window.__perf');
        console.log(`${name.padEnd(10)} ${String(frames.length).padStart(7)} ${String(conflicts.length).padStart(10)} ${String(nonComposited.length).padStart(6)}`);
        // A scene that was hardly drawn proves nothing.
        if (frames.length < 60) gateFailures.push(`${name}: drew only ${frames.length} frames, too few to judge`);
        for (const c of conflicts) gateFailures.push(`${name}: ${c.a} and ${c.b} both animate ${c.prop} on ${c.el}, at ${c.at}ms`);
        for (const n of nonComposited) gateFailures.push(`${name}: ${n.name} animates ${n.prop} on ${n.el}, at ${n.at}ms`);
        continue;
      }

      const events = [];
      on('Tracing.dataCollected', ({ value }) => { for (const e of value) events.push(e); });
      await send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: args.trace ? FULL_TRACE : TRACE } });
      await run(`${RECORDER}; performance.mark('scene-start')`);
      await SCENES[name](hands);
      const { frames, long, teleports, flipFlashes, conflicts, nonComposited } = await run(`performance.mark('scene-end'); window.__perf`);
      const traced = new Promise((r) => on('Tracing.tracingComplete', r));
      await send('Tracing.end');
      await traced;
      if (args.slow) await send('Emulation.setCPUThrottlingRate', { rate: 1 });
      if (args.trace) fs.writeFileSync(args.trace.replace(/(\.json)?$/, `-${name}.json`), JSON.stringify({ traceEvents: events }));

      const s = summarize(frames);
      const drops = droppedIn(events);
      everything.push(...frames.slice(1).map((t, i) => t - frames[i]));
      dropped += drops.length;
      totals.teleports += teleports.length;
      totals.flipFlashes += flipFlashes.length;
      totals.conflicts += conflicts.length;
      totals.nonComposited += nonComposited.length;
      totals.long += long.length;
      console.log(`${name.padEnd(10)} ${String(s.frames).padStart(7)} ${s.hz.toFixed(1).padStart(6)} ${s.low.toFixed(1).padStart(8)} ${`${s.worst.toFixed(1)}ms`.padStart(8)} ${String(s.late.length).padStart(6)} ${String(drops.length).padStart(8)} ${String(teleports.length).padStart(6)} ${String(flipFlashes.length).padStart(6)} ${String(conflicts.length).padStart(6)} ${String(nonComposited.length).padStart(6)}`);
      if (gate) {
        const minLow = args.slow ? s.hz * 0.8 : s.hz * 0.92;
        if (s.low < minLow) gateFailures.push(`${name}: 1% low ${s.low.toFixed(1)} Hz < ${minLow.toFixed(1)} Hz`);
        if (!args.slow && drops.length > 0) gateFailures.push(`${name}: ${drops.length} compositor-dropped frame(s)`);
        if (args.slow && drops.length > Math.max(3, Math.ceil(s.frames * 0.01))) gateFailures.push(`${name}: ${drops.length} dropped frames under ${args.slow}x throttle`);
        if (teleports.length > 0) gateFailures.push(`${name}: ${teleports.length} visual teleport(s)`);
        if (flipFlashes.length > 0) gateFailures.push(`${name}: ${flipFlashes.length} 3D flip flash(es)`);
        if (conflicts.length > 0) gateFailures.push(`${name}: ${conflicts.length} conflicting simultaneous animation(s)`);
        if (nonComposited.length > 0) gateFailures.push(`${name}: ${nonComposited.length} non-composited paint/layout animation(s)`);
      }
      if ('built' in args) {
        const start = events.find((e) => e.name === 'scene-start').ts;
        const presses = events.filter((e) => e.name.startsWith('press ')).sort((a, b) => a.ts - b.ts);
        const built = events.filter((e) => e.name === 'createGraphicsPipeline' && e.ts > start);
        console.log(`  built ${built.length} graphics programs`);
        for (const e of built) {
          const press = presses.filter((p) => p.ts < e.ts).at(-1);
          console.log(`    ${press ? `${Math.round((e.ts - press.ts) / 1000)}ms after ${press.name}` : 'before any press'}: ${e.args.desc}`);
        }
      }
      if ('verbose' in args) {
        console.log(`  began ${opened}ms after the page loaded`);
        if (counted.length) console.log(`  hands took ${counted.splice(0).join(', ')}ms`);
        console.log('  late at', s.late.join(', ') || 'none', '\n  dropped at', drops.join(', ') || 'none');
        for (const t of teleports.slice(0, 10)) console.log(`  teleport at ${t.at}ms: ${t.el} jumped ${t.dist}px (prev ${t.prevDist}px) [${t.cls}]`);
        for (const f of flipFlashes.slice(0, 10)) console.log(`  flip-flash at ${f.at}ms: ${f.el} flipped back within ${f.ms}ms [${f.cls}]`);
        for (const c of conflicts.slice(0, 10)) console.log(`  conflict at ${c.at}ms: ${c.el} (${c.prop}): ${c.a} vs ${c.b}`);
        for (const n of nonComposited.slice(0, 10)) console.log(`  non-composited at ${n.at}ms: ${n.el} animating ${n.prop} (${n.name})`);
        for (const l of long) console.log(`  long frame at ${Math.round(l.at - frames[0])}: ${l.ms}ms  ${l.scripts.join('; ')}  ${l.acting}`);
      }
    }
  }
  let clock = 0;
  const all = motion ? null : summarize([0, ...everything.map((gap) => (clock += gap))]);
  if (all) console.log(`\nAll scenes: 1% low ${all.low.toFixed(1)} at ${all.hz.toFixed(1)} Hz, ${all.late.length} late and ${dropped} dropped of ${all.frames} frames`);
  if (all) console.log(`Continuity & compositor: ${totals.teleports} teleports, ${totals.flipFlashes} flip flashes, ${totals.conflicts} conflicts, ${totals.nonComposited} non-composited`);
  if ((gate || motion) && gateFailures.length > 0) {
    failed = true;
    console.error(motion ? '\nMotion check failed:' : '\nSmoothness gate failed:');
    for (const msg of gateFailures) console.error(`  - ${msg}`);
  }
} catch (error) {
  failed = true;
  console.error(error);
} finally {
  browser.kill();
  server.close();
  await exited;
  if (cold) {
    const caches = execFileSync('getconf', ['DARWIN_USER_CACHE_DIR'], { encoding: 'utf8' }).trim();
    for (const name of [nickname, `${nickname}.helper`]) fs.rmSync(path.join(caches, name), { recursive: true, force: true });
  }
  if (cold) fs.rmSync(path.join(home, `${nickname}.app`), { recursive: true, force: true });
  if (!args.home) fs.rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
process.exit(failed ? 1 : 0);
