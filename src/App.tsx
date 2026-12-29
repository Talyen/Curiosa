import { lazy, startTransition, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowDownWideNarrow, BookOpen, GalleryHorizontalEnd, Menu, Skull } from 'lucide-react';
import { sfx, warmAudio } from './audio';
import { ChooseFightPanel } from './components/ChooseFightPanel';
import { DeckDialog } from './components/DeckDialog';
import { EnemyInspectDialog } from './components/EnemyInspectDialog';
import { EnemyStage } from './components/EnemyStage';
import { EventPanel } from './components/EventPanel';
import { TrophyPanel } from './components/TrophyPanel';
import { FeltCloth } from './components/FeltCloth';
import type { GuideTab } from './components/GuideDialog';
import { MainMenu } from './components/MainMenu';
import { PauseDialog } from './components/PauseDialog';
import { type LiveScoreDisplay, PokerTable } from './components/PokerTable';
import { RunInfoDialog } from './components/RunInfoDialog';
import { RunSetup } from './components/RunSetup';
import { DailySetup } from './components/DailySetup';
import { ShopPanel } from './components/ShopPanel';
import { Tooltip } from './components/Tooltip';
import { whileOpen } from './components/whileOpen';
import { topDialog } from './dialogs';
import { holdKept, releaseKept, swell } from './flight';
import { CHALLENGE_BY_ID } from './game/challenges';
import { ELEMENT_LIST } from './game/data';
import { treatmentEffects } from './game/treatments';
import { DECK_BY_ID } from './game/decks';
import {
  applyEvent,
  completeProfile,
  hasFinishedRun,
  hasRunChoices,
  parseProfile,
  type Profile,
  type Unlock,
} from './game/progress';
import { canApply, REAGENTS } from './game/reagents';
import type { DailyDeal } from './game/rng';
import { actName, ROMAN } from './game/rules';
import {
  actBossOf,
  bitterAhead,
  answerEvent,
  applyShopReagent,
  leaveTrophy,
  takeTrophy,
  type Bounty,
  buyCharter,
  buyCurio,
  buyReagent,
  buySpecimen,
  chooseRival,
  continueEndless,
  curioStanding,
  enemyOf,
  fightRulesOf,
  leaveCrate,
  leaveShop,
  type Move,
  moveCard,
  moveCurio,
  openCrate,
  openShop,
  orderMatters,
  passEvent,
  rerollShop,
  earnsStageDiscard,
  rulesOf,
  type RunState,
  scoreCards,
  sellCurio,
  sellReagent,
  sellValue,
  skipFight,
  skipOffer,
  sortHand,
  startFight,
  startRun,
  studyTome,
} from './game/run';
import { SECRET_HAND_ORDER } from './game/pokerEngine';
import { stagesOf, threatRule, THREATS } from './game/threats';
import { TRAITS } from './game/traits';
import type { ChallengeId, DeckId, ElementType, EventId, NewShelf, Relic } from './game/types';
import { haptic } from './haptics';
import { prefersReducedMotion } from './motion';
import { type MusicPlace, setMusicScene } from './music';
import { resumable } from './components/runPlace';
import { dailyAssets, ensureImages, runAheadAssets, runAssets, setupAssets, sheetAssets, titleAssets, warmGameAssets, whenReady } from './preload';
import { clearLog, clearRun, isSessionOnly, loadProfile, loadRun, logMove, logRun, saveProfile, saveRun } from './storage';
import { LEAVE_MS, useCombatPresentation } from './useCombatPresentation';
import { usePreferences } from './usePreferences';
import { HURRY } from './useTimeline';

const CabinetDialog = lazy(() => import('./components/CabinetDialog').then((m) => ({ default: m.CabinetDialog })));
const EndScreen = lazy(() => import('./components/EndScreen').then((m) => ({ default: m.EndScreen })));
const GuideDialog = lazy(() => import('./components/GuideDialog').then((m) => ({ default: m.GuideDialog })));
const OptionsDialog = lazy(() => import('./components/OptionsDialog').then((m) => ({ default: m.OptionsDialog })));

const CabinetSheet = whileOpen(CabinetDialog);
const DeckSheet = whileOpen(DeckDialog);
const EnemyInspectSheet = whileOpen(EnemyInspectDialog);
const GuideSheet = whileOpen(GuideDialog);
const OptionsSheet = whileOpen(OptionsDialog);
const PauseSheet = whileOpen(PauseDialog);
const RunInfoSheet = whileOpen(RunInfoDialog);

type Screen = 'title' | 'setup' | 'daily' | 'run';

type ActiveSheet =
  | { kind: 'guide'; tab: GuideTab }
  | { kind: 'options'; returnToPause?: boolean }
  | { kind: 'pause' }
  | { kind: 'runInfo'; returnToPause?: boolean }
  | { kind: 'deck' }
  | { kind: 'enemyInspect' }
  | { kind: 'cabinet' };

/** What `leavingRef` holds once the last screen has cleared and the next is being made. */
const BUILDING = -2;

const RUN_SHEETS: ReadonlySet<ActiveSheet['kind']> = new Set(['pause', 'deck', 'enemyInspect', 'runInfo']);

type RunKind = 'main' | 'daily';
const kindOf = (run: RunState): RunKind => (run.dailyDate ? 'daily' : 'main');

// Keep every run available even if the browser won't allow storage.
function useRunSlot(sandbox: boolean) {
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
  /** What has been unlocked since the cabinet was last looked through. A resumed run brings its own. */
  const [newUnlocks, setNewUnlocks] = useState<Unlock[]>(() => [...(runs.main?.unlocks ?? []), ...(runs.daily?.unlocks ?? [])]);
  /** The player's own last deck and Omen. A Daily Deal picks its own, so it leaves these alone. */
  const [lastChoice, setLastChoice] = useState<{ deck: DeckId; omen: number }>(() =>
    runs.main && !runs.main.challenge ? { deck: runs.main.deck, omen: runs.main.omen } : { deck: 'vellum', omen: 0 }
  );
  const reset = () => {
    setRuns({ main: null, daily: null });
    setOnTable('main');
    setNewUnlocks([]);
    setLastChoice({ deck: 'vellum', omen: 0 });
  };

  return { run: runs[onTable], runs, setRun, newUnlocks, setNewUnlocks, lastChoice, setLastChoice, reset };
}

/**
 * Presents a run. The rules live in game/run.ts: each move returns its settled result, which is
 * saved at once, and this component animates from the run on screen to that result.
 */
export function App() {
  const { preferences, updatePreferences, restoreDefaults, toggleMute } = usePreferences();
  const [sheet, setSheet] = useState<ActiveSheet | null>(null);
  /** Where the shop shows the purse: beside the act, as in a fight. */
  const [purseSeat, setPurseSeat] = useState<HTMLElement | null>(null);
  /** A shelf the shop has just gained. It says what it sells, that once. */
  const [newShelf, setNewShelf] = useState<NewShelf | null>(null);
  /** Who was met and what came of it, until the player walks on. */
  const [met, setMet] = useState<{ id: EventId; before: RunState; outcome: string } | null>(null);
  /** Which of an elite's changes was taken, until the player walks on. */
  const [won, setWon] = useState<{ choice: number; before: RunState } | null>(null);
  /** What missing the last fight brought. */
  const [skipped, setSkipped] = useState<string | null>(null);
  const goldRef = useRef<HTMLSpanElement>(null);

  // Progress between runs, and the run on screen.
  const [savedProfile, setProfile] = useState(loadProfile);
  const sandboxProfile = useMemo(() => (preferences.unlockAll ? completeProfile() : null), [preferences.unlockAll]);
  const profile = sandboxProfile ?? savedProfile;
  const profileRef = useRef(profile);
  profileRef.current = profile;
  const regular = useRunSlot(false);
  const sandbox = useRunSlot(true);
  const { run, runs, setRun, newUnlocks, setNewUnlocks, lastChoice, setLastChoice } = preferences.unlockAll ? sandbox : regular;
  const mainRun = resumable(runs.main);
  const dailyRun = resumable(runs.daily);
  const [screen, setScreen] = useState<Screen>('title');
  /** The Daily Deal being looked at. */
  const [deal, setDeal] = useState<DailyDeal | null>(null);

  // Choices that haven't changed the run yet.
  const [sortMode, setSortMode] = useState<'rank' | 'element'>('rank');
  const [customHandOrder, setCustomHandOrder] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [applying, setApplying] = useState<number | null>(null);
  const [introKey, setIntroKey] = useState(0);
  const [bounty, setBounty] = useState<Bounty | null>(null);
  const [holdingRestart, setHoldingRestart] = useState(false);

  const speedScale =
    preferences.speed === 'turbo' ? 0.22 : preferences.speed === 'fastest' ? 0.33 : preferences.speed === 'fast' ? 0.5 : 1.0;

  // One screen clears before the next is laid. Nothing else can be pressed on the way.
  const [leaving, setLeaving] = useState(false);
  /** The timer until the next screen, or BUILDING while that is being made. */
  const leavingRef = useRef(0);
  /** What the player keeps crosses from one screen to the next. This runs after the new screen's own effects. */
  const table = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (leaving) holdKept(table.current);
    else {
      if (leavingRef.current === BUILDING) leavingRef.current = 0;
      releaseKept(table.current, speedScale);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leaving]);
  /** Latest committed run while an animation is still playing, so Save & Quit never rolls it back. */
  const pendingRunRef = useRef<RunState | null>(null);
  /** Cancels any earlier in-flight sheet open or shop move if the player chooses something else. */
  const pendingSheetRef = useRef<(() => void) | null>(null);
  const pendingShopRef = useRef(false);

  const openSheet = (next: ActiveSheet, useTransition = false) => {
    pendingSheetRef.current?.();
    pendingSheetRef.current = whenReady(sheetAssets(next.kind, run, newUnlocks), () => {
      pendingSheetRef.current = null;
      if (useTransition) startTransition(() => setSheet(next));
      else setSheet(next);
    });
  };

  const leave = (next: () => void, urls: Iterable<string | undefined | null> = []) => {
    if (leavingRef.current) return;
    pendingSheetRef.current?.();
    pendingSheetRef.current = null;
    if (prefersReducedMotion()) {
      let settledSync = false;
      const cancel = whenReady(urls, () => {
        settledSync = true;
        leavingRef.current = 0;
        setLeaving(false);
        next();
      });
      if (!settledSync) {
        leavingRef.current = -1;
        setLeaving(true);
      } else {
        cancel();
      }
      return;
    }
    const ready = ensureImages(urls);
    setLeaving(true);
    leavingRef.current = window.setTimeout(() => {
      void ready.then(() => {
        if (!leavingRef.current) return;
        leavingRef.current = BUILDING;
        // A whole screen can take more than one frame to build, so the cloth keeps moving meanwhile.
        startTransition(() => {
          setLeaving(false);
          next();
        });
      });
    }, LEAVE_MS * speedScale);
  };
  useEffect(
    () => () => {
      if (leavingRef.current > 0) window.clearTimeout(leavingRef.current);
      leavingRef.current = 0;
      pendingSheetRef.current?.();
      pendingSheetRef.current = null;
    },
    []
  );

  const closeSheet = (kind: ActiveSheet['kind']) =>
    setSheet((prev) => {
      if (prev?.kind !== kind) return prev;
      return 'returnToPause' in prev && prev.returnToPause ? { kind: 'pause' } : null;
    });

  const closeRunSheets = () =>
    setSheet((prev) => (prev && RUN_SHEETS.has(prev.kind) ? null : prev));

  // A whole deck of cards takes more than one frame to build, so the table keeps moving meanwhile.
  const openDeck = () => openSheet({ kind: 'deck' }, true);

  const clearTableControls = () => {
    setSelectedIds([]);
    setCustomHandOrder(false);
    setApplying(null);
  };

  /** The screen has caught up with a committed run. */
  const showRun = (settled: RunState) => {
    pendingRunRef.current = null;
    setRun(settled);
  };

  /** Records a move's progress and saves the run it led to. Refreshing can't take it back. */
  const commit = (move: Move): RunState => {
    const { run: next, events } = move;
    const before = pendingRunRef.current ?? run;
    if (before) logMove(before, move);
    if (preferences.unlockAll) {
      pendingRunRef.current = next;
      saveRun(next, true);
      return next;
    }
    const unlocks = events.flatMap((event) => {
      const result = applyEvent(profileRef.current, event);
      profileRef.current = result.profile;
      return result.unlocked;
    });
    if (events.length) {
      setProfile(profileRef.current);
      saveProfile(profileRef.current);
    }
    if (unlocks.length) setNewUnlocks((earlier) => [...earlier, ...unlocks]);
    const settled = unlocks.length ? { ...next, unlocks: [...next.unlocks, ...unlocks] } : next;
    pendingRunRef.current = settled;
    saveRun(settled, false);
    return settled;
  };

  const beginner = profile.stats.runs <= 1 || !profile.enemies?.length;
  const baseHand = useMemo(
    () => (run ? (customHandOrder ? run.hand : sortHand(run.hand, sortMode)) : []),
    [run, sortMode, customHandOrder]
  );

  const combat = useCombatPresentation({
    run,
    baseHand,
    selectedIds,
    applying,
    beginner,
    speedScale,
    leaving,
    profileRef,
    commit,
    showRun,
    setLeaving,
    onClearTableControls: clearTableControls,
    onClearSelection: () => setSelectedIds([]),
    onClearApplying: () => setApplying(null),
    onFightSettled: ({ settled, payout, newShelf: shelfNote }) => {
      if (settled.phase !== 'playing') closeRunSheets();
      showRun(settled);
      setBounty(payout);
      setNewShelf(shelfNote);
    },
  });

  const { hand, selectedCards, isBusy } = combat;
  const purse = (run?.gold ?? 0) + combat.earned;
  useEffect(() => swell(goldRef.current, 1.2), [purse]);

  const settleTable = () => {
    combat.settle();
    setLeaving(false);
    clearTableControls();
  };

  const keepProfile = (next: Profile) => {
    if (preferences.unlockAll) return;
    profileRef.current = next;
    setProfile(next);
    saveProfile(next);
  };

  /** A replay passes the `traits` its run was dealt with, since unlocking them since would change the deal. */
  const handleBegin = (
    deck: DeckId,
    omen: number,
    seed?: string,
    dailyDate?: string,
    traits?: boolean,
    challenge?: ChallengeId
  ) => {
    if (leavingRef.current) return;
    const { stats, curios, mechanics } = profileRef.current;
    keepProfile({ ...profileRef.current, stats: { ...stats, runs: stats.runs + 1 } });
    if (!dailyDate && !challenge) setLastChoice({ deck, omen });
    const dealt = commit({
      run: startRun({
        deck,
        omen: challenge ? 0 : omen,
        seed,
        dailyDate,
        challenge,
        curios,
        traits: dailyDate || challenge ? true : traits ?? mechanics.includes('traits'),
      }),
      events: [],
    });
    logRun(dealt);
    combat.clearTimers();
    closeRunSheets();
    leave(() => {
      settleTable();
      setBounty(null);
      setMet(null);
      setWon(null);
      setSkipped(null);
      setIntroKey((k) => k + 1);
      setScreen('run');
      sfx.cardDeal();
      haptic.press();
      showRun(dealt);
    }, runAssets(dealt));
  };

  const handleReplaySeed = () => {
    if (!run) return;
    handleBegin(run.deck, run.omen, run.seed, run.dailyDate, run.traits, run.challenge);
  };

  const handleImportProfile = (next: Profile) => {
    keepProfile(next);
    // What was new to the old profile says nothing about this one.
    setNewUnlocks([]);
  };

  const handleResetProfile = () => {
    keepProfile(parseProfile(null));
    setSheet(null);
    settleTable();
    for (const unlockAll of [false, true]) for (const daily of [false, true]) clearRun(unlockAll, daily);
    clearLog();
    regular.reset();
    sandbox.reset();
    pendingRunRef.current = null;
    updatePreferences({ movedCurio: false, movedCard: false, heldToRead: false, unlockAll: false });
    setBounty(null);
    setMet(null);
    setWon(null);
    setSkipped(null);
    setNewShelf(null);
    setScreen('title');
  };

  const handleContinueEndless = () => {
    if (!run || run.phase !== 'victory' || leavingRef.current) return;
    const next = continueEndless(run, profileRef.current);
    if (!next) return;
    const opened = commit(next);
    combat.clearTimers();
    closeRunSheets();
    leave(() => {
      settleTable();
      setBounty(next.bounty);
      showRun(opened);
    }, runAssets(opened));
  };

  const handleSaveAndExit = () => {
    combat.clearTimers();
    closeRunSheets();
    const pending = pendingRunRef.current;
    const left = pending ?? run;
    pendingRunRef.current = null;
    leave(() => {
      settleTable();
      if (pending) setRun(pending.phase === 'defeat' ? null : pending);
      // The shop has already poured this bounty and introduced its shelf.
      setBounty(null);
      setMet(null);
      setWon(null);
      setSkipped(null);
      setNewShelf(null);
      setScreen('title');
    }, titleAssets(left && kindOf(left) === 'main' ? resumable(left) : mainRun));
  };

  /** Returns to a run left earlier. */
  const handleResume = (kept: RunState | null) => {
    if (!kept || leavingRef.current) return;
    let next = kept;
    let owed: Bounty | null = null;
    // A save from before plays settled in one step can stop between the win and its shop.
    if (kept.phase === 'playing' && kept.enemyHp <= 0) {
      if (!kept.endless && kept.encounterIndex >= kept.encounters.length - 1) {
        next = commit({ run: { ...kept, phase: 'victory' }, events: [] });
      } else {
        const shop = openShop(kept, profileRef.current);
        owed = shop.bounty;
        next = commit(shop);
      }
    }
    leave(() => {
      setBounty(owed);
      showRun(next);
      setScreen('run');
    }, runAssets(next));
  };

  const handleAbandonRun = () => {
    combat.clearTimers();
    closeRunSheets();
    pendingRunRef.current = null;
    leave(() => {
      settleTable();
      if (run) clearRun(preferences.unlockAll, kindOf(run) === 'daily');
      setRun(null);
      setScreen('title');
    }, titleAssets(run?.dailyDate ? mainRun : null));
  };

  /** Choose a deck and an Omen, or deal at once when there is nothing to choose yet. */
  const openNewRun = () => {
    if (hasRunChoices(profileRef.current)) leave(() => setScreen('setup'), setupAssets());
    else handleBegin('vellum', 0);
  };

  const openDaily = (today: DailyDeal) => leave(() => {
    setDeal(today);
    setScreen('daily');
  }, dailyAssets(today));

  const startAfterEnd = () => {
    // After a Daily Deal, the player's own run may still be waiting. The setup says what starting over would end.
    if (!hasRunChoices(profileRef.current) && !(run?.dailyDate && mainRun)) return openNewRun();
    leave(() => {
      settleTable();
      if (run) clearRun(preferences.unlockAll, kindOf(run) === 'daily');
      setRun(null);
      setScreen('setup');
    }, setupAssets());
  };

  const preview = useMemo(
    () => {
      if (screen !== 'run' || run?.phase !== 'playing') return null;
      const score = scoreCards(run, selectedCards);
      return score && SECRET_HAND_ORDER.includes(score.patternKey) && !run.runStats.hands?.[score.patternKey]
        ? { ...score, patternName: 'Secret hand' }
        : score;
    },
    [screen, run, selectedCards]
  );

  useEffect(() => {
    warmAudio();
    warmGameAssets(run);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!run) return;
    void ensureImages(runAssets(run)).then(() => {
      void ensureImages(runAheadAssets(run), 0);
    });
  }, [run, screen]);

  const phase = screen === 'run' && run ? run.phase : 'menu';
  const enemy = run ? enemyOf(run) : null;
  const meeting = screen === 'run' && run?.phase === 'shop' ? run.event ?? met?.id : undefined;
  const spoils = !meeting && screen === 'run' && run?.phase === 'shop' ? won?.before.trophy ?? run.trophy : null;
  const choosing = !meeting && !spoils && screen === 'run' && run?.phase === 'shop' && Boolean(run.choosingFight && run.rival);
  const rules = run ? rulesOf(run) : null;
  const earnsDiscard = run ? earnsStageDiscard(run) : false;
  const fight = run ? fightRulesOf(run) : null;
  const inRun = screen === 'run' && (phase === 'playing' || phase === 'shop');

  const act = Math.min(3, (enemy?.act ?? 0) + 1);
  const music: MusicPlace =
    !inRun || !enemy
      ? 'title'
      : phase === 'playing' && enemy.isBoss
        ? 'boss'
        : act === 1
          ? 'act-1'
          : act === 2
            ? 'act-2'
            : 'act-3';
  const mood = phase === 'shop' ? 'shop' : phase === 'playing' && run?.turnsLeft === 1 ? 'last-play' : 'fight';
  useEffect(() => setMusicScene({ place: music, act, mood }), [music, act, mood]);

  const enemyHp = combat.shownHp ?? run?.enemyHp ?? 0;
  const standing = (relic: Relic) => (run ? curioStanding(run, relic) : null);

  // Hold R for 700ms during an active run to quick-restart the same setup/deck.
  const quickRestartRef = useRef<() => void>(() => {});
  quickRestartRef.current = () => {
    if (!run || !inRun || leavingRef.current) return;
    handleReplaySeed();
  };
  useEffect(() => {
    if (!inRun) {
      setHoldingRestart(false);
      return;
    }
    let timer = 0;
    const cancel = () => {
      if (timer) {
        window.clearTimeout(timer);
        timer = 0;
      }
      setHoldingRestart(false);
    };
    const onDown = (event: KeyboardEvent) => {
      if (event.repeat || event.ctrlKey || event.altKey || event.metaKey || topDialog()) return;
      if (event.key !== 'r' && event.key !== 'R') return;
      const target = event.target as HTMLElement | null;
      if (target && target.matches('input, textarea, select')) return;
      if (timer) return;
      setHoldingRestart(true);
      timer = window.setTimeout(() => {
        timer = 0;
        setHoldingRestart(false);
        quickRestartRef.current();
      }, 700);
    };
    const onUp = (event: KeyboardEvent) => {
      if (event.key === 'r' || event.key === 'R') cancel();
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    window.addEventListener('blur', cancel);
    return () => {
      cancel();
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      window.removeEventListener('blur', cancel);
    };
  }, [inRun]);

  // Global keyboard shortcuts (H = Hands, V = Deck, M = Mute, Esc = Pause in Shop).
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
      const target = event.target as HTMLElement | null;
      if (target && target.matches('input, textarea, select')) return;

      if (event.key === 'm' || event.key === 'M') {
        toggleMute();
        return;
      }
      if (topDialog()) return;

      if (event.key === 'h' || event.key === 'H') {
        sfx.uiClick();
        setSheet({ kind: 'guide', tab: 'hands' });
        return;
      }
      if ((event.key === 'v' || event.key === 'V') && inRun) {
        sfx.uiClick();
        openDeck();
        return;
      }
      if (event.key === 'Escape' && screen === 'run' && phase === 'shop') {
        // ShopPanel handles Esc while its side place is in use. Otherwise it pauses.
        if (!document.querySelector('.shop-detail')) {
          event.preventDefault();
          sfx.uiClick();
          setSheet({ kind: 'pause' });
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // The deck only uses the run to load pictures early, and muting only reads whether sound is off.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inRun, screen, phase, preferences.audio.muted]);

  /** The last selection cleared, which a second press puts back. */
  const clearedRef = useRef<string[]>([]);
  const handleClear = () => {
    if (!selectedIds.length) {
      const back = applying === null ? clearedRef.current.filter((id) => run?.hand.some((c) => c.id === id)) : [];
      clearedRef.current = [];
      if (!back.length) return;
      sfx.cardSelect(true);
      haptic.tap();
      setSelectedIds(back);
      return;
    }
    clearedRef.current = applying === null ? selectedIds : [];
    sfx.cardSelect(false);
    haptic.tap();
    setSelectedIds([]);
  };

  const nextSort = sortMode === 'rank' ? 'element' : 'rank';
  const handleSort = () => {
    sfx.sort();
    haptic.tap();
    setCustomHandOrder(false);
    setSortMode(nextSort);
  };

  const handleMoveCard = (id: string, to: number) => {
    if (!run || isBusy) return;
    const base = customHandOrder ? run : { ...run, hand };
    const move = moveCard(base, id, to);
    if (move.run === base) return;
    setCustomHandOrder(true);
    updatePreferences({ movedCard: true });
    showRun(commit(move));
  };

  const putReagentBack = () => {
    sfx.jar(false);
    haptic.tap();
    setApplying(null);
  };

  const handleToggleCard = (id: string) => {
    if (!run || isBusy) return;
    const satchelId = applying === null ? undefined : run.satchel[applying];
    const limit = satchelId ? REAGENTS[satchelId].targets : 5;
    // The last card a reagent can take uses it, so there is nothing left to confirm.
    if (applying !== null && !selectedIds.includes(id) && selectedIds.length === limit - 1) {
      combat.applyReagent([...selectedIds, id]);
      return;
    }
    clearedRef.current = [];
    sfx.cardSelect(!selectedIds.includes(id));
    haptic.tap();
    // A sweep can toggle several cards before the next render, so each builds on the last.
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < limit ? [...prev, id] : prev
    );
  };

  const handlePickReagent = (slot: number) => {
    if (!run || isBusy) return;
    if (applying === slot) return putReagentBack();
    sfx.jar(true);
    haptic.tap();
    const reagentId = run.satchel[slot];
    if (!reagentId) return;
    const reagent = REAGENTS[reagentId];
    // Kept in the order they were chosen, since an Alembic overwrites the first.
    const usable = selectedIds.filter((id) =>
      selectedCards.some((c) => c.id === id && canApply(reagent, c, run.deck))
    );
    setSelectedIds(usable.length <= reagent.targets ? usable : []);
    setApplying(slot);
  };

  const handleMoveCurio = (id: string, to: number) => {
    if (!run || isBusy || pendingShopRef.current) return;
    const move = moveCurio(run, id, to);
    if (move.run === run) return;
    updatePreferences({ movedCurio: true });
    showRun(commit(move));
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

  const handleNextFight = () => {
    if (!run || leavingRef.current) return;
    const next = commit({ run: startFight(run), events: [] });
    setSkipped(null);
    leave(() => {
      settleTable();
      setIntroKey((k) => k + 1);
      sfx.cardDeal();
      haptic.press();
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

  const scoreDisplay: LiveScoreDisplay | null =
    combat.animScore ??
    (preview
      ? {
          handName: preview.patternName,
          handLevel: preview.patternLevel,
          power: preview.basePower,
          mult: preview.baseMult,
          elementalMult: preview.elementalMult,
          affinities: combat.affinitiesOf(preview),
          totalDamage: null,
          named: beginner,
          isAnimating: false,
          pulseKey: 0,
        }
      : null);

  // What a new player needs is shown by the cards and Curios themselves, and never written on the table. An untouched
  // first hand stirs until a card is chosen. Curios and cards sway when their order matters, until one has been moved.
  const nudge =
    !run || !fight || run.phase !== 'playing' || applying !== null
      ? null
      : beginner && run.encounterIndex === 0 && run.turnsLeft === fight.plays && run.discardsLeft === fight.discards && !selectedIds.length
        ? 'hand' as const
        : !preferences.movedCurio && orderMatters(run.relics)
          ? 'curios' as const
          : !preferences.movedCard && selectedIds.length > 1 &&
              (run.relics.some((r) => r.id === 'metronome' || r.id === 'carving-knife') ||
                (hand.some((c) => c.treatment === 'runed') && hand.some((c) => c.treatment === 'crystal')))
            ? 'cards' as const
            : null;

  // A trait is a rule for this fight, so it is said once in full as the opponent arrives. After the first
  // move only its name stays, which opens the rule again. Three or more would fill the table.
  const arrivalNotes =
    run?.phase === 'playing' &&
    fight &&
    enemy &&
    enemy.traits.length <= 2 &&
    run.turnsLeft === fight.plays &&
    run.discardsLeft === fight.discards
      ? enemy.traits.map((t) => ({ name: TRAITS[t].name, rule: TRAITS[t].rule(enemy) }))
      : [];
  // Until a player has won a run, phases and stages are said the same way.
  if (
    enemy &&
    fight &&
    run?.phase === 'playing' &&
    !profile.stats.wins &&
    stagesOf(enemy) > 1 &&
    enemy.traits.length < 2 &&
    run.turnsLeft === fight.plays &&
    run.discardsLeft === fight.discards
  ) {
    arrivalNotes.push(
      enemy.isBoss
        ? {
            name: 'Phases',
            rule: 'Emptying its bar flips it into a new phase, stopping its move' + (earnsDiscard ? ' and granting +1 Discard.' : '.'),
          }
        : {
            name: 'Stages',
            rule: 'No hand reaches past a notch. Breaking one stops its next move' + (earnsDiscard ? ' and gains 1 Discard.' : '.'),
          }
    );
  }

  // A boss's own move is unlike anything met before, so it is said as its traits are while there is room.
  if (enemy && fight && run?.phase === 'playing' && run.threat && THREATS[run.threat].by && arrivalNotes.length < 2 &&
      run.turnsLeft === fight.plays && run.discardsLeft === fight.discards) {
    arrivalNotes.push({ name: THREATS[run.threat].short, rule: threatRule(run.threat, enemy) });
  }

  const menace =
    run?.phase === 'playing' && fight && fight.plays > 1
      ? Math.min(1, Math.max(0, (fight.plays - run.turnsLeft) / (fight.plays - 1)))
      : 0;

  const actFights = useMemo(() => {
    if (!run || !enemy) return [];
    return run.encounters.map((enc, idx) => ({ enc, idx })).filter(({ enc }) => enc.act === enemy.act);
  }, [run, enemy]);

  const deckCount = (phase === 'shop' ? run?.template : run?.drawPile)?.length ?? 0;
  const lodestoneElement = useMemo(() => {
    if (run?.deck !== 'lodestone') return undefined;
    // Every Lodestone deck is built around one element, so it is the most common one.
    const count = (el: ElementType) => run.template.filter((c) => c.element === el).length;
    return [...ELEMENT_LIST].sort((a, b) => count(b) - count(a))[0];
  }, [run?.deck, run?.template]);
  const deckSize = (phase === 'shop' ? run?.template.length : run?.deckSize) ?? 0;

  return (
    <div
      className="game-viewport"
      style={{ '--game-speed': speedScale * (combat.hurried ? HURRY : 1) } as React.CSSProperties}
    >
      <main ref={table} className={`felt-table is-proportional ${leaving ? 'is-leaving' : ''}`}
        onClickCapture={(event) => { if (pendingShopRef.current) event.stopPropagation(); }}>
        <FeltCloth
          act={screen === 'run' && enemy ? enemy.act + 1 : 1}
          boss={screen === 'run' && phase === 'playing' && enemy?.isBoss ? enemy : null}
          dread={screen === 'run' ? menace * menace : 0}
        />
        {/* Top-left Run Progress pill during an active run */}
        {inRun && run && enemy && (
          <Tooltip variant="compact" preferred="right" omitAriaDescription content="Run overview">
            <button
              type="button"
              className="run-progress-pill"
              data-linger="progress"
              onClick={() => setSheet({ kind: 'runInfo' })}
              aria-label={`Run overview: ${actName(enemy.act)}, ${run.challenge ? CHALLENGE_BY_ID[run.challenge].name : DECK_BY_ID[run.deck].name}${run.omen > 0 ? `, Omen ${ROMAN[run.omen]}` : ''}, $${phase === 'shop' ? run.gold : purse}`}
            >
              <span className="run-progress-act">{actName(enemy.act)}</span>
              <span className="run-progress-pips" aria-hidden="true">
                {actFights.map(({ enc, idx }) => {
                  const isPast =
                    idx < run.encounterIndex || (idx === run.encounterIndex && phase === 'shop');
                  const isCurrent = idx === run.encounterIndex && phase === 'playing';
                  return (
                    <span
                      key={idx}
                      className={`run-pip ${enc.isBoss ? 'is-boss' : ''} ${isPast ? 'is-cleared' : isCurrent ? 'is-current' : ''}`}
                    >
                      {enc.isBoss && <Skull size={13} />}
                    </span>
                  );
                })}
              </span>
              {phase === 'shop' && <span ref={setPurseSeat} className="run-progress-gold" aria-hidden="true" />}
              {phase === 'playing' && (
                <span ref={goldRef} className="run-progress-gold" aria-hidden="true">
                  ${purse}
                </span>
              )}
            </button>
          </Tooltip>
        )}

        {holdingRestart && (
          <div className="hold-restart-pill" role="status" aria-live="polite">
            <span className="hold-restart-bar" aria-hidden="true" />
            <span>Holding R to restart</span>
          </div>
        )}
        {inRun && run && (
          <>
            <div className="table-utility-cluster" data-linger="tools" role="toolbar" aria-label="Table tools">
              {/* First, so the others hold still when there is no hand to sort. */}
              {phase === 'playing' && (
                <Tooltip variant="compact" preferred="bottom" omitAriaDescription content={`Sort by ${nextSort} (S)`}>
                  <button type="button" className="table-util-btn" data-sort disabled={isBusy} onClick={handleSort} aria-label={`Sort by ${nextSort}`}>
                    <ArrowDownWideNarrow size={23} />
                  </button>
                </Tooltip>
              )}
              <Tooltip variant="compact" preferred="bottom" omitAriaDescription content="Deck (V)">
                <button
                  type="button"
                  className="table-util-btn"
                  data-deck
                  onClick={() => {
                    sfx.uiClick();
                    openDeck();
                  }}
                  aria-label={phase === 'shop' ? `Deck, ${deckCount} cards` : `Deck, ${deckCount} of ${deckSize} cards left to draw`}
                >
                  <GalleryHorizontalEnd size={23} />
                </button>
              </Tooltip>
              <Tooltip variant="compact" preferred="bottom" omitAriaDescription content="Poker hands (H)">
                <button
                  type="button"
                  className="table-util-btn"
                  onClick={() => {
                    sfx.uiClick();
                    setSheet({ kind: 'guide', tab: 'hands' });
                  }}
                  data-hands-book
                  aria-label="Poker hands"
                >
                  <BookOpen size={23} />
                </button>
              </Tooltip>
              <Tooltip variant="compact" preferred="left" omitAriaDescription content="Pause (Esc)">
                <button
                  type="button"
                  className="table-util-btn"
                  data-pause
                  onClick={() => {
                    sfx.uiClick();
                    setSheet({ kind: 'pause' });
                  }}
                  aria-label="Pause"
                >
                  <Menu size={23} />
                </button>
              </Tooltip>
            </div>
          </>
        )}

        {screen === 'title' && (
          <MainMenu
            profile={profile}
            mainRun={mainRun}
            dailyRun={dailyRun}
            hasNewUnlocks={newUnlocks.length > 0}
            onResume={handleResume}
            onOpenNewRun={openNewRun}
            onOpenDaily={openDaily}
            onOpenCabinet={() => openSheet({ kind: 'cabinet' }, true)}
            onOpenHowToPlay={() => openSheet({ kind: 'guide', tab: 'rules' })}
            onOpenOptions={() => openSheet({ kind: 'options' })}
          />
        )}

        {screen === 'setup' && (
          <RunSetup
            profile={profile}
            fresh={newUnlocks}
            initialDeck={lastChoice.deck}
            initialOmen={Math.min(lastChoice.omen, profile.omen)}
            replaces={mainRun}
            onBack={() => leave(() => setScreen('title'), titleAssets(mainRun))}
            onBegin={(deck, omen, seed, challenge) => {
              // The rack has shown its new decks.
              setNewUnlocks((earlier) => earlier.filter((u) => u.kind !== 'deck'));
              handleBegin(deck, omen, seed, undefined, undefined, challenge);
            }}
          />
        )}

        {screen === 'daily' && deal && (
          <DailySetup
            profile={profile}
            deal={deal}
            endsDeal={Boolean(dailyRun && dailyRun.phase !== 'victory')}
            onBack={() => leave(() => setScreen('title'), titleAssets(mainRun))}
            onBegin={({ deck, omen, seed, dateKey }) => handleBegin(deck, omen, seed, dateKey)}
          />
        )}

        {screen === 'run' && run?.phase === 'playing' && enemy && fight && (
          <PokerTable
            hand={hand}
            relics={run.relics}
            boundCurios={run.boundCurios ?? []}
            selectedIds={selectedIds}
            discardingIds={combat.discardingIds}
            // A play or a discard is spent the moment it is committed, not once its cards have cleared.
            turnsLeft={run.turnsLeft - (combat.casting ? 1 : 0)}
            discardsLeft={run.discardsLeft - (combat.discardingIds.length ? 1 : 0)}
            enemy={enemy}
            enemyBanner={
              <EnemyStage
                enemy={enemy}
                currentHp={enemyHp}
                casting={Boolean(combat.casting)}
                impactDamage={combat.impactDamage}
                impactTag={combat.impactTag}
                damageFlashKey={combat.damageFlashKey}
                screenShake={preferences.shake}
                speedScale={speedScale}
                hitScale={speedScale * (combat.hurried ? HURRY : 1)}
                vanquished={combat.vanquished}
                introKey={introKey}
                menace={menace}
                answer={combat.answer}
                earnsDiscard={earnsDiscard}
                threat={run.threat}
                overdue={run.overdue}
                braced={run.braced}
                bitterResistance={fight?.bitterResistance ?? false}
                meets={preview ? { weakness: preview.hitWeakness, resistance: preview.hitResistance } : undefined}
                onInspect={() => openSheet({ kind: 'enemyInspect' })}
              />
            }
            markedId={run.threat === 'heat' ? undefined : run.marked}
            rootedIds={run.rooted}
            heatedId={run.threat === 'heat' ? run.marked : undefined}
            hushedId={run.hushed}
            hushTargetId={run.threat === 'hush' ? run.relics[0]?.id : undefined}
            relicFlare={combat.relicFlare}
            curioStanding={standing}
            scoreDisplay={scoreDisplay}
            preview={preview}
            casting={combat.casting}
            speedScale={speedScale}
            onClear={handleClear}
            onToggleCard={handleToggleCard}
            onMoveCard={handleMoveCard}
            onMoveCurio={handleMoveCurio}
            onPlayHand={combat.playHand}
            onDiscard={combat.discard}
            onSort={handleSort}
            deckId={run.deck}
            deckElement={lodestoneElement}
            satchel={run.satchel}
            applying={applying}
            cardFx={combat.reagentAct?.fx ?? null}
            onPickReagent={handlePickReagent}
            onCancelReagent={putReagentBack}
            onApplyReagent={() => combat.applyReagent()}
            onOpenPause={() => setSheet({ kind: 'pause' })}
            onHurry={() => combat.casting && combat.hurry()}
            nudge={nudge}
            arrivalNotes={arrivalNotes}
          />
        )}

        {meeting && run && (
          <EventPanel
            key={meeting}
            id={meeting}
            before={met?.before ?? run}
            run={run}
            outcome={met?.outcome ?? null}
            purseSeat={purseSeat}
            onAnswer={handleAnswerEvent}
            onLeave={handleLeaveEvent}
          />
        )}

        {spoils && run && enemy && (
          <TrophyPanel
            key={run.encounterIndex}
            enemy={enemy}
            offers={spoils}
            before={won?.before ?? run}
            run={run}
            taken={won?.choice ?? null}
            purseSeat={purseSeat}
            onTake={handleTakeTrophy}
            onLeave={handleLeaveTrophy}
          />
        )}

        {screen === 'run' && run?.phase === 'shop' && rules && !meeting && !spoils && !choosing && (
          <ShopPanel
            purseSeat={purseSeat}
            speedScale={speedScale}
            deck={run.deck}
            firstRun={!hasFinishedRun(profile)}
            newShelf={newShelf}
            teachHold={!preferences.heldToRead && window.matchMedia('(pointer: coarse)').matches}
            onHold={() => { if (!preferences.heldToRead) updatePreferences({ heldToRead: true }); }}
            gold={run.gold}
            relics={run.relics}
            shopRelics={run.shopRelics}
            shrineOffers={run.shrineOffers}
            apothecary={run.apothecary}
            specimen={run.specimen}
            shopCharter={run.shopCharter ?? null}
            crate={run.crate ?? null}
            boundCurios={run.boundCurios ?? []}
            shopBoundCurios={run.shopBoundCurios ?? []}
            shopSample={run.shopSample ?? []}
            satchel={run.satchel}
            rerollCost={run.rerollCost}
            freeRerollAvailable={Boolean(run.freeRerollAvailable)}
            pokerLevels={run.pokerLevels}
            handsPlayed={run.runStats.hands ?? {}}
            multScale={rules.multScale}
            standing={standing}
            sellPrice={(r) => sellValue(r, run)}
            maxCurios={rules.maxCurios}
            maxSatchel={rules.satchelSize}
            nextTier={run.encounters[run.encounterIndex + 1]?.tier ?? 'normal'}
            bounty={bounty}
            onBuyRelic={(id) => shopMove(buyCurio(run, id))}
            onBuyShrine={(id) => shopMove(studyTome(run, id), sfx.pageTurn)}
            onBuyReagent={(id) => shopMove(buyReagent(run, id))}
            onBuyCharter={(id) => shopMove(buyCharter(run, id), sfx.pageTurn)}
            onOpenCrate={() => shopMove(openCrate(run, profileRef.current), sfx.crate)}
            onLeaveCrate={() => shopMove(leaveCrate(run), sfx.cardDeal)}
            onUseReagent={(slot, uids, effect) => shopMove(applyShopReagent(run, slot, uids), () => sfx.reagentApply(effect))}
            onBuySpecimen={() => shopMove(buySpecimen(run))}
            onRerollShop={() => shopMove(rerollShop(run, profileRef.current), sfx.cardDeal)}
            onMoveCurio={handleMoveCurio}
            onSellCurio={(id) => shopMove(sellCurio(run, id))}
            onSellReagent={(slot) => shopMove(sellReagent(run, slot))}
            onNextEncounter={handleLeaveShop}
          />
        )}

        {choosing && run && rules && run.rival && (
          <ChooseFightPanel
            purseSeat={purseSeat}
            gold={run.gold}
            opponents={[run.encounters[run.encounterIndex + 1]!, run.rival]}
            rivalChosen={Boolean(run.rivalChosen)}
            skipFor={skipOffer(run)}
            skipped={skipped}
            crate={run.crate ?? null}
            relics={run.relics}
            boundCurios={run.boundCurios ?? []}
            satchel={run.satchel}
            pokerLevels={run.pokerLevels}
            handsPlayed={run.runStats.hands ?? {}}
            multScale={rules.multScale}
            standing={standing}
            sellPrice={(r) => sellValue(r, run)}
            maxCurios={rules.maxCurios}
            maxSatchel={rules.satchelSize}
            pinsUnlocked={Boolean(run.dailyPool) || profile.reagents.some((id) => REAGENTS[id]?.effect.kind === 'pin')}
            bitterResistance={bitterAhead(run)}
            onHold={() => { if (!preferences.heldToRead) updatePreferences({ heldToRead: true }); }}
            onChooseRival={(chosen) => shopMove(chooseRival(run, chosen), () => sfx.goods(false))}
            onSkip={handleSkipFight}
            onStartFight={handleNextFight}
            onBuyRelic={(id) => shopMove(buyCurio(run, id))}
            onBuyReagent={(id) => shopMove(buyReagent(run, id))}
            onBuyShrine={(id) => shopMove(studyTome(run, id), sfx.pageTurn)}
            onLeaveCrate={() => shopMove(leaveCrate(run), sfx.cardDeal)}
            onMoveCurio={handleMoveCurio}
            onSellCurio={(id) => shopMove(sellCurio(run, id))}
            onSellReagent={(slot) => shopMove(sellReagent(run, slot))}
          />
        )}

        {screen === 'run' && run && enemy && (phase === 'victory' || phase === 'defeat') && (
          <Suspense fallback={null}>
            <EndScreen
              run={run}
              profile={profile}
              enemy={enemy}
              enemyHp={enemyHp}
              onMenu={run.phase === 'victory' ? handleSaveAndExit : handleAbandonRun}
              onEndless={handleContinueEndless}
              onReplay={handleReplaySeed}
              onNewRun={startAfterEnd}
            />
          </Suspense>
        )}
      </main>

      <Suspense fallback={null}>
        <GuideSheet
          open={sheet?.kind === 'guide'}
          onClose={() => closeSheet('guide')}
          initialTab={sheet?.kind === 'guide' ? sheet.tab : 'hands'}
          pokerLevels={(inRun && run?.pokerLevels) || {}}
          handsPlayed={(inRun && run?.runStats.hands) || {}}
          interestCap={inRun && rules ? rules.interestCap : undefined}
          multScale={inRun && rules ? rules.multScale : 1}
          bitterResistance={(inRun && fight?.bitterResistance) || false}
        />
      </Suspense>

      {run && enemy && (
        <PauseSheet
          open={sheet?.kind === 'pause'}
          onClose={() => closeSheet('pause')}
          onOpenRunInfo={() => setSheet({ kind: 'runInfo', returnToPause: true })}
          onOpenOptions={() => setSheet({ kind: 'options', returnToPause: true })}
          sessionOnly={isSessionOnly(preferences.unlockAll, Boolean(run.dailyDate))}
          onRestartRun={handleReplaySeed}
          onSaveAndExit={handleSaveAndExit}
        />
      )}

      {run && (
        <RunInfoSheet
          open={sheet?.kind === 'runInfo'}
          onClose={() => closeSheet('runInfo')}
          deck={run.deck}
          challenge={run.challenge}
          omen={run.omen}
          encounters={run.encounters}
          encounterIndex={run.encounterIndex}
          phase={run.phase}
          charters={run.charters ?? []}
          extraCurioSlots={run.extraCurioSlots ?? 0}
          handSizeMod={run.handSizeMod ?? 0}
          discardPenalty={run.discardPenalty ?? 0}
          pokerLevels={run.pokerLevels}
          handsPlayed={run.runStats.hands ?? {}}
          seed={run.seed}
          dailyDate={run.dailyDate}
          payout={bounty}
          actBoss={actBossOf(run)}
          bitterResistance={bitterAhead(run)}
        />
      )}

      <Suspense fallback={null}>
        <OptionsSheet
          open={sheet?.kind === 'options'}
          onClose={() => closeSheet('options')}
          preferences={preferences}
          atTitle={screen === 'title'}
          onPreferencesChange={updatePreferences}
          onRestoreDefaults={restoreDefaults}
          profile={savedProfile}
          onImportProfile={handleImportProfile}
          onResetProfile={handleResetProfile}
        />
      </Suspense>

      <DeckSheet
        open={sheet?.kind === 'deck'}
        onClose={() => closeSheet('deck')}
        deck={run?.template ?? []}
        drawPile={phase === 'shop' ? undefined : run?.drawPile}
        drawn={run ? [...run.hand, ...(run.discardPile ?? [])] : undefined}
        deckId={run?.deck}
        effects={run ? treatmentEffects(run.relics, run.hushed) : undefined}
      />

      {enemy && fight && (
        <EnemyInspectSheet
          open={sheet?.kind === 'enemyInspect'}
          onClose={() => closeSheet('enemyInspect')}
          enemy={enemy}
          currentHp={enemyHp}
          bitterResistance={fight?.bitterResistance ?? false}
          earnsDiscard={earnsDiscard}
          threat={run?.threat}
          overdue={run?.overdue}
        />
      )}

      <Suspense fallback={null}>
        <CabinetSheet
          open={sheet?.kind === 'cabinet'}
          onClose={() => {
            closeSheet('cabinet');
            setNewUnlocks([]);
          }}
          profile={profile}
          fresh={newUnlocks}
          dailyUnderWay={Boolean(dailyRun && dailyRun.phase !== 'victory')}
          onReplayRun={handleBegin}
        />
      </Suspense>
    </div>
  );
}

export default App;
