import { lazy, Suspense, useCallback, useEffect, useState, type ReactNode } from 'react';
import { markRehearsed, rehearsedBefore } from '../rehearsal';

const Rehearsal = lazy(() => import('./Rehearsal').then(({ Rehearsal }) => ({ default: Rehearsal })));

/** The title is usable immediately. Yield the GPU to the first interaction, even mid-rehearsal. */
export function Launch({ children }: { children: ReactNode }) {
  const [idle, setIdle] = useState(false);
  const finish = useCallback(() => { setIdle(false); void markRehearsed(); }, []);
  useEffect(() => {
    const inputs = new AbortController();
    const timer = window.setTimeout(async () => {
      if (!await rehearsedBefore() && !inputs.signal.aborted && !document.hidden) setIdle(true);
    }, 2200);
    const stop = () => {
      inputs.abort();
      window.clearTimeout(timer);
      setIdle(false);
    };
    for (const type of ['pointerdown', 'keydown', 'click', 'gamepadconnected', 'visibilitychange']) {
      window.addEventListener(type, stop, { capture: true, signal: inputs.signal });
    }
    return () => {
      inputs.abort();
      window.clearTimeout(timer);
    };
  }, []);
  return <>
    {children}
    {idle && <Suspense fallback={null}>
      <Rehearsal onDone={finish} />
    </Suspense>}
  </>;
}
