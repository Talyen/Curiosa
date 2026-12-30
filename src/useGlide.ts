import { type RefObject, useLayoutEffect, useRef } from 'react';
import { GLIDE, prefersReducedMotion, released } from './motion';

/** The mark on whichever of a row is chosen slides over from the one chosen before. `mark` is the pseudo-element that draws it. */
export function useGlide(row: RefObject<HTMLElement | null>, chosen: string, mark: '::before' | '::after') {
  const before = useRef<{ chosen: string; left: number; top: number; width: number } | null>(null);
  useLayoutEffect(() => {
    const el = row.current?.querySelector<HTMLElement>('.is-active');
    const last = before.current;
    before.current = el ? { chosen, left: el.offsetLeft, top: el.offsetTop, width: el.offsetWidth } : null;
    if (!el || !last?.width || last.chosen === chosen || !el.offsetWidth || prefersReducedMotion()) return;
    const slide = released(el.animate(
      [
        { transformOrigin: '0 50%', transform: `translate(${last.left - el.offsetLeft}px, ${last.top - el.offsetTop}px) scaleX(${last.width / el.offsetWidth})` },
        { transformOrigin: '0 50%', transform: 'none' },
      ],
      { duration: 300, easing: GLIDE, pseudoElement: mark }
    ));
    return () => slide.cancel();
  }, [row, chosen, mark]);
}
