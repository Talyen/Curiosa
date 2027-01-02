import { type MutableRefObject, useEffect, useRef, useState } from 'react';
import { sfx } from './audio';
import type { Profile } from './game/progress';
import { REAGENTS } from './game/reagents';
import {
  answerEvent,
  enterFight,
  leaveTrophy,
  type Move,
  moveCurio,
  type HandRaise,
  passEvent,
  raisedBetween,
  type RunState,
  startFight,
  takeTrophy,
} from './game/run';
import type { EventId } from './game/types';
import { haptic } from './haptics';
import { handLevelAssets, runAssets, whenReady } from './preload';

interface BetweenFightsOptions {
  run: RunState | null;
  isBusy: boolean;
  leavingRef: MutableRefObject<number>;
  profileRef: MutableRefObject<Profile>;
  commit: (move: Move) => RunState;
  showRun: (settled: RunState) => void;
  leave: (next: () => void, urls?: Iterable<string | undefined | null>, turn?: RunState) => void;
  settleTable: () => void;
  onNextFightIntro: () => void;
  onDealt: (run: RunState) => void;
  onMovedCurio: () => void;
  /** A hand gained levels, from a Tome that lay here or from someone met. */
  onRaised: (raise: HandRaise, origin: DOMRect | null) => void;
}

/** Handles shop trades, encounters, and trophies between combats. */
export function useBetweenFights({
  run,
  isBusy,
  leavingRef,
  profileRef,
  commit,
  showRun,
  leave,
  settleTable,
  onNextFightIntro,
  onDealt,
  onMovedCurio,
  onRaised,
}: BetweenFightsOptions) {
  /** Who was met and what came of it, until the player walks on. */
  const [met, setMet] = useState<{ id: EventId; before: RunState; outcome: string } | null>(null);
  /** Which of a trophy's changes was taken, until the player walks on. */
  const [won, setWon] = useState<{ choice: number; before: RunState } | null>(null);
  /** Calls off a trade whose pictures are still loading. */
  const pendingShopRef = useRef<(() => void) | null>(null);

  const clearBetweenFights = () => {
    // Shown late, it would put the run just left back on the table.
    pendingShopRef.current?.();
    pendingShopRef.current = null;
    setMet(null);
    setWon(null);
  };
  useEffect(() => () => {
    pendingShopRef.current?.();
    pendingShopRef.current = null;
  }, []);

  /** Nothing else can be done while a screen is clearing or a trade's pictures load, or it would act on a run already changed. */
  const isSettling = () => Boolean(leavingRef.current || pendingShopRef.current);

  const handleMoveCurio = (id: string, to: number) => {
    if (!run || isBusy || pendingShopRef.current) return;
    const move = moveCurio(run, id, to);
    if (move.run === run) return;
    onMovedCurio();
    showRun(commit(move));
  };

  const handleNextFight = () => {
    if (!run || isSettling()) return;
    const next = commit(enterFight(startFight(run)));
    leave(() => {
      settleTable();
      onNextFightIntro();
      sfx.cardDeal();
      haptic.press();
      showRun(next);
      onDealt(next);
    }, runAssets(next), next);
  };

  const shopMove = (move: Move, sound?: () => void, paid = true, origin: DOMRect | null = null) => {
    if (!run || move.run === run || isSettling()) return;
    haptic.press();
    // Free picks and even trades move goods without moving coins.
    if (paid && move.run.gold < run.gold) sfx.pay();
    if (paid && move.run.gold > run.gold) sfx.sold();
    sound?.();
    const settled = commit(move);
    const raise = raisedBetween(run, settled);
    let shown = false;
    const cancel = whenReady([...runAssets(settled), ...(raise ? handLevelAssets(raise.kind) : [])], () => {
      shown = true;
      pendingShopRef.current = null;
      showRun(settled);
      if (raise) onRaised(raise, origin);
    });
    if (!shown) pendingShopRef.current = cancel;
  };

  const handleAnswerEvent = (choice: number) => {
    if (!run?.event || isSettling()) return;
    const answer = answerEvent(run, choice, profileRef.current);
    if (answer.run === run) return;
    setMet({ id: run.event, before: run, outcome: answer.outcome });
    const id = run.event;
    // What the dice and the furnace pay is heard once they are done.
    shopMove(answer, () => sfx.meeting(id), id !== 'dice-table' && id !== 'crucible');
  };

  const handleLeaveEvent = () => {
    if (!run || isSettling()) return;
    const next = run.event ? commit(passEvent(run)) : run;
    leave(() => {
      setMet(null);
      sfx.uiClick();
      showRun(next);
    }, runAssets(next));
  };

  const handleTakeTrophy = (choice: number, uids: string[]) => {
    if (!run?.trophy || isSettling()) return;
    const trophyId = run.trophy[choice];
    if (!trophyId) return;
    const move = takeTrophy(run, choice, uids);
    if (move.run === run) return;
    setWon({ choice, before: run });
    const { effect } = REAGENTS[trophyId];
    shopMove(move, () => sfx.reagentApply(effect));
  };

  const handleLeaveTrophy = () => {
    if (!run || isSettling()) return;
    const next = run.trophy ? commit(leaveTrophy(run)) : run;
    leave(() => {
      setWon(null);
      sfx.uiClick();
      showRun(next);
    }, runAssets(next));
  };

  return {
    met,
    won,
    pendingShopRef,
    clearBetweenFights,
    shopMove,
    handleMoveCurio,
    handleNextFight,
    handleAnswerEvent,
    handleLeaveEvent,
    handleTakeTrophy,
    handleLeaveTrophy,
  };
}
