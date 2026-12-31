import { copyOf, swell } from './flight';
import { prefersReducedMotion, released } from './motion';
import type { DeckId, ElementType } from './game/types';

/* How drawn cards reach the hand. They come up from under the table's near edge, where the player sits. */

export interface DealtCard {
  /** The card itself. */
  el: HTMLElement;
  deck: DeckId;
  element?: ElementType;
}

// A softer start than it seems to need: the card is out of sight then, and a leap off the mark skips a frame.
const GLIDE = 'cubic-bezier(0.28, 0.12, 0.22, 1)';
const OPENING = 'cubic-bezier(0.2, 0.6, 0.3, 1)';
const RISING = 'cubic-bezier(0.3, 0, 0.7, 0.4)';

let running: Animation[] = [];
let backs: HTMLElement[] = [];

/* ---- The deck a run is begun with, which goes ahead to the table and deals the first hand itself ---- */
interface Dealer { ghost: HTMLElement; box: { x: number; y: number; width: number }; ready: number; timer: number; from: DOMRect; speed: number }
let dealer: Dealer | null = null;
const lying = (from: DOMRect, to: { x: number; y: number; width: number }) => ({
  translate: `${to.x - from.left - from.width / 2}px ${to.y - from.top - from.height / 2}px`, scale: String(to.width / from.width),
});

export function sendDeck(deck: HTMLElement, speed: number) {
  const table = deck.closest('main');
  if (!table || prefersReducedMotion()) return;
  dealer?.ghost.remove();
  window.clearTimeout(dealer?.timer);
  const from = deck.getBoundingClientRect();
  const upright = window.innerHeight > window.innerWidth;
  const width = upright ? Math.min(window.innerHeight * 0.12, window.innerWidth * 0.17) : Math.min(window.innerHeight * 0.155, window.innerWidth * 0.104);
  const box = { x: window.innerWidth * (upright ? 0.92 : 0.93) - width * 0.5, y: window.innerHeight * (upright ? 0.8 : 0.93) - width * 0.667, width };
  const ghost = copyOf(deck, from, table);
  ghost.classList.add('deck-ahead');
  ghost.style.setProperty('--w', `${from.width}px`);
  const time = 520 * speed;
  ghost.animate([{ translate: '0 0', scale: '1' }, lying(from, box)], { duration: time, easing: 'cubic-bezier(0.45, 0, 0.2, 1)', fill: 'forwards' });
  // A run that never comes leaves no deck behind.
  dealer = { ghost, box, ready: performance.now() + time, from, speed, timer: window.setTimeout(putDeckAway, 6000) };
}

/** It goes up to the button that opens it for the rest of the run. */
function putDeckAway() {
  if (!dealer) return;
  const { ghost, box, from, speed, timer } = dealer;
  dealer = null;
  window.clearTimeout(timer);
  const button = document.querySelector('main [data-deck] svg');
  const to = button?.getBoundingClientRect();
  if (!to?.width) return ghost.remove();
  const end = lying(from, { x: to.left + to.width / 2, y: to.top + to.height / 2, width: to.width * 0.75 });
  const trip = ghost.animate([
    { ...lying(from, box), opacity: 1 }, { opacity: 1, offset: 0.86 }, { ...end, opacity: 0 },
  ], { duration: 460 * speed, easing: 'cubic-bezier(0.5, 0, 0.4, 1)', fill: 'forwards' });
  trip.onfinish = () => { ghost.remove(); swell(button, 1.35); };
  trip.oncancel = () => ghost.remove();
}

/** With no hand to deal yet, it goes up as soon as it has come down. */
export function deckWaits() {
  const waiting = dealer;
  // The fall itself says when it is down. A timer beside it could send the deck off a frame early.
  const up = () => { if (dealer === waiting) putDeckAway(); };
  waiting?.ghost.getAnimations()[0]?.finished.then(up, up);
}

/** Whatever is still on its way is in the hand now. */
export function finishDeal() {
  putDeckAway();
  running.forEach((trip) => trip.cancel());
  backs.forEach((back) => back.remove());
  running = [];
  backs = [];
}

interface Leg { delay: number; duration: number }
let planned: { el: Element; frames: Keyframe[]; leg: Leg; done?: () => void }[] = [];
const move = (el: Element, frames: Keyframe[], leg: Leg, done?: () => void) => { planned.push({ el, frames, leg, done }) };

/** Everything runs from the first card's start to the last one's end. A layer made or dropped for each card as it
    starts or lands costs a frame every time, so they are all made once and dropped once. */
function start() {
  const total = Math.max(...planned.map(({ leg }) => leg.delay + leg.duration));
  for (const { el, frames, leg, done } of planned) {
    const at = (offset: number) => (leg.delay + offset * leg.duration) / total;
    const legs = frames.map((frame, i) => ({ ...frame, offset: at(Number(frame.offset ?? i / (frames.length - 1))) }));
    const first = legs[0];
    const last = legs[legs.length - 1];
    if (!first || !last) continue;
    const trip = released(el.animate([
      ...(first.offset > 0 ? [{ ...first, offset: 0, easing: 'linear' }] : []),
      ...legs,
      ...(last.offset < 1 ? [{ ...last, offset: 1 }] : []),
    ], { duration: total }));
    running.push(trip);
    let settled = false;
    trip.onfinish = trip.oncancel = () => {
      if (settled) return;
      settled = true;
      running = running.filter((other) => other !== trip);
      done?.();
    };
  }
  planned = [];
}

/** Turns a card face up. `lift` raises it off the table as it goes over. */
function turnOver({ el, deck, element }: DealtCard, delay: number, duration: number, lift: number) {
  const inner = el.closest('.card-flip-slot')?.querySelector('.flip-card-inner');
  if (inner) {
    move(inner, [
      { transform: 'translate3d(0, 0, 0) rotateY(-180deg)', easing: RISING },
      { transform: `translate3d(0, ${-lift * 0.4}px, ${lift}px) rotateY(-90deg)`, offset: 0.45, easing: OPENING },
      { transform: 'translate3d(0, 0, 0) rotateY(0deg)' },
    ], { delay, duration });
    return;
  }
  // On a phone the card has no back of its own, so it wears one until it stands on edge.
  const back = document.createElement('span');
  back.className = `deal-back deck-back is-${deck}`;
  if (element) back.dataset.element = element;
  back.setAttribute('aria-hidden', 'true');
  el.append(back);
  backs.push(back);
  move(el, [
    { rotate: '0 1 0 -180deg', easing: RISING },
    { rotate: '0 1 0 -90deg', offset: 0.45, easing: OPENING },
    { rotate: '0 1 0 0deg' },
  ], { delay, duration });
  move(back, [{ opacity: 1 }, { opacity: 1, offset: 0.45 }, { opacity: 0, offset: 0.45 }, { opacity: 0 }], { delay, duration }, () => {
    back.remove();
    backs = backs.filter((other) => other !== back);
  });
}

/**
 * Brings cards up from below the table into the places they already hold in the hand, in the order given.
 * A whole hand rises as one packet, spreads and turns over from left to right. Cards drawn into a hand are
 * tossed in one by one, which is quicker, since it follows every play and discard.
 */
export function dealIn(cards: DealtCard[], whole: boolean, speedScale: number) {
  if (!cards.length || prefersReducedMotion()) return;
  const seats = cards.map(({ el }) => {
    const mover = el.closest<HTMLElement>('.card-flip-slot') ?? el;
    return { mover, box: mover.getBoundingClientRect() };
  });
  const middle = window.innerWidth / 2;
  // Left to right, and row by row on a phone.
  const reading = [...seats].sort((a, b) =>
    (Math.abs(a.box.top - b.box.top) > a.box.height / 2 ? a.box.top - b.box.top : a.box.left - b.box.left));

  const deck = whole ? dealer : null;
  // It may still be on its way down as the table is laid.
  const wait = deck ? Math.max(0, deck.ready - performance.now()) : 0;
  if (deck) {
    window.clearTimeout(deck.timer);
    deck.timer = window.setTimeout(putDeckAway, wait + (cards.length * 60 + 180) * speedScale);
  }

  cards.forEach((card, order) => {
    const seat = seats[order];
    if (!seat) return;
    const { mover, box } = seat;
    const time = (ms: number) => Math.round(ms * speedScale);
    if (deck) {
      // Each slides out from under the deck and turns over on its way to its place.
      const delay = wait + time(reading.indexOf(seat) * 60);
      const start = { translate: `${deck.box.x - box.left - box.width / 2}px ${deck.box.y - box.top - box.height / 2}px`, scale: String(deck.box.width * 0.96 / box.width) };
      move(mover, [
        { ...start, opacity: 0, offset: 0 },
        { ...start, opacity: 1, offset: 0.01, easing: 'cubic-bezier(0.25, 0.5, 0.3, 1)' },
        { translate: '0px 0px', scale: '1', opacity: 1, offset: 1 },
      ], { delay, duration: time(520) });
      turnOver(card, delay + time(60), time(400), 40);
      return;
    }
    /** To the middle of the table, and to just under its edge. */
    const dx = middle - box.left - box.width / 2;
    const dy = window.innerHeight - box.top + box.height * 0.25;
    // Fan slots own their overlap throughout the flight. Only the phone grid needs
    // its incoming cards above the lower row on the way to the upper one.
    const layer = mover === card.el ? { zIndex: 40 + order } : {};

    if (whole) {
      const wait = (cards.length - 1 - order) * 6;
      move(mover, [
        { translate: `${dx}px ${dy}px`, scale: '0.94', ...layer, easing: GLIDE },
        { translate: `${dx + order * 2}px ${-order}px`, scale: '0.94', ...layer, offset: 0.46, easing: 'cubic-bezier(0.45, 0, 0.15, 1)' },
        { translate: '0px 0px', scale: '1', ...layer },
      ], { delay: time(wait), duration: time(640) });
      turnOver(card, time(560 + reading.indexOf(seat) * 38), time(360), 60);
    } else {
      // It goes over once in the air, and its climb slows as a thrown thing's does.
      move(mover, [
        { translate: `${dx}px ${dy}px`, scale: '0.86', ...layer, easing: 'cubic-bezier(0.3, 0.2, 0.45, 1)' },
        { translate: `${dx * 0.12}px ${-box.height * 0.2}px`, scale: '1.05', ...layer, offset: 0.66, easing: 'cubic-bezier(0.5, 0, 0.6, 1)' },
        { translate: '0px 0px', scale: '1', ...layer },
      ], { delay: time(order * 52), duration: time(560) });
      turnOver(card, time(order * 52 + 90), time(400), 50);
    }
  });
  start();
}
