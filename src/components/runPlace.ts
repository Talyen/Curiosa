import { actName } from '../game/rules';
import type { RunState } from '../game/run';

/** A run the player can go back to. A win closed before its ending was left can be seen again. */
export const resumable = (run: RunState | null) => (run && run.phase !== 'defeat' ? run : null);

/** What starting a run costs while this one is under way. */
export const endsRun = (run: RunState) => {
  if (run.phase === 'victory') return 'Ends your won run';
  const enemy = run.encounters[run.encounterIndex];
  return enemy ? `Ends your run in ${actName(enemy.act)}` : 'Ends your current run';
};
