import { actName } from '../game/rules';
import type { RunState } from '../game/run';

/** A run the player can go back to. A won one waits so that Endless can still be chosen. */
export const resumable = (run: RunState | null) => (run && run.phase !== 'defeat' ? run : null);

/** Where a run stands, for the menu line that returns to it. */
export function runPlace(run: RunState): string {
  if (run.phase === 'victory') return 'Victory';
  const enemy = run.encounters[run.encounterIndex];
  return `${actName(enemy.act)}, ${run.phase === 'shop' ? 'Curio Shop' : enemy.name}`;
}

/** What starting a run costs while this one is under way. */
export const endsRun = (run: RunState) =>
  run.phase === 'victory' ? 'Ends your won run' : `Ends your run in ${actName(run.encounters[run.encounterIndex].act)}`;
