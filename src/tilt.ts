import { prefersReducedMotion } from './motion';

/**
 * What leans toward the pointer: a picture or a piece that can be picked up. Its parent gives the depth. The hand is
 * left out: depth there makes the browser draw every card a new way as it is dealt, and frames are lost.
 */
const LEANS = '.title-card-seat, .shop-offer:enabled, .monster-card:enabled';
/** How far a card turns at its very edge, in degrees. Something larger turns less. */
const REACH = 8;
/** How long it takes to follow the pointer most of the way. */
const EASE_MS = 70;

/** Tilts whatever lies under a mouse, by the clock, and lets it lie flat again afterward. A finger never tilts anything. */
export function listenForTilt() {
  if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  const leaning = new Map<HTMLElement, { x: number; y: number; toX: number; toY: number }>();
  let under: HTMLElement | null = null;
  let underBox: DOMRect | null = null;
  let raf = 0;
  let last = 0;

  const step = (now: number) => {
    const share = 1 - Math.exp(-Math.min(64, now - last) / EASE_MS);
    last = now;
    let moving = false;
    leaning.forEach((lean, el) => {
      lean.x += (lean.toX - lean.x) * share;
      lean.y += (lean.toY - lean.y) * share;
      const turn = Math.hypot(lean.x, lean.y);
      const settled = Math.hypot(lean.toX - lean.x, lean.toY - lean.y) < 0.05;
      if (!el.isConnected || (settled && !lean.toX && !lean.toY)) {
        el.style.rotate = '';
        leaning.delete(el);
      } else {
        el.style.rotate = turn > 0.02 ? `${(lean.x / turn).toFixed(3)} ${(lean.y / turn).toFixed(3)} 0 ${turn.toFixed(2)}deg` : '';
        if (!settled) moving = true;
      }
    });
    raf = moving ? requestAnimationFrame(step) : 0;
  };
  const wake = () => {
    if (raf) return;
    last = performance.now();
    raf = requestAnimationFrame(step);
  };
  const letGo = () => {
    const lean = under && leaning.get(under);
    under = null;
    underBox = null;
    if (!lean) return;
    lean.toX = lean.toY = 0;
    wake();
  };

  document.addEventListener('pointermove', (event) => {
    // Nothing leans while it is held, dragged or swept over.
    if (event.pointerType !== 'mouse' || event.buttons || prefersReducedMotion()) return letGo();
    const seat = event.target instanceof Element ? event.target.closest<HTMLElement>(LEANS) : null;
    const el = seat?.matches('.title-card-seat') ? seat.firstElementChild as HTMLElement : seat;
    if (el !== under) {
      letGo();
      under = el;
    }
    if (!el) return;
    const box = (underBox ??= el.getBoundingClientRect());
    if (!box.width) return;
    const reach = REACH * Math.min(1, 190 / box.width);
    const lean = leaning.get(el) ?? { x: 0, y: 0, toX: 0, toY: 0 };
    lean.toX = -Math.max(-1, Math.min(1, ((event.clientY - box.top) / box.height) * 2 - 1)) * reach;
    lean.toY = Math.max(-1, Math.min(1, ((event.clientX - box.left) / box.width) * 2 - 1)) * reach;
    leaning.set(el, lean);
    wake();
  }, { passive: true });
  document.addEventListener('pointerdown', letGo, { passive: true });
  document.documentElement.addEventListener('pointerleave', letGo);
  window.addEventListener('resize', () => { underBox = null; }, { passive: true });
}
