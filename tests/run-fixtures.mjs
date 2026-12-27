import { STARTING_CURIOS } from '../src/game/progress.ts';
import { STARTING_REAGENTS } from '../src/game/reagents.ts';
import { playCards, startRun } from '../src/game/run.ts';

/** Repeatable randomness. */
export const seeded = (seed = 1) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
export const unlocked = { curios: STARTING_CURIOS, mechanics: ['apothecary', 'tomes'], reagents: STARTING_REAGENTS };
export const begin = (extra = {}) =>
  startRun({ deck: 'vellum', omen: 0, curios: STARTING_CURIOS, traits: false, ...extra }, seeded());
export const first = (run, n = 1) => run.hand.slice(0, n).map((c) => c.id);
export const win = (run) => playCards({ ...run, enemyHp: 1 }, first(run), seeded());
