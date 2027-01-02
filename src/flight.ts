import { prefersReducedMotion, released } from './motion';

/** How long something takes to cross the table, at normal speed. */
export const FLIGHT_MS = 380;

const LIFT = 'cubic-bezier(0.3, 0, 0.2, 1)';
const SETTLE = 'cubic-bezier(0.22, 1, 0.36, 1)';

const between = (from: DOMRect, to: DOMRect) =>
  `${from.left + from.width / 2 - to.left - to.width / 2}px ${from.top + from.height / 2 - to.top - to.height / 2}px`;

interface Copied { source: Element; from: DOMRect; host: Element }

function layCopy({ source, from, host }: Copied) {
  const ghost = source.cloneNode(true) as HTMLElement;
  // What a drawing takes its colors from is found by id, so those stay.
  for (const node of [ghost, ...ghost.querySelectorAll('[id]:not(defs *), [data-curio], [data-keep], [data-linger]')]) {
    for (const name of ['id', 'data-curio', 'data-keep', 'data-linger']) node.removeAttribute(name);
  }
  // A copy starts its loops over, so a finish is told the time again.
  for (const node of ghost.querySelectorAll<HTMLElement>('[style*="--finish-at"]')) node.style.setProperty('--finish-at', `${-performance.now()}ms`);
  ghost.classList.add('is-ghost');
  ghost.setAttribute('aria-hidden', 'true');
  ghost.inert = true;
  Object.assign(ghost.style, {
    position: 'fixed', inset: 'auto', left: `${from.left}px`, top: `${from.top}px`,
    width: `${from.width}px`, height: `${from.height}px`, minWidth: '0', maxWidth: 'none', margin: '0', zIndex: '60', pointerEvents: 'none',
    transform: 'none', translate: 'none', rotate: 'none',
  });
  host.append(ghost);
  return ghost;
}

/**
 * Copies of things, each laid exactly over the place it had. They can't be pressed, read out or found by name.
 * All are laid before any is measured, so the page is laid out once and not once for each.
 */
export function copiesOf(things: Copied[]) {
  const ghosts = things.map(layCopy);
  const laid = ghosts.map((ghost) => ghost.getBoundingClientRect());
  ghosts.forEach((ghost, i) => {
    const { from } = things[i]!;
    const { left, top } = laid[i]!;
    // Inside a frame that contains fixed things, the copy is off by where that frame lies.
    if (Math.abs(left - from.left) > 0.5 || Math.abs(top - from.top) > 0.5) {
      ghost.style.left = `${from.left * 2 - left}px`;
      ghost.style.top = `${from.top * 2 - top}px`;
    }
  });
  return ghosts;
}

export const copyOf = (source: Element, from: DOMRect, host: Element) => copiesOf([{ source, from, host }])[0]!;

function thenGone(ghost: HTMLElement, trip: Animation) {
  trip.onfinish = () => ghost.remove();
  trip.oncancel = () => ghost.remove();
}

/** Something has a new place on the table. It travels there from where it lay. */
export function arriveFrom(el: Element, from: DOMRect, speedScale: number, to?: DOMRect) {
  if (prefersReducedMotion()) return;
  to ??= el.getBoundingClientRect();
  if (!from.width || !to.width) return;
  released(el.animate(
    [
      { translate: between(from, to), scale: String(from.width / to.width), zIndex: 40 },
      { translate: '0 0', scale: '1', zIndex: 40 },
    ],
    { duration: FLIGHT_MS * speedScale, easing: LIFT }
  ));
}

/**
 * Something leaves the table for a place that doesn't show it, so a copy makes the trip and sinks in.
 * `exact` puts it back over a place that does show it, at that size.
 */
export function sendTo(source: Element, target: Element | null, speedScale: number, exact = false) {
  const table = source.closest('main');
  if (!table || !target || prefersReducedMotion()) return;
  const from = source.getBoundingClientRect();
  const to = target.getBoundingClientRect();
  if (!from.width || !to.width) return;
  const radius = getComputedStyle(source).borderRadius;
  const ghost = copyOf(source, from, table);
  ghost.style.borderRadius = radius;
  const size = to.width / from.width;
  thenGone(ghost, ghost.animate(
    [
      { translate: '0 0', scale: '1', opacity: 1 },
      { opacity: 1, offset: exact ? 0.92 : 0.7 },
      { translate: between(to, from), scale: String(exact ? size : Math.min(0.6, Math.max(size, 0.2))), opacity: 0 },
    ],
    { duration: (exact ? 280 : FLIGHT_MS) * speedScale, easing: LIFT, fill: 'forwards' }
  ));
}

/**
 * Notes what lies here now. Call the answer once the table has changed: whatever is gone by then is swept off
 * in turn instead of blinking out.
 */
export function sweepLater(things: Iterable<Element>, host: Element | null, speedScale: number) {
  if (!host || prefersReducedMotion()) return () => {};
  const lying = [...things].map((node) => ({ node, from: node.getBoundingClientRect() })).filter(({ from }) => from.width);
  return () => copiesOf(lying.filter(({ node }) => !node.isConnected).map(({ node, from }) => ({ source: node, from, host }))).forEach((ghost, order) => {
    // What comes next is laid over it.
    ghost.style.zIndex = host.matches('main') ? '0' : '-1';
    thenGone(ghost, ghost.animate(
      [{ translate: '0 0', rotate: '0deg', opacity: 1 }, { translate: '0 20px', rotate: '2deg', opacity: 0 }],
      { duration: 190 * speedScale, delay: order * 18 * speedScale, easing: 'cubic-bezier(0.5, 0, 0.8, 0.4)', fill: 'both' }
    ));
  });
}

/**
 * A reagent leaves its slot, tips over each card it is given to, and is used up. `reaches` is when it gets to each card,
 * already at the game's speed. The one in the slot is out of sight meanwhile, and the answer shows it again.
 */
export function tipOver(jar: HTMLElement | null | undefined, cards: Element[], reaches: number[]) {
  const table = jar?.closest('main');
  const count = Math.min(cards.length, reaches.length);
  const last = count > 0 ? reaches[count - 1] : undefined;
  if (!jar || !table || !count || last === undefined || last <= 0 || prefersReducedMotion()) return () => {};
  const from = jar.getBoundingClientRect();
  const over = cards.slice(0, count).map((card) => {
    const to = card.getBoundingClientRect();
    return [to.left + to.width / 2 - from.left - from.width / 2, to.top - from.height * 0.45 - from.top - from.height / 2] as const;
  });
  const ghost = copyOf(jar, from, table);
  const length = last * 1.25;
  const first = reaches[0]!;
  const end = over.at(-1)!;
  thenGone(ghost, ghost.animate([
    { translate: '0 0', rotate: '0deg', scale: '1', opacity: 1, easing: LIFT },
    { translate: `${over[0]![0]}px ${over[0]![1] - 16}px`, rotate: '-14deg', scale: '1.3', opacity: 1, offset: first * 0.72 / length, easing: 'cubic-bezier(0.6, 0, 0.9, 0.5)' },
    ...over.map(([x, y], i) => ({ translate: `${x}px ${y}px`, rotate: '42deg', scale: '1.25', opacity: 1, offset: reaches[i]! / length, easing: 'ease-in-out' })),
    { translate: `${end[0]}px ${end[1] - 20}px`, rotate: '30deg', scale: '0.7', opacity: 0 },
  ], { duration: length, fill: 'both' }));
  jar.style.visibility = 'hidden';
  return () => { jar.style.visibility = ''; };
}

/** A place takes something in, or gives it up. */
export function swell(el: Element | null | undefined, to = 1.14, delay = 0) {
  if (!el || prefersReducedMotion()) return;
  released(el.animate(
    [{ scale: '1' }, { scale: String(to), offset: 0.35 }, { scale: '1' }],
    { duration: 300, delay, easing: SETTLE }
  ));
}

/** Something heavy has come down among the player's things: it squashes, and what it lies in gives a little. */
export function thump(el: Element | null | undefined, bed: Element | null | undefined) {
  if (!el || prefersReducedMotion()) return;
  released(el.animate([
    { scale: '1', easing: 'ease-out' },
    { scale: '1.09 0.9', offset: 0.22, easing: 'ease-in-out' },
    { scale: '0.97 1.04', offset: 0.55, easing: 'ease-in-out' },
    { scale: '1' },
  ], { duration: 340 }));
  released(bed?.animate([
    { translate: '0 0', easing: 'ease-out' },
    { translate: '0 9px', offset: 0.24, easing: 'ease-in-out' },
    { translate: '0 -2px', offset: 0.6, easing: 'ease-in-out' },
    { translate: '0 0' },
  ], { duration: 360 }));
}

/** It won't budge. */
export function shake(el: Element | null | undefined) {
  if (!el || prefersReducedMotion()) return;
  released(el.animate([0, -5, 5, -3, 3, 0].map((x) => ({ translate: `${x}px 0` })), { duration: 260, easing: 'ease-out' }));
}

/** A paper tag tugged and let go: it flicks over on its thread, then swings until it is still. */
export function tugged(el: Element | null | undefined) {
  if (!el || prefersReducedMotion()) return;
  released(el.animate([
    { transform: 'none' },
    { transform: 'rotate(-16deg) scale(1.06, 0.8)', offset: 0.14 },
    { transform: 'rotate(12deg) scale(1.03, 1.02)', offset: 0.34 },
    { transform: 'rotate(-7deg)', offset: 0.54 },
    { transform: 'rotate(4deg)', offset: 0.72 },
    { transform: 'rotate(-1.5deg)', offset: 0.87 },
    { transform: 'none' },
  ], { duration: 720, easing: 'ease-in-out' }));
}

/** Where coins were earned: from the opponent, by plays left on their button, or by gold already held. */
export type CoinsFrom = 'foe' | 'plays' | 'purse';

/** Coins leave where they were earned, one for each delay, and arc into the purse. */
export function pourCoins(purse: Element | null, source: CoinsFrom, delays: number[], duration: number): Animation[] {
  const table = document.querySelector('main:not([inert] *)');
  if (!table || !purse || prefersReducedMotion()) return [];
  const to = purse.getBoundingClientRect();
  if (!to.width) return [];
  const [endX, endY] = [to.left + to.width / 2, to.top + to.height / 2];
  const [startX, startY] = source === 'foe' ? [window.innerWidth / 2, window.innerHeight * 0.36]
    : source === 'plays' ? [window.innerWidth / 2 - 60, window.innerHeight * 0.94]
      : [endX + 70, endY + 120];
  // Held gold turns over beside the purse, so its coins keep closer together.
  const spread = source === 'purse' ? 0.4 : 1;
  return throwCoins(table, [startX, startY], [endX, endY], spread, delays, duration);
}

/** Coins change hands: from the purse to the shopkeeper or whoever was met on the way, or back. False where there is nobody. */
export function handCoins(purse: Element | null, paid: boolean, delays: number[], duration: number): boolean {
  const table = document.querySelector('main:not([inert] *)');
  const keeper = table?.querySelector('.shop-keeper-art, .event-portrait')?.getBoundingClientRect();
  // Where the gold lies on the table, it is taken from the pile and not from the number.
  const from = (purse?.closest('.purse-pile')?.querySelector('.purse-coins') ?? purse)?.getBoundingClientRect();
  if (!table || !keeper?.width || !from?.width || prefersReducedMotion()) return false;
  const mine: Point = [from.left + from.width / 2, from.top + from.height / 2];
  const theirs: Point = [
    Math.min(window.innerWidth - 60, keeper.left + keeper.width * 0.5),
    Math.min(window.innerHeight - 60, keeper.top + keeper.height * 0.6),
  ];
  throwCoins(table, paid ? mine : theirs, paid ? theirs : mine, paid ? 0.15 : 0.5, delays, duration, 'is-dealt');
  return true;
}

type Point = [x: number, y: number];

function throwCoins(table: Element, [startX, startY]: Point, [endX, endY]: Point, spread: number, delays: number[], duration: number, kind = ''): Animation[] {
  return delays.map((delay, i) => {
    const coin = document.createElement('span');
    coin.className = `flying-coin ${kind}`;
    coin.setAttribute('aria-hidden', 'true');
    table.append(coin);
    // Each starts a little apart and rises before it falls into place.
    const x = startX + (((i * 37) % 90) - 45) * spread;
    const y = startY + (((i * 23) % 50) - 25) * spread;
    const bendX = (x + endX) / 2 + 40;
    // Thrown from the top of the window, it still has to stay in sight.
    const bendY = Math.max(44, Math.min(y, endY) - 50 - ((i * 17) % 60));
    const at = (t: number) => {
      const u = 1 - t;
      return `${u * u * x + 2 * u * t * bendX + t * t * endX}px ${u * u * y + 2 * u * t * bendY + t * t * endY}px`;
    };
    const trip = coin.animate(
      [0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 1].map((t) => ({
        translate: at(t), offset: t, scale: String(t === 0 ? 0.3 : 1 - 0.3 * t), opacity: t === 0 || t === 1 ? 0 : 1, rotate: `0 1 0 ${t * 540}deg`,
      })),
      { duration, delay, easing: 'cubic-bezier(0.45, 0, 0.55, 1)', fill: 'both' }
    );
    thenGone(coin, trip);
    return trip;
  });
}

/* ---- What a player keeps stays in sight from one screen to the next ----
   Mark a thing with `data-keep="name"`. When its screen clears, a copy stays where it lay. If the next screen has
   the same name, or `data-kept="name"`, that one sets out from there. Otherwise the copy fades. `data-linger` marks
   what belongs to the table’s edge, which should fade and not blink out when the next screen has no use for it. */

interface Kept { node: HTMLElement; from: DOMRect; ghost?: HTMLElement }
let kept = new Map<string, Kept>();

const isUnder = (box: DOMRect, el: Element, sheet: Element | null, over: DOMRect | null) => {
  if (!sheet || !over || sheet.contains(el)) return false;
  const [x, y] = [box.left + box.width / 2, box.top + box.height / 2];
  return x > over.left && x < over.right && y > over.top && y < over.bottom;
};

/** The screen is about to clear. */
export function holdKept(table: Element | null) {
  dropKept();
  if (!table || prefersReducedMotion()) return;
  const sheet = table.querySelector('.shop-detail');
  const over = sheet ? sheet.getBoundingClientRect() : null;
  for (const node of table.querySelectorAll<HTMLElement>('[data-keep], [data-linger]')) {
    const name = node.dataset.keep ?? `edge-${node.dataset.linger}`;
    if (kept.has(name) || !node.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    const from = node.getBoundingClientRect();
    if (from.width <= 0 || isUnder(from, node, sheet, over)) continue;
    kept.set(name, { node, from });
  }
  const crossing = [...kept.values()].filter(({ node }) => node.dataset.keep !== undefined);
  copiesOf(crossing.map(({ node, from }) => ({ source: node, from, host: table }))).forEach((ghost, i) => { crossing[i]!.ghost = ghost; });
}

function dropKept() {
  kept.forEach(({ ghost }) => ghost?.remove());
  kept = new Map();
}

/** Where a kept thing lay on the last screen, for a screen that brings it in by its own way. Its copy is taken away, unless the screen is only asking. */
export function takeKept(name: string, onlyAsking = false): DOMRect | null {
  const held = kept.get(name);
  if (!held) return null;
  if (onlyAsking) return held.from;
  held.ghost?.remove();
  held.ghost = undefined;
  return held.from;
}

/** The next screen has been laid. */
export function releaseKept(table: Element | null, speedScale: number) {
  const now = kept;
  if (!table || !now.size) return;
  // Everything is read before anything is set going, so the page is laid out once and not once for each.
  const crossing = [...now].filter(([name, { node, ghost }]) => (name.startsWith('edge-') ? !node.isConnected : ghost)).map(([name, { node, from, ghost }]) => {
    let seat: Element | undefined;
    let to: DOMRect | undefined;
    for (const el of table.querySelectorAll(`[data-keep="${name}"], [data-kept="${name}"]`)) {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0) {
        seat = el;
        to = rect;
        break;
      }
    }
    return { node, from, ghost, seat, to };
  });
  const edges = crossing.filter(({ ghost }) => !ghost);
  copiesOf(edges.map(({ node, from }) => ({ source: node, from, host: table }))).forEach((ghost, i) => { edges[i]!.ghost = ghost; });
  crossing.forEach(({ from, ghost, seat, to }) => {
    if (!ghost) return;
    if (!seat || !to) {
      thenGone(ghost, ghost.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200 * speedScale, easing: 'ease-out', fill: 'forwards' }));
      return;
    }
    // The new screen is still fading in, so the copy covers the real one until it is solid.
    arriveFrom(seat, from, speedScale, to);
    thenGone(ghost, ghost.animate(
      [
        { translate: '0 0', scale: '1' },
        { translate: between(to, from), scale: String(to.width / from.width) },
      ],
      { duration: FLIGHT_MS * speedScale, easing: LIFT, fill: 'forwards' }
    ));
    ghost.animate([{ opacity: 1 }, { opacity: 1, offset: 0.65 }, { opacity: 0 }], { duration: FLIGHT_MS * speedScale, fill: 'forwards' });
  });
  // What the next screen asks for as it is laid is asked before this moment ends.
  window.setTimeout(() => { if (kept === now) kept = new Map(); }, 0);
}
