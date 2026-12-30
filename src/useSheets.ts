import { startTransition, useEffect, useRef, useState } from 'react';
import type { GuideTab } from './components/GuideDialog';
import type { Covered } from './game/progress';
import type { RunState } from './game/run';
import { sheetAssets, whenReady } from './preload';

export type ActiveSheet =
  | { kind: 'guide'; tab: GuideTab }
  | { kind: 'options'; returnToPause?: boolean }
  | { kind: 'pause' }
  | { kind: 'runInfo'; returnToPause?: boolean }
  | { kind: 'deck' }
  | { kind: 'enemyInspect' }
  | { kind: 'cabinet' };

const RUN_SHEETS: ReadonlySet<ActiveSheet['kind']> = new Set(['pause', 'deck', 'enemyInspect', 'runInfo']);

/** Coordinates modal sheets, asset-gated opens, and return-to-pause behavior. */
export function useSheets(run: RunState | null, covered: readonly Covered[]) {
  const [sheet, setSheet] = useState<ActiveSheet | null>(null);
  const pendingSheetRef = useRef<(() => void) | null>(null);

  const cancelPendingSheet = () => {
    pendingSheetRef.current?.();
    pendingSheetRef.current = null;
  };

  useEffect(() => cancelPendingSheet, []);

  const openSheet = (next: ActiveSheet, useTransition = false) => {
    pendingSheetRef.current?.();
    pendingSheetRef.current = whenReady(sheetAssets(next.kind, run, covered), () => {
      pendingSheetRef.current = null;
      if (useTransition) startTransition(() => setSheet(next));
      else setSheet(next);
    });
  };

  const closeSheet = (kind: ActiveSheet['kind']) =>
    setSheet((prev) => {
      if (prev?.kind !== kind) return prev;
      return 'returnToPause' in prev && prev.returnToPause ? { kind: 'pause' } : null;
    });

  const closeRunSheets = () =>
    setSheet((prev) => (prev && RUN_SHEETS.has(prev.kind) ? null : prev));

  // A whole deck of cards takes more than one frame to build, so the table keeps moving meanwhile.
  const openDeck = () => openSheet({ kind: 'deck' }, true);

  return { sheet, setSheet, openSheet, openDeck, closeSheet, closeRunSheets, cancelPendingSheet };
}
