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
