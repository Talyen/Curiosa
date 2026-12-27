let reducedMotionOverride = false;

export function setReducedMotionOverride(enabled: boolean) {
  reducedMotionOverride = enabled;
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.reducedMotion = enabled ? 'true' : '';
  }
}

export function prefersReducedMotion() {
  return reducedMotionOverride || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/* The same curves as in tokens.css, for what is moved by script. */
export const GLIDE = 'cubic-bezier(0.4, 0, 0.2, 1)';
export const ARRIVE = 'cubic-bezier(0.25, 0.6, 0.3, 1)';
