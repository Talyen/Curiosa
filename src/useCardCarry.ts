import { useEffect, useMemo, useRef } from 'react';
import { prefersReducedMotion, released } from './motion';

/** How far a press travels before it carries the card and is no longer a press. A finger is less steady. */
const CARRY_START = { mouse: 6, touch: 10 };
/** How long the card takes to come up and to lean most of the way. */
const EASE_MS = 60;
/** How far it leans, and how fast it has to be moved to lean that far, in pixels a millisecond. */
const LEAN = { most: 11, at: 1.6 };
const HELD_SCALE = 1.07;

interface Held {
  id: string; el: HTMLElement; far: number; live: boolean;
  /** Where the press began, where it is now, and where the card's middle was from it. */
  fromX: number; fromY: number; x: number; y: number; gripX: number; gripY: number;
  speed: number; movedAt: number; lean: number; scale: number; last: number;
}

const middleOf = (el: HTMLElement) => {
  const host = el.offsetParent?.getBoundingClientRect() ?? { left: 0, top: 0 };
  return { x: host.left + el.offsetLeft + el.offsetWidth / 2, y: host.top + el.offsetTop + el.offsetHeight / 2 };
};

/**
 * A card held in the hand. It stays under the pointer and leans with it, while the hand makes room. Only its place in
 * the hand is the table's business, so this moves one element and reads the clock, and nothing is drawn again for it.
 */
export function useCardCarry() {
  const held = useRef<Held | null>(null);
  const raf = useRef(0);

  const carry = useMemo(() => {
    /** Keeps it under the pointer, wherever the hand has just put its seat. */
    const follow = () => {
      const h = held.current;
      if (!h?.live) return;
      const seat = middleOf(h.el);
      h.el.style.translate = `${(h.x + h.gripX - seat.x).toFixed(1)}px ${(h.y + h.gripY - seat.y).toFixed(1)}px`;
      h.el.style.rotate = `${h.lean.toFixed(2)}deg`;
      h.el.style.scale = h.scale.toFixed(3);
    };
    const step = (now: number) => {
      const h = held.current;
      if (!h?.live) return;
      const share = 1 - Math.exp(-Math.min(64, now - h.last) / EASE_MS);
      h.last = now;
      // A pointer that has stopped says nothing more, so its speed runs out by itself.
      const speed = now - h.movedAt > 50 ? 0 : h.speed;
      const lean = prefersReducedMotion() ? 0 : Math.max(-1, Math.min(1, speed / LEAN.at)) * LEAN.most;
      h.lean += (lean - h.lean) * share;
      h.scale += (HELD_SCALE - h.scale) * share;
      follow();
      raf.current = requestAnimationFrame(step);
    };
    return {
      follow,
      holds: (id: string) => Boolean(held.current?.live && held.current.id === id),
      press: (id: string, el: HTMLElement | null | undefined, e: { clientX: number; clientY: number; pointerType: string }) => {
        if (!el) return;
        const prior = held.current;
        if (prior?.live) {
          cancelAnimationFrame(raf.current);
          prior.el.classList.remove('is-carried');
          prior.el.style.translate = prior.el.style.rotate = prior.el.style.scale = '';
        }
        const seat = middleOf(el);
        held.current = {
          id, el, live: false, far: e.pointerType === 'mouse' ? CARRY_START.mouse : CARRY_START.touch,
          fromX: e.clientX, fromY: e.clientY, x: e.clientX, y: e.clientY, gripX: seat.x - e.clientX, gripY: seat.y - e.clientY,
          speed: 0, movedAt: 0, lean: 0, scale: 1, last: 0,
        };
      },
      /** Moves it along. Answers `lifted` as it leaves its place, and then the middle of the card. */
      move: (e: { clientX: number; clientY: number }): { lifted: boolean; x: number; y: number } | null => {
        const h = held.current;
        if (!h?.el.isConnected) return null;
        const lifted = !h.live && Math.hypot(e.clientX - h.fromX, e.clientY - h.fromY) >= h.far;
        if (!h.live && !lifted) return null;
        const now = performance.now();
        if (h.live) h.speed = h.speed * 0.5 + 0.5 * (e.clientX - h.x) / Math.max(1, now - h.movedAt);
        h.movedAt = now;
        h.x = e.clientX;
        h.y = e.clientY;
        if (lifted) {
          h.live = true;
          h.last = now;
          // Its seat may be on its way somewhere. From here only the pointer moves it.
          h.el.classList.add('is-carried');
          raf.current = requestAnimationFrame(step);
        }
        follow();
        return { lifted, x: h.x + h.gripX, y: h.y + h.gripY };
      },
      /** Lays it in its seat. True if it had been carried. */
      drop: (speedScale: number) => {
        const h = held.current;
        held.current = null;
        cancelAnimationFrame(raf.current);
        if (!h?.live) return false;
        const { el } = h;
        const from = { translate: el.style.translate, rotate: el.style.rotate, scale: el.style.scale };
        el.style.translate = el.style.rotate = el.style.scale = '';
        // Read, so a card that also glides by itself is home before it may glide again.
        el.getBoundingClientRect();
        const rest = () => { if (held.current?.el !== el) el.classList.remove('is-carried'); };
        if (prefersReducedMotion() || !el.isConnected) {
          rest();
          return true;
        }
        const trip = released(el.animate([
          { ...from, easing: 'cubic-bezier(0.3, 0, 0.3, 1)' },
          { translate: '0px 0px', rotate: '0deg', scale: '0.975', offset: 0.68, easing: 'ease-in-out' },
          { translate: '0px 0px', rotate: '0deg', scale: '1' },
        ], { duration: 260 * speedScale }));
        trip.addEventListener('finish', rest);
        trip.addEventListener('cancel', rest);
        return true;
      },
    };
  }, []);

  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  return carry;
}
