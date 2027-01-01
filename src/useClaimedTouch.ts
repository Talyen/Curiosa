import { type RefObject, useEffect } from 'react';

/** A finger that has come this far is carrying something. Any less may still be a tap, which this would undo. */
const CLAIM_PX = 10;

/**
 * Tells the browser that a finger dragging one of these is spoken for. Without it, Chrome takes a quick drag for a
 * fling, though nothing scrolls, and spends the next tap on stopping it, so whatever was tapped never hears of it.
 */
export function useClaimedTouch(host: RefObject<HTMLElement | null>, things: string) {
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let from: Touch | null = null;
    const start = (e: TouchEvent) => {
      const target = e.target instanceof Element ? e.target : e.target instanceof Node ? e.target.parentElement : null;
      from = e.touches.length === 1 && target?.closest(things) ? e.touches[0]! : null;
    };
    const move = (e: TouchEvent) => {
      const at = e.touches[0];
      if (from && at && e.cancelable && Math.hypot(at.clientX - from.clientX, at.clientY - from.clientY) >= CLAIM_PX) e.preventDefault();
    };
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: false });
    return () => {
      el.removeEventListener('touchstart', start);
      el.removeEventListener('touchmove', move);
    };
  }, [host, things]);
}
