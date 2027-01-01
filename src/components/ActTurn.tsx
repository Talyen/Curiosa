import { type CSSProperties, useEffect, useLayoutEffect, useRef } from 'react';
import { swell } from '../flight';
import './act-turn.css';

/** How long the next act's cloth takes to cross, and how long until the fight is laid on it, at normal speed. */
const CROSS_MS = 1650;
export const ACT_TURN_MS = 2050;
const NAMED_MS = 400;
/** How much faster it all goes once it is hurried. */
const HURRIED = 3.5;
const CARDS = Array.from({ length: 19 }, (_, i) => i);

/**
 * The next act. The deck is spread across the table in one ribbon and its cloth follows behind, with its name on it.
 * The cloth itself is the table's own (`FeltCloth`), moving on the same curve. Once the fight is laid, the name goes to
 * its place in the corner.
 */
export function ActTurn({ name, back, crossing, pace, onHurry, onDone }: {
  name: string;
  /** The back of the deck being played. */
  back: string | undefined;
  crossing: boolean;
  pace: number;
  /** A press wants it over in this many milliseconds. */
  onHurry: (ms: number) => void;
  onDone: () => void;
}) {
  const word = useRef<HTMLSpanElement>(null);
  const calls = useRef({ onHurry, onDone });
  calls.current = { onHurry, onDone };

  // Nothing under it can be pressed while it crosses. A press hurries it.
  useEffect(() => {
    if (!crossing) return;
    const start = performance.now();
    let hurried = false;
    const hurry = (event: Event) => {
      if (event instanceof KeyboardEvent && (event.ctrlKey || event.altKey || event.metaKey || event.key === 'Shift')) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (hurried || (event instanceof KeyboardEvent && event.repeat)) return;
      hurried = true;
      for (const moving of document.querySelectorAll('.act-turn, .felt-fold[data-drawn=crossing]')) {
        moving.getAnimations({ subtree: true }).forEach((a) => a.updatePlaybackRate(HURRIED));
      }
      calls.current.onHurry(Math.max(0, CROSS_MS * pace - (performance.now() - start)) / HURRIED + 120 * pace);
    };
    window.addEventListener('click', hurry, true);
    window.addEventListener('keydown', hurry, true);
    return () => {
      window.removeEventListener('click', hurry, true);
      window.removeEventListener('keydown', hurry, true);
    };
  }, [crossing, pace]);

  useLayoutEffect(() => {
    if (crossing) return;
    const seat = document.querySelector('.run-progress-act');
    const [from, to] = [word.current?.getBoundingClientRect(), seat?.getBoundingClientRect()];
    if (!word.current || !from?.width || !to?.width) {
      calls.current.onDone();
      return;
    }
    const trip = word.current.animate(
      [{ transform: 'none' }, { transform: `translate(${to.left - from.left}px, ${to.top - from.top}px) scale(${to.height / from.height})` }],
      { duration: NAMED_MS * pace, easing: 'cubic-bezier(0.6, 0, 0.25, 1)', fill: 'forwards' });
    trip.onfinish = () => {
      swell(seat, 1.3);
      calls.current.onDone();
    };
    return () => trip.cancel();
    // It goes once, at the speed it set out at.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [crossing]);

  return (
    <div className="act-turn" data-crossing={crossing || undefined} aria-hidden="true">
      <div className="act-frame"><div className="act-still"><span ref={word} className="act-name">{name}</span></div></div>
      {crossing && back && (
        <div className="act-ribbon">
          {CARDS.map((i) => <span key={i} style={{ '--i': i } as CSSProperties}><i style={{ backgroundImage: `url("${back}")` }} /></span>)}
        </div>
      )}
    </div>
  );
}
