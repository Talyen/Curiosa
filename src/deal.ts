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

/** Whatever is still on its way is in the hand now. */
export function finishDeal() {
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
    trip.onfinish = trip.oncancel = () => {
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
  move(back, [{ opacity: 1 }, { opacity: 1, offset: 0.45 }, { opacity: 0, offset: 0.45 }, { opacity: 0 }], { delay, duration }, () => back.remove());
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

  cards.forEach((card, order) => {
    const seat = seats[order];
    if (!seat) return;
    const { mover, box } = seat;
    const time = (ms: number) => Math.round(ms * speedScale);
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
