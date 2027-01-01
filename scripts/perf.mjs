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
//   npm run perf -- --cold --only=first  a new player's first launch, from the title to their first hit
//   npm run perf -- --home=/tmp/player   keep the caches there, so the next run is a return visit
//   npm run perf -- --settle=0           press the first button the moment there is one
//   npm run perf -- --only=shop --built  list the graphics programs the scene had to build, after play began
//   npm run perf -- --trace=out.json     keep the trace, to open in Chrome's Performance panel
//   npm run perf:gate -- --full=0.5      how much of the processor may be in use before a faulty scene is played again
//   npm run perf -- --phone=budget       a phone's screen, with the main thread slowed to match (middling, budget, slowest)
//   npm run perf -- --calibrate          how far to slow this machine to match a phone, measured as Chrome does it
//   npm run motion -- --only=shop,boss   faults in how things move, frame by frame, in a hidden Chrome (CI plays every scene)
//   npm run motion -- --part=1/2         half the scenes, to share the work between machines (CI only)
//   npm run motion -- --base=/Curiosa/   the same, for the Pages build
//
// "npm run motion" turns the game's clock by hand (perf-steps.mjs), so a busy machine can't change its answer.
//   npm run motion -- --against=../old/dist   the work each build asks of the browser, side by side (warns, never fails)
//
// Everything else here is timed, and timing means nothing on a busy machine. So "npm run perf:gate" draws one plain moving
// square before and after each scene. If even that stutters, or the processor is nearly full, the scene says nothing about
// the game and plays again. The gate ends with 0 for smooth, 1 for a fault and 2 when it never got a quiet enough moment.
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
import { fileURLToPath, pathToFileURL } from 'node:url';
import { plainArt } from './plain-art.mjs';
import { STEPPER } from './perf-steps.mjs';
import { deal } from './share.mjs';
import { enterGate } from './heavy-gate.mjs';

const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')));
/**
 * How far to slow this Mac's main thread to stand in for a phone (`--calibrate`). It is a base M5. Chrome's benchmark puts a
 * Pixel 5 at 4.7 times and a Moto G Power 2022 at 17.5. Geekbench 6 puts a Galaxy A16, a budget phone of today, at 5.9.
 * `spare` is the share of a frame that must be left over. Drawing and the graphics card run at the Mac's own speed.
 */
const PHONES = { middling: { slow: 4.7, spare: 0.25 }, budget: { slow: 6, spare: 0 }, slowest: { slow: 17.5, spare: 0 } };
const phone = args.phone && PHONES[args.phone];
if (args.phone && !phone) {
  console.error(`Choose a phone: ${Object.keys(PHONES).join(', ')}.`);
  process.exit(1);
}
if (phone) {
  args.slow ??= phone.slow;
  args.size ??= '390x844';
}
if ('motion' in args && !process.env.CI && (!args.only || args.part)) {
  console.error('CI plays every scene on each push. Here, name the ones you changed with --only.');
  process.exit(1);
}
if ('motion' in args && args.only?.split(',').includes('idle')) {
  // It waits for the browser's own next frames, which never come while the clock is turned by hand.
  console.error('The motion check can\'t play "idle". Use `npm run perf -- --cold --only=idle --settle=0 --verbose`.');
  process.exit(1);
}
await enterGate();
const ROUNDS = Number(args.rounds ?? 1);
const [WIDTH, HEIGHT] = (args.size ?? '1440x860').split('x').map(Number);
const DIST = args.dist ? path.resolve(args.dist) : fileURLToPath(new URL('../dist', import.meta.url));
// Its frames are stepped by hand, so this needs no graphics card, quiet machine or Electron.
const motion = 'motion' in args;
const base = args.base ?? '/';
const HEADING = 'scene       frames  jumps  flash  confl  paint';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

if (!fs.existsSync(path.join(DIST, 'index.html'))) {
  console.error('Run `npm run build` first.');
  process.exit(1);
}

/* ---- A demanding table: a boss, a full shelf of Curios, and every treatment and pin ---- */

const TREATMENTS = ['gilded', 'etched', 'runed', 'crystal', 'fossil', 'chimera', 'talisman'];
const PINS = ['brass', 'copper', 'iron'];
const CURIOS = ['ember-signet', 'glacial-prism', 'thornwood-idol', 'astral-astrolabe', 'elemental-chalice'];

// Both builds in a comparison open the same save. The older one makes it, because it can't know what came after it,
// while the newer one has to open what players already have.
const theirs = args.against ? path.resolve(args.against, '../src/game') : '';
const rules = fs.existsSync(theirs) ? theirs : fileURLToPath(new URL('../src/game', import.meta.url));
const [{ RELIC_POOL }, { completeProfile }, { openShop, startFight, startRun }, { BOSSES, ROSTER }] = await Promise.all(
  ['data', 'progress', 'run', 'enemies'].map((name) => import(pathToFileURL(path.join(rules, `${name}.ts`)).href)));

function save({ fight = 5, foe, boss, hp, breaking, satchel = ['ember-salts', 'gold-leaf'], found = 0, won, ...rest } = {}) {
  let run = startRun({ deck: 'vellum', omen: 0, seed: 'SMOOTH' });
  run = {
    ...run,
    gold: 60,
    satchel,
    relics: CURIOS.map((id) => RELIC_POOL.find((r) => r.id === id)),
    template: run.template.map((c, i) => ({ ...c, treatment: TREATMENTS[i % 9], pin: PINS[i % 5] })),
  };
  if (foe) run = { ...run, relics: [], encounters: run.encounters.map((e, i) => (i === fight ? { ...e, ...ROSTER.find((enemy) => enemy.id === foe), traits: [], stages: undefined, isBoss: false } : e)) };
  if (boss) run.encounters = run.encounters.map((e, i) => (i === fight ? { ...e, ...BOSSES.find((b) => b.id === boss), traits: [BOSSES.find((b) => b.id === boss).signatureTrait] } : e));
  run = startFight(run, fight);
  run.enemyHp = hp ?? 1e6;
  // One more point of damage ends the first phase.
  if (breaking) run.enemyHp = Math.round((1e6 * (run.encounters[fight].stages - 1)) / run.encounters[fight].stages) + 1;
  run.encounters = run.encounters.map((e, i) => (i === fight ? { ...e, maxHp: hp ? e.maxHp : 1e6 } : e));
  if (won) run = openShop({ ...run, enemyHp: 0 }, completeProfile()).run;
  return JSON.stringify({
    ...run,
    ...rest,
    unlocks: RELIC_POOL.slice(20, 20 + found).map(({ id, name }) => ({ kind: 'curio', id, name })),
    version: 1,
    encounters: run.encounters.map(({ art: _, ...rest }) => rest),
    relics: run.relics.map(({ id, cost }) => ({ id, cost })),
    shopRelics: [],
  });
}

/* ---- What each scene does. Every one starts from the title screen. ---- */

// Opt in separately so a rehearsal cannot warm the cold gameplay measurements.
const SCENES = {
  async idle({ idle, key, move, rehearsal, painted }) {
    await rehearsal();
    // It makes way for the pointer, then goes on once that rests.
    await move('.menu-item');
    if (await painted()) throw new Error('Rehearsal did not yield to the pointer.');
    await rehearsal();
    await idle(600);
    const start = Date.now();
    await key('Shift');
    if (await painted()) throw new Error('Rehearsal did not yield to input.');
    console.log(`  interrupted rehearsal and drew again in ${Date.now() - start}ms`);
  },
  /** Ice holds the ends of the hand, so one card refuses and the rest come back between them. */
  async ice({ press, idle, choose, scored, laid }) {
    await press('.menu-item', 'Continue');
    await laid();
    await idle(800);
    await choose(2);
    await press('.arcade-btn.is-play');
    await scored();
  },
  /** Two cards go out in the boat, and come back on top of a full hand. */
  async ferry({ press, idle, choose, scored, laid }) {
    await press('.menu-item', 'Continue');
    await laid();
    await idle(800);
    for (let play = 0; play < 2; play++) {
      await choose(1);
      await press('.arcade-btn.is-play');
      await scored();
      await idle(900);
    }
  },
  /** A boulder drops into the hand after each play. */
  traits: (hands) => SCENES.ferry(hands),
  // A new player, from the title to their first hit. Meant for --cold.
  async first({ press, move, choose, idle, scored, laid }) {
    await press('.menu-item', 'New Run');
    await laid();
    // Reach for a card while the hand is stirring to show it can be lifted.
    await idle(2000);
    await move('.card-fan > :nth-child(3)');
    await idle(900);
    await choose(2);
    await press('.arcade-btn.is-play');
    await scored();
  },
  /** Decks chosen faster than they land, an Omen, and the chosen deck dealing the hand. */
  async setup({ press, key, idle, laid }) {
    await press('.menu-item', 'New Run');
    await idle(1600);
    for (const n of [2, 4, 3]) {
      await press(`.nr-row button:nth-child(${n})`);
      await idle(180);
    }
    await idle(1800);
    await key('ArrowLeft');
    await idle(900);
    await press('.nr-omen');
    await idle(600);
    for (const n of [2, 6, 7]) {
      await press(`.nr-row button:nth-child(${n})`);
      await idle(900);
    }
    await press('.nr-do');
    await idle(600);
    await press('.nr-do');
    await idle(2600);
    await press('.opening-thing');
    await laid();
    await idle(2600);
  },
  async menus({ press, move, idle }) {
    await idle(600);
    // The title's cards are drawn one after another, faster than they settle.
    if (!args.against) for (const n of [2, 3, 1, 4, 2]) {
      await move(`.title-names .menu-item:nth-child(${n})`);
      await idle(170);
    }
    // The Collection had another name in the build before it, and a comparison has to do the same in both.
    for (const name of [...(args.against ? [] : ['Collection']), 'How to Play', 'Options']) {
      await press('.menu-item', name);
      await idle(700);
      await press('dialog[open] :is(form[method="dialog"] button, .way-out)');
      await idle(450);
    }
  },
  /** Pieces come out over one another, and collections open before the last has shut. */
  async collection({ press, move, key, idle }) {
    await idle(600);
    await press('.menu-item', 'Collection');
    await idle(1100);
    for (const n of [2, 4, 3]) {
      await press(`.coll-tile:nth-child(${n})`);
      await idle(150);
    }
    await idle(900);
    for (const id of ['road', 'court']) {
      await press(`.coll-name[data-name=${id}]`);
      await idle(120);
    }
    await idle(700);
    await move('.coll-name[data-name=court]');
    await idle(300);
    await press('.coll-tile:nth-child(2)');
    await idle(900);
    await press('.coll-name[data-name=ledger]');
    await idle(900);
    await press('.coll-search');
    await idle(300);
    await key('Escape');
    await idle(300);
    await key('Escape');
    await idle(450);
  },
  /** Every card of the pause menu is thrown, and each opens into its screen and closes again. */
  async pause({ press, move, key, idle, laid }) {
    await press('.menu-item', 'Continue');
    await laid();
    await idle(1700);
    await press('[data-pause]');
    await idle(900);
    // One after another, faster than they land.
    for (const id of ['run', 'guide', 'options', 'home', 'restart', 'resume']) {
      await move(`[data-choice=${id}]`);
      await idle(120);
    }
    await idle(700);
    for (const id of ['run', 'guide', 'options']) {
      await press(`[data-choice=${id}]`);
      await idle(1500);
      await press('.dealt-back');
      await idle(700);
    }
    await key('Escape');
    await idle(700);
    await press('[data-pause]');
    await idle(700);
    await press('[data-choice=home]');
    await idle(2600);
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
    await press('.monster-card');
    await idle(600);
    await press('dialog[open] .way-out');
    await idle(450);
    await key('v');
    await idle(700);
    await key('Escape');
    await idle(450);
  },
  // A boss turns over as its phase breaks, all the way round.
  async phase({ press, choose, idle, scored }) {
    await press('.menu-item', 'Continue');
    await idle(1700);
    await choose(5);
    await press('.arcade-btn.is-play');
    await scored();
    await idle(1900);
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
  /** The furnace takes three cards. */
  async furnace({ press, move, idle }) {
    await press('.menu-item', 'Continue');
    await idle(1100);
    await move('.event-choice');
    await idle(400);
    await press('.event-choice');
    await idle(1800);
    await press('.event-leave');
    await idle(900);
  },
  /** A reagent is put back, another changes two cards, and the last is hurried home. */
  async bench({ move, press, idle }) {
    await press('.menu-item', 'Continue');
    await idle(1100);
    await press('.event-choice');
    await idle(700);
    await press('.event-leave');
    await idle(1100);
    // The pile spreads as the pointer comes to it.
    await move('.shop-carried .satchel-slot');
    await idle(300);
    await press('.satchel-slot');
    await idle(900);
    await press('.shop-put-back');
    await idle(700);
    await move('.shop-carried .satchel-slot');
    await idle(300);
    await press('.satchel-slot');
    await idle(800);
    for (let n = 0; n < 2; n++) {
      await press('.bench-card:enabled[aria-pressed=false]');
      await idle(120);
    }
    await idle(300);
    await press('.bench-do.is-next');
    await idle(2300);
    await move('.shop-carried .satchel-slot');
    await idle(300);
    await press('.satchel-slot');
    await idle(700);
    await press('.bench-card:enabled');
    await idle(300);
    await press('.bench-do.is-next');
    await idle(300);
    await press('.bench-room');
    await idle(1100);
  },
  /** Three Curios leave their drawers. One is chosen, changed for another and joined by a second, and the last goes back. */
  async opening({ press, idle, laid }) {
    await press('.menu-item', 'Continue');
    await idle(1500);
    for (const n of [1, 1, 2]) {
      await press(`.opening-thing:nth-child(${n})`);
      await idle(260);
    }
    await press('.opening-thing:nth-child(3)');
    await laid();
    await idle(2600);
  },
  /** A crate breaks open, something is sold to make room and a Curio is taken. Then that is undone and nothing is. */
  async crate({ move, press, idle }) {
    await press('.menu-item', 'Continue');
    await idle(1100);
    await press('.shop-offer.crate');
    await idle(1700);
    // The pile spreads as the pointer comes to it.
    await move('.shop-carried .curio-seat');
    await idle(300);
    await press('.shop-carried button.sell-tag');
    await idle(700);
    await press('.crate-room .shop-offer');
    await idle(1000);
    await press('[data-undo]');
    await idle(900);
    await press('.crate-leave');
    await idle(900);
    await press('.run-progress-pill');
    await idle(1500);
    await press('.dealt-back');
    await idle(700);
  },
  /** The painted dice are thrown, turn where they hang and give their answer. */
  async dice({ press, idle }) {
    await press('.menu-item', 'Continue');
    await idle(1100);
    await press('.event-choice');
    await idle(2600);
    await press('.event-leave.is-next');
    await idle(900);
  },
  async trophy({ press, idle }) {
    await press('.menu-item', 'Continue');
    await idle(1100);
    await press('.trophy-offer');
    await idle(200);
    await press('.trophy-offer:nth-child(2)');
    await idle(400);
    await press('.trophy-card:enabled');
    await idle(300);
    await press('.trophy-actions .is-next');
    await idle(900);
    await press('.trophy-actions .is-next');
    await idle(900);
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
      // A Tome shows what it taught before anything else can be pressed.
      await idle(goods === '.tome' ? 3400 : 700);
    }
    await press('.shop-reroll');
    await idle(1100);
    // The next act's cloth crosses before its first fight.
    await press('.shop-next');
    await idle(3900);
  },
  // The count is hurried at different moments while the played cards fold.
  async hurry({ press, move, choose, idle, scored, until }) {
    await press('.menu-item', 'Continue');
    await idle(1700);
    for (const after of [60, 300, 460]) {
      await choose(5);
      await press('.arcade-btn.is-play');
      await move('.enemy-stage, .felt-arena');
      await until('.is-folding');
      await idle(after);
      await press('.felt-arena');
      await scored();
    }
  },
  async victory({ press, choose, idle, scored }) {
    await press('.menu-item', 'Continue');
    await idle(1700);
    await choose(5);
    await press('.arcade-btn.is-play');
    await scored();
    await idle(4000);
  },
  /** The opponent and the Curios stay in sight as the run ends, then a find is held up close, passed and put back. */
  async defeat({ press, choose, idle, scored }) {
    await press('.menu-item', 'Continue');
    await idle(1700);
    await choose(5);
    await press('.arcade-btn.is-play');
    await scored();
    await idle(4000);
    // An older build may show its finds another way, and a comparison has to do the same in both.
    if (args.against) return;
    await press('.end-earned button');
    await idle(1200);
    await press('.closeup-pass.is-on');
    await idle(1200);
    await press('.closeup-close');
    await idle(700);
  },
};
// The phase scene meets the Seraph, whose painting moves in layers.
const SAVES = { opening: { fight: 0, deck: 'reliquary', opening: ['mourning-locket', 'elemental-chalice', 'cinder-urn'] }, ice: { fight: 3, foe: 'icicle-lurker', satchel: [] }, ferry: { fight: 3, foe: 'fen-ferryman', satchel: [] }, traits: { boss: 'stone-titan', satchel: [] }, boss: {}, furnace: { won: true, event: 'crucible', trophy: null }, bench: { won: true, event: 'crucible', trophy: null, satchel: ['ember-salts', 'brimstone'] }, crate: { won: true, event: null, trophy: null, crate: { kind: 'curio', cost: 0, items: null } }, dice: { won: true, event: 'dice-table', trophy: null }, trophy: { fight: 4, won: true, event: null, trophy: ['molten-glass', 'silver-pin', 'warding-thread'] }, phase: { breaking: true, boss: 'seraph' }, pause: {}, hurry: {}, reagents: {}, shop: { fight: 5, hp: 1, satchel: ['ember-salts'] }, victory: { fight: 8, hp: 1 }, defeat: { turnsLeft: 1, found: 6 } };
/** An older build has other screens here, and a comparison has to do the same in both. */
const CHANGED = ['ferry', 'traits', 'dice', 'setup', 'opening', 'collection', 'pause', 'boss', 'furnace', 'trophy', 'menus', 'bench', 'crate'];
/** Roughly how many seconds each takes to play by the hand-turned clock. Only the sharing out depends on these, so a stale figure never skips anything. */
const SECONDS = { opening: 4, bench: 8, crate: 8, furnace: 4.5, dice: 5, trophy: 4.5, pause: 9, hurry: 8, shop: 7, boss: 6, defeat: 5.5, ice: 4, ferry: 6, traits: 6, collection: 5, setup: 4.5, phase: 4, reagents: 4, victory: 4, menus: 3.5, first: 3 };
const [part, parts] = (args.part ?? '1/1').split('/').map(Number);
if (!(part >= 1 && part <= parts)) {
  console.error('Invalid --part');
  process.exit(1);
}
const chosen = args.only ? args.only.split(',') : Object.keys(SCENES).filter((name) => name !== 'idle' && (motion || (name !== 'first' && name !== 'defeat')) && !(args.against && CHANGED.includes(name)));
const names = parts > 1 ? deal(chosen, (name) => SECONDS[name] ?? 1, part, parts) : chosen;

/** How a run ends when it could not be played through, apart from a fault it found. */
const STOPPED = 3;

// The clock is turned by hand, so sharing the machine can't change what is found. A comparison also times the work,
// which it could, so that keeps to one.
const lanes = motion && !args.only && !('lane' in args) && !args.against && !args.home ? Math.min(names.length, Number(args.lanes ?? (process.env.CI ? 3 : 1))) : 1;
if (!Number.isInteger(lanes) || lanes < 1) {
  console.error('Invalid --lanes');
  process.exit(1);
}
if (lanes > 1) {
  console.log(HEADING);
  const running = new Set();
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => { for (const child of running) child.kill(signal); });
  const play = (lane) => new Promise((done) => {
    const child = spawn(process.execPath, [
      fileURLToPath(import.meta.url), ...process.argv.slice(2), `--part=${(part - 1) * lanes + lane + 1}/${parts * lanes}`, '--lane',
    ], { stdio: 'inherit' });
    running.add(child);
    child.once('exit', (code) => { running.delete(child); done(code ?? 1); });
  });
  const codes = await Promise.all(Array.from({ length: lanes }, async (_, lane) => {
    const code = await play(lane);
    if (code !== STOPPED) return code;
    // A browser that hung or died says nothing about the game, so it gets one more. A fault in how things move never does.
    console.log(`${process.env.CI ? '::warning title=Motion played again::' : ''}Lane ${lane + 1} stopped before it finished, so it plays again in a new browser.`);
    return play(lane);
  }));
  process.exit(codes.some(Boolean) ? 1 : 0);
}

/* ---- The browser ---- */

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
/** The plain moving square a quiet machine always draws on time. */
const CONTROL = '<!doctype html><style>body{background:#0a2019}i{position:absolute;width:140px;height:200px;background:#eee;animation:a .8s infinite alternate}@keyframes a{to{transform:translateX(900px)}}</style><i></i>';
const servers = [];
async function serve(dist, port = 0) {
  const fileCache = new Map();
  const server = http.createServer((req, res) => {
    const route = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (!route.startsWith(base)) return res.writeHead(404).end();
    if (route === `${base}control`) return res.writeHead(200, { 'content-type': 'text/html' }).end(CONTROL);
    const pathname = '/' + (route.slice(base.length) || 'index.html');
    const file = path.join(dist, pathname);
    if (!file.startsWith(dist + path.sep)) return res.writeHead(404).end();
    let cached = fileCache.get(file);
    if (!cached) {
      if (!fs.statSync(file, { throwIfNoEntry: false })?.isFile()) return res.writeHead(404).end();
      cached = { body: fs.readFileSync(file), type: TYPES[path.extname(file)] ?? 'application/octet-stream' };
      // A comparison weighs the work of the real game, so it keeps the real paintings.
      const plain = motion && !args.against && !('art' in args) && cached.type === 'image/webp' && plainArt(cached.body);
      if (plain) cached = { body: plain, type: TYPES['.svg'] };
      fileCache.set(file, cached);
    }
    const headers = { 'content-type': cached.type, 'content-length': cached.body.length };
    if (pathname.startsWith('/assets/')) headers['cache-control'] = 'public, max-age=31536000, immutable';
    res.writeHead(200, headers).end(cached.body);
  });
  await new Promise((r) => server.listen(port, '127.0.0.1', r));
  servers.push(server);
  return `http://127.0.0.1:${server.address().port}${base}`;
}
// Saves and caches belong to the address, so a kept home needs the same one each time.
let url = await serve(DIST, args.home ? 5177 : 0);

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
  // The game only sees the clock turned by hand, so the browser need not hold its own frames to a screen's sixty a
  // second. Most of the check was waiting for them.
  '--disable-frame-rate-limit',
  '--no-first-run', '--no-default-browser-check', '--mute-audio', '--disable-extensions', '--disable-sync',
  // CI's machines have no mouse, and without one nothing here would light under the pointer the scenes move.
  '--blink-settings=primaryHoverType=2,availableHoverTypes=2,primaryPointerType=4,availablePointerTypes=4',
  '--disable-background-networking', '--disable-component-update', '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
  ...(process.env.CI ? ['--no-sandbox'] : []), 'about:blank',
], { stdio: 'ignore' }) : spawn(cold ? unknownBrowser() : electron, [
  fileURLToPath(new URL('perf-window.mjs', import.meta.url)), String(WIDTH), String(HEIGHT), home, 'front' in args ? 'front' : 'behind', 'uncapped' in args ? 'uncapped' : 'capped',
], { stdio: 'ignore' });
const exited = new Promise((r) => browser.once('exit', r));
// Stopped early, it must not leave a browser running.
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.once(signal, () => {
    browser.kill('SIGKILL');
    if (!args.home) fs.rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    process.exit(128 + os.constants.signals[signal]);
  });
}

async function connect() {
  const portFile = path.join(home, 'DevToolsActivePort');
  const deadline = Date.now() + 30000;
  // Electron reports its port before it has made its window.
  if (!motion) while (!fs.existsSync(portFile) && Date.now() < deadline) await wait(100);
  if (!motion) await wait(600);
  // The file exists for a moment before it is written, and the browser answers before it has a page.
  let page;
  while (!page) {
    if (Date.now() > deadline) throw new Error('The browser did not open its debugging port');
    const [port, address] = fs.existsSync(portFile) ? fs.readFileSync(portFile, 'utf8').trim().split('\n') : [];
    if (address) page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((p) => p.type === 'page');
    if (!page) await wait(40);
  }
  const socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r, fail) => { socket.onopen = r; socket.onerror = fail; });
  const waiting = new Map();
  const heard = new Map();
  let id = 0;
  socket.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (!m.id) return heard.get(m.method)?.(m.params);
    const entry = waiting.get(m.id);
    if (!entry) return;
    const { done, fail, timer } = entry;
    clearTimeout(timer);
    waiting.delete(m.id);
    if (m.error) fail(new Error(m.error.message));
    else done(m.result);
  };
  // A browser that dies would otherwise leave every question waiting for ever.
  socket.onclose = () => {
    for (const { fail, timer } of waiting.values()) {
      clearTimeout(timer);
      fail(new Error('The browser closed'));
    }
    waiting.clear();
  };
  return {
    send: (method, params = {}) => new Promise((done, fail) => {
      if (socket.readyState !== WebSocket.OPEN) return fail(new Error('The browser closed'));
      const request = ++id;
      // A lost answer once held a CI machine, and the next push, for eight minutes.
      const timer = motion && setTimeout(() => {
        waiting.delete(request);
        fail(new Error(`The browser never answered ${method}`));
      }, 90000);
      waiting.set(request, { done, fail, timer });
      socket.send(JSON.stringify({ id: request, method, params }));
    }),
    on: (method, act) => heard.set(method, act),
  };
}

/** Notes the time of every frame, any main-thread holds, and visual continuity / compositor violations. */
const RECORDER = `(() => {
  const p = window.__perf = { frames: [], long: [], teleports: [], flipFlashes: [], conflicts: [], nonComposited: [] };
  const tracked = new WeakMap();
  const flipHistory = new WeakMap();
  const turned = new WeakMap();
  const animated = new WeakMap();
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

  const moving = (anim) => window.__moving ? window.__moving(anim) : anim.playState === 'running';
  const labelOf = (el) => el.dataset?.card || el.closest?.('[data-card]')?.dataset?.card || el.className?.toString().split(' ')[0] || el.tagName;

  const tick = (now) => {
    p.frames.push(now);
    const t0 = p.frames[0];
    const at = Math.round(now - t0);

    // Looking for these takes long enough on a slowed thread to spoil its timing. The motion check covers them.
    if (${Boolean(phone)}) return requestAnimationFrame(tick);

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

    // A turn cut short leaves the back for the front with nothing in between.
    for (const card of document.querySelectorAll('.monster-flipper')) {
      const facing = readFacing(card);
      const last = turned.get(card);
      if (last && last.facing < -0.5 && facing > 0.5 && now - last.t < 40) p.flipFlashes.push({ at, el: labelOf(card), ms: Math.round(now - last.t), cls: card.className });
      turned.set(card, { facing, t: now });
    }

    // 3. Check active Web/CSS animations for conflicting animations on the same target or non-composited properties.
    const byTarget = new Map();
    for (const anim of document.getAnimations()) {
      if (!moving(anim)) continue;
      const target = anim.effect?.target;
      if (!target) continue;
      const name = anim.animationName || (anim.transitionProperty ? 'transition' : 'waapi');
      // What an animation moves never changes, and asking is slow, so ask once.
      let props = animated.get(anim.effect);
      if (!props) {
        props = new Set();
        for (const kf of anim.effect.getKeyframes?.() || []) {
          for (const k of Object.keys(kf)) {
            if (k !== 'offset' && k !== 'computedOffset' && k !== 'easing' && k !== 'composite') props.add(k);
          }
        }
        animated.set(anim.effect, props);
        for (const k of props) {
          const key = labelOf(target) + ':' + k + ':' + name;
          if (BANNED_PROPS.has(k) && !seenNonComp.has(key)) {
            seenNonComp.add(key);
            p.nonComposited.push({ at, el: labelOf(target), prop: k, name });
          }
        }
      }
      // An element's ::before and ::after move apart from it and from each other.
      const parts = byTarget.get(target) ?? byTarget.set(target, new Map()).get(target);
      const part = anim.effect.pseudoElement ?? '';
      if (!parts.has(part)) parts.set(part, []);
      parts.get(part).push({ name, props, adds: anim.effect.composite === 'add' });
    }
    for (const [target, parts] of byTarget) for (const anims of parts.values()) {
      if (anims.length < 2) continue;
      for (let i = 0; i < anims.length; i++) {
        for (let j = i + 1; j < anims.length; j++) {
          // One that adds to the other moves with it, so neither is lost.
          if (anims[i].adds || anims[j].adds) continue;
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

const TRACE = ['cc,benchmark', 'blink.user_timing', 'disabled-by-default-devtools.timeline.frame', 'disabled-by-default-devtools.timeline'];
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

/** The share of the whole processor in use, at its fullest over any second, until told to stop. */
function watchProcessor() {
  const total = () => os.cpus().reduce((sum, { times }) => ({ idle: sum.idle + times.idle, all: sum.all + Object.values(times).reduce((a, b) => a + b) }), { idle: 0, all: 0 });
  let last = total();
  let fullest = 0;
  const timer = setInterval(() => {
    const now = total();
    fullest = Math.max(fullest, 1 - (now.idle - last.idle) / (now.all - last.all));
    last = now;
  }, 1000);
  return () => { clearInterval(timer); return fullest; };
}
/** The game itself needs well under half of it, so past this something else is at work. */
const FULL = Number(args.full ?? 0.8);
/** How often a scene plays before the gate gives up on a quiet moment. */
const TRIES = 4;

/** How long the page's main thread worked in each refresh, in milliseconds, from the start of the scene. */
function workIn(events, refresh) {
  const mark = events.find((e) => e.name === 'scene-start');
  const end = events.find((e) => e.name === 'scene-end')?.ts ?? Infinity;
  const each = [];
  for (const e of events) {
    if (e.name !== 'RunTask' || e.pid !== mark.pid || e.tid !== mark.tid || e.ts < mark.ts || e.ts > end) continue;
    // One long task fills several refreshes.
    for (let from = (e.ts - mark.ts) / 1000, left = e.dur / 1000; left > 0;) {
      const at = Math.floor(from / refresh);
      const part = Math.min(left, (at + 1) * refresh - from) || left;
      each[at] = (each[at] ?? 0) + part;
      from += part;
      left -= part;
    }
  }
  return Array.from(each, (ms) => ms ?? 0);
}

let failed = false;
let stopped = false;
let unsure = false;
try {
  const { send, on } = await connect();
  await send('Page.enable');
  await send('Runtime.enable');
  // The layout check plays with motion reduced and the sound off, so a mistake in either shows only here.
  const errors = [];
  on('Runtime.exceptionThrown', ({ exceptionDetails: { exception, text } }) => errors.push((exception?.description ?? text).split('\n').slice(0, 2).join(' ')));
  await send('Emulation.setFocusEmulationEnabled', { enabled: true });
  // A headless window's own frame would take some of the height.
  if (phone) {
    await send('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: HEIGHT, deviceScaleFactor: 3, mobile: true });
    await send('Emulation.setTouchEmulationEnabled', { enabled: true });
  }
  if (motion) {
    await send('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: HEIGHT, deviceScaleFactor: 1, mobile: false });
    await send('Page.addScriptToEvaluateOnNewDocument', { source: STEPPER });
    // Nothing may move by the browser's own clock. On a busy machine a new animation could otherwise run to its end
    // before the hand-turned clock took hold of it, and the card it carried seemed to jump.
    await send('Animation.enable');
    await send('Animation.setPlaybackRate', { playbackRate: 0 });
  }
  const run = async (expression) => {
    const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  };
  const load = async (page = '') => {
    let timer;
    const loaded = new Promise((r, fail) => {
      on('Page.loadEventFired', r);
      if (motion) timer = setTimeout(() => fail(new Error(`The page never loaded: ${page || 'the game'}`)), 30000);
    });
    loaded.catch(() => {});
    try {
      await send('Page.navigate', { url: url + page });
      await loaded;
    } finally {
      clearTimeout(timer);
    }
  };

  /** Lets the game's time pass: by itself, or a frame at a time when the clock is turned by hand. */
  const pass = motion ? (ms) => run(`__steps(${Math.max(1, Math.round(ms * 60 / 1000))})`) : wait;

  /**
   * Lets the game's time pass until this is true of the page, for at most this many frames. It never leaves the page
   * between looks, so use it for something the game is getting to, not for a file still on its way.
   */
  const passUntil = (truth, each = 1, most = 3000) => run(`(async () => {
    for (let left = ${most}; left > 0 && !(${truth}); left -= ${each}) await __steps(${each});
  })()`);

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
        if (el.closest('dialog')?.getAnimations().some(a => window.__moving ? window.__moving(a) : a.playState === 'running')) return null;
        const r = el.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      })()`);
      if (at) return at;
      if (motion) await pass(1);
      await wait(motion ? 15 : 100);
    }
    const { data } = await send('Page.captureScreenshot');
    const shot = path.join(os.tmpdir(), `curiosa-perf-failed-${process.pid}.png`);
    fs.writeFileSync(shot, Buffer.from(data, 'base64'));
    throw new Error(`Could not find ${selector} ${text}. The page looked like ${shot}`);
  };
  const moveTo = async (to) => {
    const from = pointer;
    for (let i = 1; i <= 8; i++) {
      pointer = { x: from.x + (to.x - from.x) * i / 8, y: from.y + (to.y - from.y) * i / 8 };
      await mouse('mouseMoved');
      await pass(12);
    }
  };
  const hands = {
    idle: pass,
    rehearsal: () => find('.rehearsal'),
    // A timer can fire while the compositor is still blocked. Record the gap
    // through the next paint before stopping the frame recorder.
    painted: () => run(`new Promise(resolve => requestAnimationFrame(() =>
      requestAnimationFrame(() => resolve(Boolean(document.querySelector('.rehearsal'))))))`),
    laid: () => find('.card-fan .p-card'),
    /** Until the hand just played has been counted and the table has settled. */
    scored: async () => {
      const start = Date.now();
      await pass(1000);
      if (motion) await passUntil("!document.querySelector('.felt-arena.is-casting')", 3);
      while (await run("Boolean(document.querySelector('.felt-arena.is-casting'))")) await pass(50);
      counted.push(Date.now() - start);
      await pass(800);
    },
    until: async (selector) => {
      if (motion) await passUntil(`document.querySelector(${JSON.stringify(selector)})`);
      return find(selector);
    },
    move: async (...where) => moveTo(await find(...where)),
    press: async (...where) => {
      await run(`performance.mark(${JSON.stringify('press ' + where.join(' '))})`);
      await moveTo(await find(...where));
      await mouse('mousePressed', { button: 'left', buttons: 1, clickCount: 1 });
      await pass(40);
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
        await pass(110);
      }
      await pass(200);
    },
  };

  if ('calibrate' in args) {
    // As Chrome's own calibration does it: find how far to slow this machine until it scores what a real phone does.
    // The scores are Chrome's, for a Moto G Power 2022 and a Pixel 5. The work is making strings and copying lists.
    const PHONES = { budget: 264, middling: 1000 };
    await send('Page.navigate', { url: 'about:blank' });
    await wait(500);
    await run(`window.score = () => {
      const pace = (work) => { const from = Date.now(); let n = 0; while (n % 10 || Date.now() - from < 200) work(n++); return n / 10 / ((Date.now() - from) / 1000); };
      const a = Array.from({ length: 100000 }, (_, i) => i), b = [...a];
      const strings = pace(() => { let s = ''; for (let i = 0; i < 10000; i++) s += 'a'; if (s.length === 1) throw s; });
      const copies = pace((n) => { const [from, to] = n % 2 ? [a, b] : [b, a]; for (let i = 0; i < from.length; i++) to[i] = from[i]; });
      return (strings + copies) / 2;
    }`);
    const score = async (rate) => {
      await send('Emulation.setCPUThrottlingRate', { rate });
      return run('score()');
    };
    await score(1);
    for (let look = 1; look <= Number(args.rounds ?? 3); look++) {
      const own = await score(1);
      const found = [];
      for (const [phone, wanted] of Object.entries(PHONES)) {
        let [low, high] = [1, own / wanted * 2];
        for (let i = 0; i < 9; i++) {
          const rate = (low + high) / 2;
          if (await score(rate) < wanted) high = rate;
          else low = rate;
        }
        found.push(`${phone} ${((low + high) / 2).toFixed(1)} times`);
      }
      console.log(`This machine scores ${own.toFixed(0)}. To match a phone, slow it: ${found.join(', ')}`);
    }
    await send('Emulation.setCPUThrottlingRate', { rate: 1 });
    names.length = 0;
  }

  // Saves need a page of the game's address, but the game itself would start loading.
  await load('favicon.svg');
  const profile = JSON.stringify({ ...completeProfile(), stats: { ...completeProfile().stats, runs: 9 } });
  /** Opens the title with the scene's own save. */
  const open = async (name) => {
    await run(`for (const key of ['profile', 'run', 'preferences']) localStorage.removeItem('curiosa.' + key);
      ${name === 'first' ? '' : `localStorage.setItem('curiosa.profile', ${JSON.stringify(profile)});`}
      ${SAVES[name] ? `localStorage.setItem('curiosa.run', ${JSON.stringify(save(SAVES[name]))});` : ''}`);
    // A new player's first opponent is drawn at random, and some hold cards still. This keeps it the same one.
    const drawn = name === 'first' && (await send('Page.addScriptToEvaluateOnNewDocument', { source: 'Math.random = () => 0.5' })).identifier;
    await load();
    if (drawn) await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: drawn });
    const opening = Date.now();
    await find('.menu-item');
    if (args.slow) await send('Emulation.setCPUThrottlingRate', { rate: Number(args.slow) });
    await pass(Number(args.settle ?? 1200));
    return Date.now() - opening;
  };
  const startTrace = async (categories) => {
    const events = [];
    on('Tracing.dataCollected', ({ value }) => { for (const e of value) events.push(e); });
    await send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: categories } });
    return async () => {
      const traced = new Promise((r) => on('Tracing.tracingComplete', r));
      await send('Tracing.end');
      await traced;
      return events;
    };
  };
  /** How many frames of the plain moving square never appeared. */
  const control = async () => {
    await load('control');
    await wait(400);
    const stop = await startTrace(TRACE);
    await run("performance.mark('scene-start')");
    await wait(1500);
    await run("performance.mark('scene-end')");
    return droppedIn(await stop()).length;
  };
  const everything = [];
  let dropped = 0;
  const totals = { teleports: 0, flipFlashes: 0, conflicts: 0, nonComposited: 0, long: 0 };
  const gateFailures = [];
  const unsettled = [];
  const gate = 'gate' in args;
  if (motion && args.against) {
    await send('Performance.enable');
    const old = path.resolve(args.against);
    const builds = { old: await serve(old), new: url };
    const LOOKS = Number(args.rounds ?? 2);
    // Counts repeat almost exactly. Times wander, so they need more of a change to mention.
    const MEASURES = [
      ['Layouts', 'LayoutCount', 1.1, 20], ['Style passes', 'RecalcStyleCount', 1.1, 20],
      ['Script ms', 'ScriptDuration', 1.3, 40], ['Layout ms', 'LayoutDuration', 1.3, 40], ['Style ms', 'RecalcStyleDuration', 1.3, 40],
    ];
    const found = {};
    for (let look = 0; look < LOOKS; look++) for (const name of names) for (const build of look % 2 ? ['new', 'old'] : ['old', 'new']) {
      url = builds[build];
      await load('favicon.svg');
      await open(name);
      const metrics = async () => Object.fromEntries((await send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));
      const from = await metrics();
      await SCENES[name](hands);
      const to = await metrics();
      for (const [, key] of MEASURES) ((found[name] ??= {})[key] ??= { old: [], new: [] })[build].push((to[key] - from[key]) * (key.endsWith('Duration') ? 1000 : 1));
    }
    // Other work on the machine can only add to a figure, so the least of them is nearest the truth.
    const least = (list) => Math.min(...list);
    const code = (dist) => fs.readdirSync(path.join(dist, 'assets')).filter((f) => /\.(js|css)$/.test(f)).reduce((sum, f) => sum + fs.statSync(path.join(dist, 'assets', f)).size, 0) / 1024;
    const rows = part === 1 ? [['all', 'Code KB', code(old), code(DIST), 1.05, 10]] : [];
    for (const name of names) for (const [label, key, times, margin] of MEASURES) rows.push([name, label, least(found[name][key].old), least(found[name][key].new), times, margin]);
    console.log('| Scene | Measure | Before | Now | Change |\n| --- | --- | ---: | ---: | ---: |');
    const heavier = [];
    for (const [name, label, was, is, times, margin] of rows) {
      const more = is > was * times && is - was > margin;
      const change = `${is >= was ? '+' : ''}${(100 * (is - was) / (was || 1)).toFixed(0)}%`;
      console.log(`| ${name} | ${label} | ${was.toFixed(0)} | ${is.toFixed(0)} | ${change}${more ? ' heavier' : ''} |`);
      if (more) heavier.push(`${name}: ${label} ${was.toFixed(0)} to ${is.toFixed(0)}`);
    }
    // GitHub shows these beside the run.
    if (heavier.length) console.error(`${process.env.CI ? '::warning title=The game does more work::' : '\nMore work than before: '}${heavier.join(', ')}`);
    names.length = 0;
  }
  if (motion && names.length && !('lane' in args)) console.log(HEADING);
  if (!motion && names.length) console.log(`${WIDTH} by ${HEIGHT} window${args.slow ? `, processor slowed ${args.slow} times` : ''}, system load ${os.loadavg()[0].toFixed(1)} over ${os.cpus().length} cores\n`);
  if (!motion && names.length) console.log('scene       frames     Hz   1% low    worst   late  dropped  jumps  flash  confl  paint   busy');
  for (let round = 1; round <= ROUNDS; round++) {
    // A scene goes back on the list until it has been seen on a quiet machine. One that fails there gets another
    // look, since a fault of the game's own comes back.
    const queue = names.map((name) => ({ name, tries: 0, seen: [] }));
    for (let turn = queue.shift(); turn; turn = queue.shift()) {
      const { name } = turn;
      const before = gate ? await control() : 0;
      const opened = await open(name);

      if (motion) {
        await run(RECORDER);
        await SCENES[name](hands);
        const { frames, teleports, flipFlashes, conflicts, nonComposited } = await run('window.__perf');
        console.log(`${name.padEnd(10)} ${String(frames.length).padStart(7)} ${[teleports, flipFlashes, conflicts, nonComposited].map((found) => String(found.length).padStart(6)).join(' ')}`);
        for (const error of new Set(errors.splice(0))) gateFailures.push(`${name}: ${error}`);
        for (const t of teleports) gateFailures.push(`${name}: ${t.el} jumped ${t.dist}px in one frame, at ${t.at}ms`);
        for (const f of flipFlashes) gateFailures.push(`${name}: ${f.el} flipped and back within ${f.ms}ms, at ${f.at}ms`);
        for (const c of conflicts) gateFailures.push(`${name}: ${c.a} and ${c.b} both animate ${c.prop} on ${c.el}, at ${c.at}ms`);
        for (const n of nonComposited) gateFailures.push(`${name}: ${n.name} animates ${n.prop} on ${n.el}, at ${n.at}ms`);
        continue;
      }

      const processor = watchProcessor();
      const stopTrace = await startTrace(args.trace ? FULL_TRACE : TRACE);
      await run(`${RECORDER}; performance.mark('scene-start')`);
      await SCENES[name](hands);
      const { frames, long, teleports, flipFlashes, conflicts, nonComposited } = await run(`performance.mark('scene-end'); window.__perf`);
      const events = await stopTrace();
      const fullest = processor();
      if (args.slow) await send('Emulation.setCPUThrottlingRate', { rate: 1 });
      if (args.trace) fs.writeFileSync(args.trace.replace(/(\.json)?$/, `-${name}.json`), JSON.stringify({ traceEvents: events }));

      const s = summarize(frames);
      const drops = droppedIn(events);
      // "busy" is the main thread's share of a refresh in the busiest hundredth of them.
      const refresh = 1000 / s.hz;
      const work = workIn(events, refresh);
      const busiest = [...work].sort((a, b) => b - a)[Math.floor(work.length / 100)] / refresh;
      everything.push(...frames.slice(1).map((t, i) => t - frames[i]));
      dropped += drops.length;
      totals.teleports += teleports.length;
      totals.flipFlashes += flipFlashes.length;
      totals.conflicts += conflicts.length;
      totals.nonComposited += nonComposited.length;
      totals.long += long.length;
      console.log(`${name.padEnd(10)} ${String(s.frames).padStart(7)} ${s.hz.toFixed(1).padStart(6)} ${s.low.toFixed(1).padStart(8)} ${`${s.worst.toFixed(1)}ms`.padStart(8)} ${String(s.late.length).padStart(6)} ${String(drops.length).padStart(8)} ${String(teleports.length).padStart(6)} ${String(flipFlashes.length).padStart(6)} ${String(conflicts.length).padStart(6)} ${String(nonComposited.length).padStart(6)} ${`${Math.round(busiest * 100)}%`.padStart(6)}`);
      if (gate) {
        const minLow = args.slow && !phone ? s.hz * 0.8 : s.hz * 0.92;
        const faults = [];
        if (s.low < minLow) faults.push(`1% low ${s.low.toFixed(1)} Hz < ${minLow.toFixed(1)} Hz`);
        if ((!args.slow || phone) && drops.length > 0) faults.push(`${drops.length} compositor-dropped frame(s)`);
        if (args.slow && !phone && drops.length > Math.max(3, Math.ceil(s.frames * 0.01))) faults.push(`${drops.length} dropped frames under ${args.slow}x throttle`);
        if (teleports.length > 0) faults.push(`${teleports.length} visual teleport(s)`);
        if (flipFlashes.length > 0) faults.push(`${flipFlashes.length} 3D flip flash(es)`);
        if (conflicts.length > 0) faults.push(`${conflicts.length} conflicting simultaneous animation(s)`);
        if (nonComposited.length > 0) faults.push(`${nonComposited.length} non-composited paint/layout animation(s)`);
        if (phone?.spare && busiest > 1 - phone.spare) faults.push(`the main thread is ${Math.round(busiest * 100)}% busy in its busiest frames, over ${100 - phone.spare * 100}%`);
        turn.tries += 1;
        const after = await control();
        // Drawn without a fault is good news however busy the machine was, and clashing animations clash at any speed.
        const busy = faults.length > 0 && !conflicts.length && !nonComposited.length && (before + after > 0 || fullest > FULL);
        if (busy) console.log(`  too busy to judge: the plain square dropped ${before + after}, processor ${Math.round(fullest * 100)}% full`);
        else turn.seen.push(faults);
        const bad = turn.seen.filter((found) => found.length);
        if (bad.length === 2) gateFailures.push(`${name}: ${bad.map((found) => found.join(', ')).join('; and again ')}`);
        else if (bad.length || !turn.seen.length) {
          if (turn.seen.length > bad.length) console.log('  smooth this time, so the fault before it was a passing one');
          else if (turn.tries < TRIES) queue.push(turn);
          else unsettled.push(name);
        }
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
  const all = motion || !everything.length ? null : summarize([0, ...everything.map((gap) => (clock += gap))]);
  if (all) console.log(`\nAll scenes: 1% low ${all.low.toFixed(1)} at ${all.hz.toFixed(1)} Hz, ${all.late.length} late and ${dropped} dropped of ${all.frames} frames`);
  if (all) console.log(`Continuity & compositor: ${totals.teleports} teleports, ${totals.flipFlashes} flip flashes, ${totals.conflicts} conflicts, ${totals.nonComposited} non-composited`);
  if ((gate || motion) && gateFailures.length > 0) {
    failed = true;
    console.error(motion ? '\nMotion check failed:' : '\nSmoothness gate failed:');
    for (const msg of gateFailures) console.error(`  - ${msg}`);
  }
  if (unsettled.length) {
    unsure = true;
    console.log(`\nInconclusive: this machine was too busy to judge ${unsettled.join(', ')}. That is not a fault in the game. Try again when it is quiet.`);
  } else if (gate && !gateFailures.length) console.log('\nSmooth.');
} catch (error) {
  stopped = motion;
  failed = true;
  console.error(error);
} finally {
  browser.kill();
  const stuck = setTimeout(() => browser.kill('SIGKILL'), 5000);
  for (const server of servers) server.close();
  await exited;
  clearTimeout(stuck);
  if (cold) {
    const caches = execFileSync('getconf', ['DARWIN_USER_CACHE_DIR'], { encoding: 'utf8' }).trim();
    for (const name of [nickname, `${nickname}.helper`]) fs.rmSync(path.join(caches, name), { recursive: true, force: true });
  }
  if (cold) fs.rmSync(path.join(home, `${nickname}.app`), { recursive: true, force: true });
  if (!args.home) fs.rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
process.exit(stopped ? STOPPED : failed ? 1 : unsure ? 2 : 0);
