import { type RefCallback, useCallback, useRef } from 'react';

/**
 * Layers that drift with the pointer. Give each one the ref, and say where the pointer is.
 * They are told one by one, as `--px` and `--py`. Told to the whole screen, every move would restyle everything in it.
 */
export function useDrift(): [drifts: RefCallback<HTMLElement>, point: (x: number, y: number) => void] {
  const pointed = useRef<[string, string] | null>(null);
  const drifting = useRef(new Set<HTMLElement>());
  const drift = useCallback((el: HTMLElement) => {
    if (!pointed.current) return;
    el.style.setProperty('--px', pointed.current[0]);
    el.style.setProperty('--py', pointed.current[1]);
  }, []);
  // One that arrives later starts where the others are.
  const drifts = useCallback((el: HTMLElement | null) => {
    if (!el) return;
    const all = drifting.current;
    all.add(el);
    drift(el);
    return () => { all.delete(el); };
  }, [drift]);
  const point = useCallback((x: number, y: number) => {
    pointed.current = [x.toFixed(3), y.toFixed(3)];
    drifting.current.forEach(drift);
  }, [drift]);
  return [drifts, point];
}
