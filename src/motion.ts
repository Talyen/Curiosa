let reducedMotionOverride = false;

export function setReducedMotionOverride(enabled: boolean) {
  reducedMotionOverride = enabled;
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.reducedMotion = enabled ? 'true' : '';
  }
}

/** Asked on every pointer move and score, so the browser is asked once and keeps its answer current. */
let reducedMotion: MediaQueryList | undefined;

export function prefersReducedMotion() {
  return reducedMotionOverride || (reducedMotion ??= window.matchMedia('(prefers-reduced-motion: reduce)')).matches;
}

/* The same curves as in tokens.css, for what is moved by script. */
export const GLIDE = 'cubic-bezier(0.4, 0, 0.2, 1)';
export const ARRIVE = 'cubic-bezier(0.25, 0.6, 0.3, 1)';

/**
 * Lets go of an element once its animation has run. Until then a finished one still counts as moving it, so the next CSS
 * animation of the same kind there is worked out on the main thread, frame by frame, and stutters when that is busy.
 * One that has to hold its last frame is left alone.
 */
export function released<T extends Animation | undefined>(moving: T): T {
  moving?.addEventListener('finish', () => moving.cancel());
  return moving;
}

const lengthOf = (a: Animation) => Number(a.effect?.getComputedTiming().endTime ?? 0);

/**
 * Makes a change that shortens or lengthens CSS animations, such as a new `--game-speed`, while they run.
 * Each keeps the share of its way it had covered, so nothing jumps. The change must reach the page before it returns.
 */
export function keepingPlace(change: () => void) {
  const before = document.getAnimations().filter((a) => a instanceof CSSAnimation).map((a) => [a, lengthOf(a)] as const);
  change();
  // Asking for the width settles where the cards' own transitions start from. Skipped, a hurried hand jumps.
  if (!document.body.offsetWidth) return;
  for (const [a, was] of before) {
    const is = lengthOf(a);
    if (is === was || !Number.isFinite(was) || !Number.isFinite(is) || !was || a.currentTime === null) continue;
    a.currentTime = Number(a.currentTime) * is / was;
  }
}
