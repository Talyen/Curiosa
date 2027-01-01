import { sfx } from './audio';
import { POKER_HAND_DEFS } from './game/pokerEngine';
import type { HandKind } from './game/types';
import { haptic } from './haptics';
import { prefersReducedMotion, released } from './motion';

const worthOf = (kind: HandKind) => POKER_HAND_DEFS[kind].basePower * POKER_HAND_DEFS[kind].baseMult;
const [LEAST, MOST] = [worthOf('pair'), worthOf('flush_five')];

/** How rare a hand is, from 0 for a Pair to 1 for a Flush Five. Its level has no say, so it always greets a player the same. */
export const handWeight = (kind: HandKind) =>
  Math.max(0, Math.min(1, Math.log(worthOf(kind) / LEAST) / Math.log(MOST / LEAST)));

/**
 * The cards chosen have just made a better hand. Those that make it hop together and its name swells, more for a
 * rarer one. It says only what the name already says.
 */
export function raiseHand(whisper: Element | null, cards: HTMLElement[], weight: number) {
  sfx.handFound(weight);
  haptic.tick(true);
  if (prefersReducedMotion()) return;
  // The name and its numbers swell as one line, so they never run over each other.
  released(whisper?.animate([
    { scale: '1', easing: 'cubic-bezier(0.2, 0.6, 0.4, 1)' },
    { scale: String(1.1 + weight * 0.3), offset: 0.3, easing: 'cubic-bezier(0.6, 0, 0.8, 0.5)' },
    { scale: '0.98', offset: 0.72, easing: 'ease-out' },
    { scale: '1' },
  ], { duration: 300 + weight * 140 }));
  hop(cards, 11 + weight * 14, 18 + weight * 16);
}

/** The cards that made the player's best hand ever hop where they were played. */
export function hopCards(ids: string[]) {
  if (prefersReducedMotion()) return;
  const played = ids.flatMap((id) => [...document.querySelectorAll<HTMLElement>(`.flip-card-inner [data-card="${id}"]`)]);
  hop(played.filter((card) => card.offsetWidth), 24, 26);
}

/** They hop in turn, left to right. */
function hop(cards: HTMLElement[], rise: number, apart: number) {
  cards.map((card) => ({ card, left: card.getBoundingClientRect().left })).sort((a, b) => a.left - b.left).forEach(({ card }, i) => {
    // On a phone a card has nothing around it to hop with, and the one just chosen is already on its way up.
    const seat = card.closest('.card-flip-slot')?.querySelector('.flip-card-inner') ?? card;
    if (seat.getAnimations().length) return;
    released(seat.animate([
      { translate: '0px 0px', easing: 'cubic-bezier(0.2, 0.6, 0.4, 1)' },
      { translate: `0px ${-rise}px`, offset: 0.4, easing: 'cubic-bezier(0.6, 0, 0.8, 0.5)' },
      { translate: '0px 1.5px', offset: 0.8, easing: 'ease-out' },
      { translate: '0px 0px' },
    ], { duration: 280, delay: i * apart }));
  });
}
