import { type RefObject, useEffect } from 'react';
import { prefersReducedMotion, released } from './motion';

const WAIT = 1800;
const REST = 5200;
const STAGGER = 70;

const MOVES = {
  /** They can be lifted. */
  rise: { frames: ['0 0', '0 -12px', '0 0'], duration: 460 },
  /** They can change places. */
  sway: { frames: ['0 0', '7px 0', '-4px 0', '0 0'], duration: 520 },
};

/**
 * The table shows what can be done with what lies on it, so no words have to. Things left alone stir in turn, the way
 * a hand would move them. It never favors one over another, since which to move is for the player to judge.
 */
export function useNudge(host: RefObject<HTMLElement | null>, things: string, how: keyof typeof MOVES, on: boolean, again = false) {
  useEffect(() => {
    if (!on) return;
    let timer = 0;
    const stir = () => {
      const all = [...(host.current?.querySelectorAll<HTMLElement>(things) ?? [])];
      // Someone already reaching for one doesn't need to be shown.
      if (!prefersReducedMotion() && !all.some((el) => el.matches(':hover, :focus-visible'))) {
        const { frames, duration } = MOVES[how];
        all.forEach((el, i) => released(el.animate(
          frames.map((translate) => ({ translate, easing: 'ease-in-out' })),
          // Added to where each already is, since the cards beside one being reached for step aside.
          { duration, delay: i * STAGGER, composite: 'add' }
        )));
      }
      if (again) timer = window.setTimeout(stir, REST);
    };
    timer = window.setTimeout(stir, WAIT);
    // One under way is left to finish, so nothing drops as it is picked up.
    return () => window.clearTimeout(timer);
  }, [host, things, how, on, again]);
}
