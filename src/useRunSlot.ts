import { useState } from 'react';
import type { RunState } from './game/run';
import type { DeckId } from './game/types';
import { loadRun } from './storage';

/** Keeps the run available even if the browser won't allow storage. */
export function useRunSlot(sandbox: boolean) {
  const [run, setRun] = useState<RunState | null>(() => loadRun(sandbox));
  /** The last deck and Omen chosen. */
  const [lastChoice, setLastChoice] = useState<{ deck: DeckId; omen: number }>(() =>
    run && !run.challenge ? { deck: run.deck, omen: run.omen } : { deck: 'vellum', omen: 0 }
  );
  const reset = () => {
    setRun(null);
    setLastChoice({ deck: 'vellum', omen: 0 });
  };

  /** Another device has saved. The run being played here stays, and will be the newer one. */
  const refresh = (playing: boolean) => {
    if (!playing) setRun(loadRun(sandbox));
  };

  return { run, setRun, lastChoice, setLastChoice, reset, refresh };
}
