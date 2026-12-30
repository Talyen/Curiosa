import { startTransition, useEffect, useRef, useState } from 'react';
import type { MenuPage } from './components/DealtMenu';
import type { Covered } from './game/progress';
import type { RunState } from './game/run';
import { sheetAssets, whenReady } from './preload';

export type ActiveSheet =
  | { kind: 'guide' }
  | { kind: 'options' }
  | { kind: 'pause' }
  | { kind: 'runInfo' }
  | { kind: 'deck' }
  | { kind: 'enemyInspect' }
  | { kind: 'cabinet' };

const RUN_SHEETS: ReadonlySet<ActiveSheet['kind']> = new Set(['pause', 'deck', 'enemyInspect', 'runInfo']);

/** Which screen of the dealt menu a sheet is, if it is one. */
export const menuPage = (sheet: ActiveSheet | null): MenuPage | null =>
  sheet?.kind === 'pause' ? 'menu' : sheet?.kind === 'runInfo' ? 'run' : sheet?.kind === 'guide' || sheet?.kind === 'options' ? sheet.kind : null;

/** Coordinates modal sheets and asset-gated opens. */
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

  const closeSheet = (kind: ActiveSheet['kind']) => setSheet((prev) => (prev?.kind === kind ? null : prev));
  const closeMenu = () => setSheet((prev) => (menuPage(prev) ? null : prev));

  const closeRunSheets = () =>
    setSheet((prev) => (prev && RUN_SHEETS.has(prev.kind) ? null : prev));

  // A whole deck of cards takes more than one frame to build, so the table keeps moving meanwhile.
  const openDeck = () => openSheet({ kind: 'deck' }, true);

  return { sheet, setSheet, openSheet, openDeck, closeSheet, closeMenu, closeRunSheets, cancelPendingSheet };
}
