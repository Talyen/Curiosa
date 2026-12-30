import { useRef } from 'react';
import { ArrowLeft } from 'lucide-react';
import { sfx } from '../audio';
import { GLIDE, prefersReducedMotion } from '../motion';

export type Back = 'corner' | 'deck' | 'arrow';

/** Leaving a screen. The table is always under it, and this is where it shows. It opens up only when the whole screen goes. */
export function WayBack({ kind, leaves, onBack }: { kind: Back; leaves: boolean; onBack: () => void }) {
  const el = useRef<HTMLButtonElement>(null);
  const leave = () => {
    const moving = el.current?.querySelector<HTMLElement>('.back-moves');
    sfx.sheet(false, false);
    if (!moving || !leaves || prefersReducedMotion()) return onBack();
    const reach = kind === 'corner' ? (2.1 * Math.max(innerWidth, innerHeight)) / moving.offsetWidth : 1;
    const go = moving.animate(kind === 'corner' ? [{ transform: 'scale(1)' }, { transform: `scale(${reach})` }] : [{ transform: 'none' }, { transform: 'translateY(5rem) rotate(-14deg) scale(1.5)' }], { duration: kind === 'corner' ? 420 : 240, easing: GLIDE, fill: 'forwards' });
    go.onfinish = onBack;
  };
  return (
    <button ref={el} type="button" className={`way-back is-${kind}`} aria-label="Back" onClick={leave}>
      {kind === 'corner' && <span className="back-moves"><i className="back-table" /><i className="back-flap" /></span>}
      {kind === 'deck' && <span className="back-moves"><i className="deck-back is-vellum" /><i className="deck-back is-vellum" /></span>}
      {kind === 'arrow' && <ArrowLeft size={30} strokeWidth={2.25} />}
    </button>
  );
}
