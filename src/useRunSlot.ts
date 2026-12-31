import { useState } from 'react';
import type { RunState } from './game/run';
import type { DeckId } from './game/types';
import { loadRun } from './storage';

type RunKind = 'main' | 'daily';
export const kindOf = (run: RunState): RunKind => (run.dailyDate ? 'daily' : 'main');

/** Keeps every run available even if the browser won't allow storage. */
export function useRunSlot(sandbox: boolean) {
  const [runs, setRuns] = useState<Record<RunKind, RunState | null>>(() => ({
    main: loadRun(sandbox),
    daily: loadRun(sandbox, true),
  }));
  /** Which of the two is on the table, or was last. */
  const [onTable, setOnTable] = useState<RunKind>('main');
  /** Puts a run on the table in its own place, or clears the one that is there. */
  const setRun = (next: RunState | null) => {
    const kind = next ? kindOf(next) : onTable;
    setRuns((held) => ({ ...held, [kind]: next }));
    setOnTable(next ? kind : 'main');
  };
  /** The player's own last deck and Omen. A Daily Deal picks its own, so it leaves these alone. */
  const [lastChoice, setLastChoice] = useState<{ deck: DeckId; omen: number }>(() =>
    runs.main && !runs.main.challenge ? { deck: runs.main.deck, omen: runs.main.omen } : { deck: 'vellum', omen: 0 }
  );
  const reset = () => {
    setRuns({ main: null, daily: null });
    setOnTable('main');
    setLastChoice({ deck: 'vellum', omen: 0 });
  };

  /** Another device has saved. The run being played here stays, and will be the newer one. */
  const refresh = (playing: boolean) => setRuns((held) => ({
    main: playing && onTable === 'main' ? held.main : loadRun(sandbox),
    daily: playing && onTable === 'daily' ? held.daily : loadRun(sandbox, true),
  }));

  return { run: runs[onTable], runs, setRun, lastChoice, setLastChoice, reset, refresh };
}
