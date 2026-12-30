import { useEffect, useRef, useState } from 'react';
import { sfx } from '../audio';
import { haptic } from '../haptics';
import { prefersReducedMotion } from '../motion';
import { coverArt } from '../preload';
import type { Covered } from '../game/progress';
import './cabinet-cover.css';

/** How long a cover takes to come away. The same as `--unveil` in cabinet-cover.css. */
const UNVEIL_MS = 620;

/** A cloth is lifted off whole. Everything else is wrapped and sealed, so it breaks in two. */
const isSealed = (kind: Covered['kind']) => kind !== 'curio' && kind !== 'table';

/** What the player is doing to one cover: nothing, taking it off, or looking at what was under it. */
export function useUnveil(kind: Covered['kind'], covered: boolean, onUncover: () => void) {
  const [phase, setPhase] = useState<'rest' | 'lifting' | 'shown'>('rest');
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  /** Answers whether the press went to the cover. */
  const press = () => {
    if (phase === 'lifting') return true;
    if (!covered) return false;
    sfx.unveil(isSealed(kind));
    haptic.press();
    // It is opened for good from the first moment, so leaving halfway loses nothing.
    onUncover();
    if (prefersReducedMotion()) setPhase('shown');
    else {
      setPhase('lifting');
      timer.current = window.setTimeout(() => setPhase('shown'), UNVEIL_MS);
    }
    return true;
  };
  return { phase, press };
}

/** Hides what is on the shelf until it is found, and then until it is opened. */
export function CabinetCover({ kind, lifting }: { kind: Covered['kind']; lifting: boolean }) {
  const art = coverArt(kind);
  if (!isSealed(kind)) return <img className={`cabinet-cover${lifting ? ' is-lifted' : ''}`} src={art} alt="" decoding="sync" draggable={false} />;
  if (!lifting) return <img className="cabinet-cover" src={art} alt="" decoding="sync" draggable={false} />;
  return (
    <>
      <img className="cabinet-cover is-left" src={art} alt="" decoding="sync" draggable={false} />
      <img className="cabinet-cover is-right" src={art} alt="" decoding="sync" draggable={false} />
      {[0, 1, 2, 3, 4].map((i) => <span key={i} className={`cabinet-crumb is-${i}`} />)}
    </>
  );
}
