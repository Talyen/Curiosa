import { actName } from '../game/rules';
import type { RunState } from '../game/run';

/** A run the player can go back to. A win closed before its ending was left can be seen again. */
export const resumable = (run: RunState | null) => (run && run.phase !== 'defeat' ? run : null);

/** Where a run stands, for the menu line that returns to it. */
export function runPlace(run: RunState): string {
  if (run.phase === 'victory') return 'Victory';
  const enemy = run.encounters[run.encounterIndex];
  if (!enemy) return 'Curiosa';
  return `${actName(enemy.act)}, ${run.phase === 'shop' ? 'Curio Shop' : enemy.name}`;
}

/** What starting a run costs while this one is under way. */
export const endsRun = (run: RunState) => {
  if (run.phase === 'victory') return 'Ends your won run';
  const enemy = run.encounters[run.encounterIndex];
  // The player's own run waits beside a Daily Deal, so this says which of the two it means.
  const which = run.dailyDate ? 'unfinished deal' : 'run';
  return enemy ? `Ends your ${which} in ${actName(enemy.act)}` : `Ends your current ${which}`;
};
