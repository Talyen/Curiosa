import { useEffect, useState } from 'react';

/** How long the pile takes to spread, as `--lift` in tokens.css. Until then nothing in it stays under the pointer. */
const SPREAD_MS = 240;

export interface Pile {
  /** Goes on whatever holds the pile. */
  ref: (el: HTMLElement | null) => void;
  open: boolean;
  /** Everything has come to rest apart from the others, so one can be read. */
  settled: boolean;
  /** Whether this is what was asked about as the pile opened, by the pointer resting on it, a key or a tap. */
  asks: (id: string) => boolean;
}

/**
 * Things kept in a pile, which spreads as the pointer or a key comes to it, and gathers again after. A finger's first tap
 * spreads it and reads what was tapped, so nothing in a closed pile is pressed by mistake.
 */
export function usePile(count: number, held: boolean): Pile {
  const [el, setEl] = useState<HTMLElement | null>(null);
  const [spread, setSpread] = useState(false);
  const [tapped, setTapped] = useState<string | null>(null);
  const [settled, setSettled] = useState(false);
  const open = spread || held;

  useEffect(() => {
    if (!open) {
      setSettled(false);
      return;
    }
    const t = window.setTimeout(() => setSettled(true), count > 1 ? SPREAD_MS : 0);
    return () => window.clearTimeout(t);
    // One more or one fewer doesn't gather an open pile.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!el) return;
    const unfold = (by: string | null) => {
      setTapped(by);
      setSpread(true);
    };
    const enter = (e: PointerEvent) => { if (e.pointerType !== 'touch') unfold(null); };
    const leave = (e: PointerEvent) => { if (e.pointerType !== 'touch') setSpread(false); };
    const focus = () => { if (document.documentElement.dataset.keyboard !== undefined) unfold(null); };
    const blur = (e: FocusEvent) => { if (!el.contains(e.relatedTarget as Node | null) && !el.matches(':hover')) setSpread(false); };
    el.addEventListener('pointerenter', enter);
    el.addEventListener('pointerleave', leave);
    el.addEventListener('focusin', focus);
    el.addEventListener('focusout', blur);
    return () => {
      el.removeEventListener('pointerenter', enter);
      el.removeEventListener('pointerleave', leave);
      el.removeEventListener('focusin', focus);
      el.removeEventListener('focusout', blur);
    };
  }, [el]);

  useEffect(() => {
    if (!el) return;
    let touch = false;
    const down = (e: PointerEvent) => {
      touch = e.pointerType === 'touch';
      if (touch && !el.contains(e.target as Node)) setSpread(false);
    };
    const click = (e: MouseEvent) => {
      if (settled || !touch || !e.isTrusted || !e.detail) return;
      const target = e.target instanceof Element ? e.target : e.target instanceof Node ? e.target.parentElement : null;
      setTapped(target?.closest<HTMLElement>('[data-keep]')?.dataset.keep ?? '');
      // The latest tap is the one answered, while the pile is still spreading.
      if (open) return;
      e.preventDefault();
      e.stopPropagation();
      setSpread(true);
    };
    document.addEventListener('pointerdown', down, true);
    el.addEventListener('click', click, true);
    return () => {
      document.removeEventListener('pointerdown', down, true);
      el.removeEventListener('click', click, true);
    };
  }, [el, open, settled]);

  return { ref: setEl, open, settled, asks: (id) => settled && spread && (tapped === null || tapped === id) };
}
