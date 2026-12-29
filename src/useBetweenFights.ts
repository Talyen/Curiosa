import { type MutableRefObject, useRef, useState } from 'react';
import { sfx } from './audio';
import type { Profile } from './game/progress';
import { REAGENTS } from './game/reagents';
import {
  answerEvent,
  leaveShop,
  leaveTrophy,
  type Move,
  moveCurio,
  openCrate,
  passEvent,
  type RunState,
  skipFight,
  startFight,
  takeTrophy,
} from './game/run';
import type { EventId } from './game/types';
import { haptic } from './haptics';
import { runAssets, whenReady } from './preload';

interface BetweenFightsOptions {
  run: RunState | null;
  isBusy: boolean;
  leavingRef: MutableRefObject<number>;
  profileRef: MutableRefObject<Profile>;
  commit: (move: Move) => RunState;
  showRun: (settled: RunState) => void;
  leave: (next: () => void, urls?: Iterable<string | undefined | null>) => void;
  settleTable: () => void;
  onNextFightIntro: () => void;
  onMovedCurio: () => void;
}

/** Handles shop trades, encounters, trophies, and fight-choice transitions between combats. */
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
  onMovedCurio,
}: BetweenFightsOptions) {
  /** Who was met and what came of it, until the player walks on. */
  const [met, setMet] = useState<{ id: EventId; before: RunState; outcome: string } | null>(null);
  /** Which of a trophy's changes was taken, until the player walks on. */
  const [won, setWon] = useState<{ choice: number; before: RunState } | null>(null);
  /** What missing the last fight brought. */
  const [skipped, setSkipped] = useState<string | null>(null);
  const pendingShopRef = useRef(false);

  const clearBetweenFights = () => {
    setMet(null);
    setWon(null);
    setSkipped(null);
  };

  const handleMoveCurio = (id: string, to: number) => {
    if (!run || isBusy || pendingShopRef.current) return;
    const move = moveCurio(run, id, to);
    if (move.run === run) return;
    onMovedCurio();
    showRun(commit(move));
  };

  const handleNextFight = () => {
    if (!run || leavingRef.current) return;
    const next = commit({ run: startFight(run), events: [] });
    setSkipped(null);
    leave(() => {
      settleTable();
      onNextFightIntro();
      sfx.cardDeal();
      haptic.press();
      showRun(next);
    }, runAssets(next));
  };

  const handleLeaveShop = () => {
    if (!run || leavingRef.current) return;
    if (!run.rival) return handleNextFight();
    const move = leaveShop(run);
    if (move.run === run) return;
    const next = commit(move);
    leave(() => {
      sfx.uiClick();
      haptic.tap();
      showRun(next);
    }, runAssets(next));
  };

  const shopMove = (move: Move, sound?: () => void) => {
    if (!run || move.run === run || leavingRef.current || pendingShopRef.current) return;
    haptic.press();
    // Free picks and even trades move goods without moving coins.
    if (move.run.gold < run.gold) sfx.pay();
    if (move.run.gold > run.gold) sfx.sold();
    sound?.();
    const settled = commit(move);
    pendingShopRef.current = true;
    whenReady(runAssets(settled), () => {
      pendingShopRef.current = false;
      showRun(settled);
    });
  };

  const handleAnswerEvent = (choice: number) => {
    if (!run?.event) return;
    const answer = answerEvent(run, choice, profileRef.current);
    if (answer.run === run) return;
    setMet({ id: run.event, before: run, outcome: answer.outcome });
    const id = run.event;
    shopMove(answer, () => sfx.meeting(id));
  };

  const handleLeaveEvent = () => {
    if (!run || leavingRef.current) return;
    const next = run.event ? commit(passEvent(run)) : run;
    leave(() => {
      setMet(null);
      sfx.uiClick();
      showRun(next);
    }, runAssets(next));
  };

  const handleTakeTrophy = (choice: number, uids: string[]) => {
    if (!run?.trophy || pendingShopRef.current) return;
    const move = takeTrophy(run, choice, uids);
    if (move.run === run) return;
    setWon({ choice, before: run });
    const trophyId = run.trophy[choice];
    if (!trophyId) return;
    const { effect } = REAGENTS[trophyId];
    shopMove(move, () => sfx.reagentApply(effect));
  };

  const handleLeaveTrophy = () => {
    if (!run || leavingRef.current) return;
    const next = run.trophy ? commit(leaveTrophy(run)) : run;
    leave(() => {
      setWon(null);
      sfx.uiClick();
      showRun(next);
    }, runAssets(next));
  };

  const handleSkipFight = () => {
    if (!run) return;
    const reward = run.skipReward;
    const skip = skipFight(run, profileRef.current);
    if (skip.run === run) return;
    setSkipped(skip.outcome);
    if (reward === 'crate' && skip.run.choosingFight && skip.run.crate) {
      const opened = openCrate(skip.run, profileRef.current);
      shopMove({ run: opened.run, events: [...skip.events, ...opened.events] }, sfx.crate);
      return;
    }
    shopMove(skip);
    sfx.unlock(2);
  };

  return {
    met,
    won,
    skipped,
    pendingShopRef,
    clearBetweenFights,
    shopMove,
    handleMoveCurio,
    handleLeaveShop,
    handleNextFight,
    handleAnswerEvent,
    handleLeaveEvent,
    handleTakeTrophy,
    handleLeaveTrophy,
    handleSkipFight,
  };
}
