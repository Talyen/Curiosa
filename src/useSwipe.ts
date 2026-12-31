import { type PointerEvent, useRef } from 'react';

/** A thumb that has moved this far means the next one. */
export const SWIPE_PX = 44;

/**
 * Something carried sideways under a finger or the mouse. `pull` moves it, and answers how far it went. `drop` hears how
 * far that was once it is let go of.
 */
export function useSwipe(pull: (x: number) => number, drop: (by: number) => void) {
  const drag = useRef<{ id: number; x: number; y: number; by: number; sideways: boolean } | null>(null);
  const end = (e?: PointerEvent) => {
    const d = drag.current;
    if (!d || (e && d.id !== e.pointerId)) return;
    drag.current = null;
    if (d.sideways) drop(d.by);
  };
  return {
    onPointerDown: (e: PointerEvent) => {
      if (e.isPrimary && e.button === 0 && !drag.current) {
        drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, by: 0, sideways: false };
      }
    },
    onPointerMove: (e: PointerEvent) => {
      const d = drag.current;
      if (!d || d.id !== e.pointerId) return;
      // A press let go of outside the window never reported back, so nothing is being held.
      if (!e.buttons) return end();
      const [x, y] = [e.clientX - d.x, e.clientY - d.y];
      if (!d.sideways) {
        if (Math.abs(x) < 8 || Math.abs(x) < Math.abs(y)) return;
        d.sideways = true;
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* pointer ended */ }
      }
      d.by = pull(x);
    },
    onPointerUp: end,
    onPointerCancel: end,
  };
}
