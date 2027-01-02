import type { Bounty } from './game/run';
import { sfx } from './audio';
import { haptic } from './haptics';
import { middle } from './juice';
import { prefersReducedMotion, released } from './motion';
import coinSheet from './assets/effects/coin.webp';

/*
 * What a fight paid falls on the felt as coins. The sheet holds one modelled coin at 13 tilts and 24 headings, lit
 * from the upper left, so a coin turns in the room's light.
 * scripts/coin.py draws it. The eye looks down on the cloth, leaning back a little.
 */
const CELL = 128;
const TILTS = [0, 3, 7, 12, 18, 26, 35, 45, 55, 65, 75, 83, 90];
const HEADINGS = 24;
const LEAN = Math.sin((33 * Math.PI) / 180);
const FLAT = Math.cos((33 * Math.PI) / 180);
/** A coin's width in its cell. */
const FIT = 0.86;

/** How a coin falls: how high it bounces, how long it rings on its edge, and how it leans as it does. */
interface Fall { bounces: [height: number, ms: number][]; ring: number; lean: number; lively?: boolean }
const LOOSE: Fall = { bounces: [[34, 190], [9, 100]], ring: 430, lean: 30, lively: true };
const STACKED: Fall = { bounces: [[7, 90]], ring: 80, lean: 7 };
const sheet = new Image();
sheet.fetchPriority = 'low';
sheet.src = coinSheet;

/** A coin's width on the felt, before the window is taken into account. */
const WIDE = 54;
/** Each full five stands in a stack, and the rest lie loose. Past this many, each coin is worth more than a dollar. */
const FIVE = 5;
const MOST = 25;
const FALL_MS = 400;
/** When each lot sets out, and how far apart its coins may leave. */
const LOTS_AT = [0, 110, 200];
const EVERY = 42;
const POUR = 380;
const SWEEP_AT = 1150;
const SWEEP_MS = 400;
export const PAYDAY_MS = SWEEP_AT + SWEEP_MS + 210;

interface Coin {
  from: [number, number]; to: [number, number]; start: number; worth: number;
  /** How high it rests, in the air over the cloth, and the slant it rests at. */
  level: number; slant: number; heading: number; turns: number; spin: number; order: number; fall: Fall;
}
interface Pose { x: number; y: number; z: number; tilt: number; heading: number; size: number; fade: number }

const luck = (n: number) => { const s = Math.sin(n * 127.1 + 31.7) * 43758.5453; return s - Math.floor(s); };

/** Where a coin is, this long after it set out. Heights are over the cloth, in pixels. */
function pose(c: Coin, t: number, radius: number): Pose {
  const { fall } = c;
  const thick = radius * 0.145;
  const resting = { x: c.to[0], y: c.to[1], z: c.level, tilt: c.slant, heading: c.heading, size: 1, fade: 1 };
  const way = (share: number): [number, number] => [c.from[0] + (c.to[0] - c.from[0]) * share, c.from[1] + (c.to[1] - c.from[1]) * share];
  const over = (tilt: number) => c.level + radius * Math.sin((tilt * Math.PI) / 180) + thick * (Math.cos((tilt * Math.PI) / 180) - 1);
  const landing = fall.bounces.length ? 0.86 : 1;
  if (t < FALL_MS) {
    const s = t / FALL_MS;
    const [x, y] = way(landing * s);
    // It is thrown up out of the opponent, then falls.
    const z = 70 * (1 - s) + 4 * (150 + 50 * luck(c.order)) * s * (1 - s);
    const end = fall.lean + 12;
    const tilt = end + 360 * c.turns * (1 - s);
    return { x, y, z: z + over(end) * s, tilt, heading: c.heading + c.spin * (1 - s), size: 1, fade: Math.min(1, s * 8) };
  }
  t -= FALL_MS;
  let share = landing;
  let lean = fall.lean + 12;
  for (let i = 0; i < fall.bounces.length; i++) {
    const [high, ms] = fall.bounces[i]!;
    const last = i === fall.bounces.length - 1;
    const nextShare = last ? 1 : share + (1 - share) * 0.72;
    const nextLean = last ? fall.lean : lean - 6;
    // A lively coin turns right over once off the cloth.
    const flip = i === 0 && fall.lively ? 180 : 0;
    if (t < ms) {
      const s = t / ms;
      const [x, y] = way(share + (nextShare - share) * s);
      const tilt = lean + (nextLean + flip - lean) * s;
      return { x, y, z: over(lean + (nextLean - lean) * s) + 4 * high * s * (1 - s), tilt, heading: c.heading + 50 * s * (i + 1), size: 1, fade: 1 };
    }
    t -= ms;
    share = nextShare;
    lean = nextLean;
  }
  if (t < fall.ring) {
    // It rolls round its edge, faster and faster as it lies down.
    const s = t / fall.ring;
    const tilt = c.slant + (fall.lean - c.slant) * (1 - s) ** 1.25;
    const rounds = fall.lively ? 620 : 200;
    return { ...resting, z: over(tilt - c.slant), tilt, heading: c.heading + rounds * s ** 1.5 };
  }
  return resting;
}

interface Place { at: [number, number]; level: number; slant: number; heading: number; stacked?: boolean }

/** How wide a lot lies, in coins. */
const breadth = (n: number) => {
  const loose = n % FIVE;
  return Math.floor(n / FIVE) * 1.14 + (loose > 1 ? 2 : loose);
};

/** Full fives stand in stacks, and what is left lies loose to their right, a little nearer. */
function layOut(n: number, x: number, floor: number, wide: number): Place[] {
  const stacks = Math.floor(n / FIVE);
  const loose = n % FIVE;
  const left = x - (breadth(n) * wide) / 2;
  const standing = Array.from({ length: stacks * FIVE }, (_, i): Place => {
    const stack = Math.floor(i / FIVE);
    return {
      at: [left + (stack * 1.14 + 0.57) * wide + (luck(i * 3 + n) - 0.5) * wide * 0.13, floor + wide * (stack % 2 ? 0.02 : 0.14)],
      level: (i % FIVE) * wide * 0.2, slant: 0, heading: 0, stacked: true,
    };
  });
  const middleOfLoose = left + (stacks * 1.14 + (loose > 1 ? 1 : 0.5)) * wide;
  return [...standing, ...strew(loose, stacks ? middleOfLoose : x, floor + (stacks ? wide * (loose === 1 ? 0.42 : 0.24) : 0), wide)];
}

/** They spread from the middle, and later ones lie a little over the first. */
function strew(n: number, x: number, floor: number, wide: number): Place[] {
  return Array.from({ length: n }, (_, i) => {
    const out = n === 1 ? 0 : wide * 0.47 * Math.sqrt(i + 0.35);
    const angle = i * 2.4 + n * 1.3;
    const lies = i > 2 || (i > 0 && luck(i * 7 + n) > 0.6);
    return { at: [x + Math.cos(angle) * out * 1.16, floor + Math.sin(angle) * out * 0.72], level: lies ? wide * 0.07 : 0, slant: lies ? 7 + 4 * luck(i + 9) : 0, heading: luck(i * 5 + n) * 360 };
  });
}

/** What a fight paid bursts out of the opponent, lies counted on the felt, and is swept into the purse. */
export function payday(bounty: Bounty, speed: () => number) {
  const pace = speed();
  const table = document.querySelector('main.felt-table');
  const foe = table?.querySelector('.monster-card');
  const purse = table?.querySelector('.run-progress-gold');
  if (!table || !foe || !purse || prefersReducedMotion()) return;
  const lots = ([
    ['Bounty', bounty.reward + bounty.mintingBonus],
    ['Plays', bounty.unusedPlays],
    ['Interest', bounty.interest],
  ] as const).filter(([, worth]) => worth > 0);
  const room = document.createElement('div');
  room.className = 'payday';
  room.setAttribute('aria-hidden', 'true');
  const canvas = document.createElement('canvas');
  room.append(canvas);
  table.append(room);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const [W, H] = [window.innerWidth, window.innerHeight];
  const sharp = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = W * sharp;
  canvas.height = H * sharp;
  let wide = W < 651 ? 40 : WIDE * Math.min(1.25, Math.max(0.85, H / 760));
  // Lots lie as far apart as their own widths ask, and the coins shrink a little if a narrow screen can't hold them.
  const spans = () => lots.map(([, worth]) => Math.max(breadth(Math.min(MOST, worth)) * wide, W < 651 ? 74 : 92));
  const gap = W < 651 ? 20 : wide * 1.1;
  const needs = () => spans().reduce((sum, span) => sum + span, gap * (lots.length - 1));
  while (needs() > W - 24 && wide > 24) wide -= 1;
  const radius = wide / 2;
  let edge = (W - needs()) / 2;
  const floor = H * 0.535;
  const [fx, fy] = middle(foe);
  const [px, py] = middle(purse);
  const count = purse.childNodes[1];
  const total = lots.reduce((sum, [, worth]) => sum + worth, 0);
  const coins: Coin[] = [];
  const moves: Animation[] = [];
  const heard: { at: number; play: () => void }[] = [];
  lots.forEach(([name, worth], lot) => {
    const span = spans()[lot]!;
    const x = edge + span / 2;
    edge += span + gap;
    const n = Math.min(MOST, worth);
    const every = Math.min(EVERY, POUR / n);
    const at = LOTS_AT[lot]!;
    layOut(n, x, floor, wide).forEach((place, i) => {
      const seed = lot * 30 + i;
      coins.push({
        from: [fx + (luck(seed) - 0.5) * foe.clientWidth * 0.32, fy + luck(seed + 50) * foe.clientHeight * 0.3],
        to: place.at, start: at + i * every, worth: worth / n, level: place.level, slant: place.slant, heading: place.heading,
        turns: 1 + Math.round(luck(seed + 8)), spin: 60 + 160 * luck(seed + 3), order: seed, fall: place.stacked ? STACKED : LOOSE,
      });
    });
    const label = document.createElement('div');
    label.className = 'payday-lot';
    label.style.left = `${x}px`;
    label.style.top = `${floor + wide * 1.25}px`;
    const [sum, word] = [document.createElement('b'), document.createElement('span')];
    sum.textContent = `$${worth}`;
    word.textContent = name;
    label.append(sum, word);
    room.append(label);
    moves.push(released(label.animate([
      { opacity: 0, scale: '0.5', easing: 'cubic-bezier(0.2, 1.5, 0.4, 1)' }, { opacity: 1, scale: '1' },
    ], { duration: 260 * pace, delay: (at + FALL_MS) * pace, fill: 'backwards' })), label.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200 * pace, delay: (SWEEP_AT + lot * 40) * pace, fill: 'forwards' }));
    heard.push({ at: at + FALL_MS, play: () => (lot ? sfx.coinIn(lot * 2) : sfx.payout()) });
  });

  // A soft round shadow, drawn once.
  const shade = document.createElement('canvas');
  shade.width = shade.height = 64;
  const ink = shade.getContext('2d')!;
  const soft = ink.createRadialGradient(32, 32, 0, 32, 32, 32);
  soft.addColorStop(0, 'rgb(0 0 0 / 0.95)');
  soft.addColorStop(0.62, 'rgb(0 0 0 / 0.8)');
  soft.addColorStop(1, 'rgb(0 0 0 / 0)');
  ink.fillStyle = soft;
  ink.fillRect(0, 0, 64, 64);

  const leaves = coins.map((_, i) => SWEEP_AT + i * Math.min(13, 190 / coins.length));
  const landed = new Set<number>();
  let shown = bounty.from;
  let inPurse = 0;
  // Its own clock, so a hurried table hurries the coins too.
  let now = 0;
  let last = performance.now();
  const draw = () => {
    if (!room.isConnected) return;
    const at = performance.now();
    now += (at - last) / speed();
    last = at;
    for (const move of moves) if (move.playbackRate !== pace / speed()) move.updatePlaybackRate(pace / speed());
    while (heard.length && now >= heard[0]!.at) heard.shift()!.play();
    ctx.setTransform(sharp, 0, 0, sharp, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const poses = coins.map((c, i): (Pose & { lifted: number }) | null => {
      const t = now - c.start;
      if (t < 0) return null;
      const gone = (now - leaves[i]!) / SWEEP_MS;
      if (gone >= 1) return null;
      const p = pose(c, t, radius);
      if (t > FALL_MS && !landed.has(i)) {
        landed.add(i);
        haptic.tick(false);
      }
      if (gone <= 0) return { ...p, lifted: 0 };
      // One sweep of the hand takes them, tumbling, and they shrink to the purse's own coin.
      const e = gone * gone * (3 - 2 * gone) * 0.5 + gone ** 2.2 * 0.5;
      const arc = Math.sin(Math.PI * gone);
      return {
        x: p.x + (px - p.x) * e, y: p.y + (py - p.y) * e, z: p.z * (1 - e) + arc * 70, tilt: p.tilt + 540 * e, heading: p.heading + 70 * gone,
        size: 1 - 0.68 * e, fade: 1, lifted: e,
      };
    });
    const order = poses.map((p, i) => ({ p, i })).filter((o): o is { p: Pose & { lifted: number }; i: number } => o.p !== null);
    for (const { p } of order) {
      // The light falls from the upper left, so a high coin's shadow lies off to the lower right, wide and faint.
      const low = Math.max(0, 1 - p.z / 230);
      const r = radius * p.size * (1.12 + (1 - low) * 0.6);
      const lean = Math.abs(Math.cos((p.tilt * Math.PI) / 180));
      ctx.globalAlpha = p.fade * (0.1 + 0.5 * low * low) * (1 - 0.85 * p.lifted);
      ctx.drawImage(shade, p.x + p.z * 0.34 + 3 - r, p.y + p.z * 0.3 + 6 - r * FLAT * (0.45 + 0.55 * lean), r * 2, r * 2 * FLAT * (0.45 + 0.55 * lean));
    }
    // What lies on the cloth is drawn first, and what is in the air over it.
    order.sort((a, b) => (a.p.z > radius * 1.6 ? 1 : 0) - (b.p.z > radius * 1.6 ? 1 : 0) || a.i - b.i);
    for (const { p } of order) {
      let tilt = ((p.tilt % 180) + 180) % 180;
      let heading = p.heading;
      if (tilt > 90) { tilt = 180 - tilt; heading += 180; }
      let row = 0;
      TILTS.forEach((at, i) => { if (Math.abs(at - tilt) < Math.abs(TILTS[row]! - tilt)) row = i; });
      const column = row ? ((Math.round(heading / (360 / HEADINGS)) % HEADINGS) + HEADINGS) % HEADINGS : 0;
      const across = (wide / FIT) * p.size * (1 + p.z / 850);
      ctx.globalAlpha = p.fade;
      ctx.drawImage(sheet, column * CELL, row * CELL, CELL, CELL, p.x - across / 2, p.y - p.z * LEAN - across / 2, across, across);
    }
    ctx.globalAlpha = 1;
    while (inPurse < coins.length && now >= leaves[inPurse]! + SWEEP_MS) {
      shown += coins[inPurse]!.worth;
      inPurse++;
      if (count) count.nodeValue = String(Math.round(inPurse === coins.length ? bounty.from + total : shown));
      if (inPurse % 3 === 1) sfx.coinIn(Math.min(8, inPurse / 3));
      if (inPurse % 2 === 1) released(purse.animate([{ scale: '1' }, { scale: '1.28' }, { scale: '1' }], { duration: 150 * speed() }));
    }
    if (inPurse < coins.length) requestAnimationFrame(draw);
    else room.remove();
  };
  void sheet.decode().then(draw, draw);
}
