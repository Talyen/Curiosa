import { useLayoutEffect, useRef, useState } from 'react';
import { prefersReducedMotion } from '../motion';
import { formatScoreFactor as format } from '../scoreFormat';

/**
 * Counts to a new value by writing straight to its own text node. The table around it doesn't
 * render again on every frame, which keeps scoring smooth on slower devices.
 */
export function RollingNumber({ value, duration = 220 }: { value: number; duration?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const shown = useRef(value);
  const [initial] = useState(() => format(value, Number.isInteger(value)));

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const whole = Number.isInteger(value);
    const from = shown.current;
    if (from === value || prefersReducedMotion()) {
      shown.current = value;
      el.textContent = format(value, whole);
      return;
    }
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / duration));
      shown.current = t < 1 ? from + (value - from) * (1 - Math.pow(1 - t, 3)) : value;
      el.textContent = format(shown.current, whole);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);

  return <span ref={ref} title={value >= 1000 ? value.toLocaleString() : undefined}>{initial}</span>;
}
