import { lazy, Suspense, useCallback, useEffect, useState, type ReactNode } from 'react';
import { markRehearsed, rehearsedBefore } from '../rehearsal';

// An offline or superseded build may lack the optional chunk. Keep playing and retry next visit.
const Rehearsal = lazy<typeof import('./Rehearsal').Rehearsal>(() => import('./Rehearsal').then(
  ({ Rehearsal }) => ({ default: Rehearsal }),
  () => ({ default: () => <></> }),
));

/** The title is usable immediately. Yield the GPU to the first interaction, even mid-rehearsal. */
export function Launch({ children }: { children: ReactNode }) {
  const [idle, setIdle] = useState(false);
  const finish = useCallback(() => { setIdle(false); void markRehearsed(); }, []);
  useEffect(() => {
    const inputs = new AbortController();
    let timer: number;
    let started = false;
    let frame: number;
    const begin = async () => {
      started = true;
      if (await rehearsedBefore() || inputs.signal.aborted || document.hidden) return;
      // A timer can expire while the driver is still drawing the title. Wait
      // for a short stretch of steady frames before adding any more work.
      let last = 0;
      let calm = 0;
      const check = (now: number) => {
        calm = now - last > 60 ? 0 : calm + now - last;
        last = now;
        if (calm >= 120) setIdle(true);
        else frame = requestAnimationFrame(check);
      };
      frame = requestAnimationFrame(check);
    };
    const cancel = () => {
      inputs.abort();
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
    const stop = () => {
      cancel();
      setIdle(false);
    };
    // Give the title time to paint. Moving toward a button is already intent:
    // a press cannot recall graphics work that has reached the driver.
    const schedule = () => {
      if (started) return stop();
      window.clearTimeout(timer);
      timer = window.setTimeout(begin, 2200);
    };
    schedule();
    window.addEventListener('pointermove', schedule, { capture: true, signal: inputs.signal });
    for (const type of ['pointerdown', 'keydown', 'click', 'gamepadconnected', 'visibilitychange']) {
      window.addEventListener(type, stop, { capture: true, signal: inputs.signal });
    }
    return cancel;
  }, []);
  return <>
    {children}
    {idle && <Suspense fallback={null}>
      <Rehearsal onDone={finish} />
    </Suspense>}
  </>;
}
