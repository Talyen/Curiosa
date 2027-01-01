import { lazy, startTransition, Suspense, useCallback, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { ArrowDownWideNarrow, BookOpen, GalleryHorizontalEnd, Menu, Skull } from 'lucide-react';
import { sfx, warmAudio } from './audio';
import { isKey, keyName } from './bindings';
import { Reach } from './components/CardEffect';
import { DeckDialog } from './components/DeckDialog';
import { armorCapOf, HEATED_CAP, hasTrait } from './game/traits';
import { EnemyInspectDialog } from './components/EnemyInspectDialog';
import { EndScreen } from './components/EndScreen';
import { EnemyStage } from './components/EnemyStage';
import { EventPanel } from './components/EventPanel';
import { HandLevel } from './components/HandLevel';
import { TrophyPanel } from './components/TrophyPanel';
import { ACT_TURN_MS, ActTurn } from './components/ActTurn';
import { FeltCloth } from './components/FeltCloth';
import { MainMenu } from './components/MainMenu';
import { OpeningRoom } from './components/OpeningRoom';
import { type LiveScoreDisplay, PokerTable } from './components/PokerTable';
import { RunSetup } from './components/RunSetup';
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
} from './game/progress';
import { canApply, REAGENTS } from './game/reagents';
import { seedAttunement } from './game/rng';
import { actName, ROMAN } from './game/rules';
import {
  applyShopReagent,
  type Bounty,
  buyCurio,
  ailingIds,
  aimedAt,
  answersTo,
  standsGround,
  mendAhead,
  wouldFoil,
  beatsDuel,
  buyReagent,
  buySpecimen,
  canLeave,
  bladesAfter,
  heedsCall,
  isUnder,
  nextResistance,
  pleases,
  underBlades,
  turningAhead,
  curioStanding,
  enemyOf,
  enterFight,
  keepOpening,
  openingPicks,
  fightRulesOf,
  leaveCrate,
  type HandRaise,
  type Move,
  moveCard,
  openCrate,
  openShop,
  orderMatters,
  rerollShop,
  rulesOf,
  type RunState,
  scoreCards,
  sellCurio,
  sellReagent,
  takeBack,
  reagentPrice,
  scoringOf,
  sellValue,
  sortHand,
  startRun,
  studyTome,
  nextDiscardWakes,
  openLock,
  silenced,
} from './game/run';
import { SECRET_HAND_ORDER, UNNAMED_HAND } from './game/pokerEngine';
import { TOLL } from './game/threats';
import type { ArcanaCard, ElementType, NewShelf, Relic } from './game/types';
import { onSavesChanged } from './device';
import { haptic } from './haptics';
import { keepingPlace, prefersReducedMotion } from './motion';
import { type MusicPlace, setMusicScene } from './music';
import { resumable } from './components/runPlace';
import { deckArtOf, ensureImages, runAheadAssets, runAssets, setupAssets, titleAssets, warmGameAssets, whenReady } from './preload';
import { clearLog, clearRun, isSessionOnly, loadProfile, logMove, logRun, saveProfile, saveRun } from './storage';
import { useBetweenFights } from './useBetweenFights';
import { LEAVE_MS, useCombatPresentation } from './useCombatPresentation';
import { usePreferences } from './usePreferences';
import { useRunSlot } from './useRunSlot';
import { menuPage, useSheets } from './useSheets';
import { HURRY } from './useTimeline';

const loadCollection = () => import('./components/CollectionDialog').then((m) => ({ default: m.CollectionDialog }));
const CollectionDialog = lazy(loadCollection);
const loadMenu = () => import('./components/DealtMenu').then((m) => ({ default: m.DealtMenu }));
const DealtMenu = lazy(loadMenu);

const CollectionSheet = whileOpen(CollectionDialog);
const DeckSheet = whileOpen(DeckDialog);
const EnemyInspectSheet = whileOpen(EnemyInspectDialog);
const MenuSheet = whileOpen(DealtMenu);

type Screen = 'title' | 'setup' | 'run';

/** What `leavingRef` holds once the last screen has cleared and the next is being made. */
const BUILDING = -2;

/** The cards in hand its next move is after, or already has hold of. */
const targetsOf = (run: RunState) => {
  const ids = [...aimedAt(run), ...(run.ailing?.ids ?? [])];
  return run.hand.filter((c) => ids.includes(c.id));
};

/**
 * Presents a run. The rules live in game/run.ts: each move returns its settled result, which is
 * saved at once, and this component animates from the run on screen to that result.
 */
export function App() {
  const { preferences, updatePreferences, restoreDefaults, toggleMute } = usePreferences();
  /** Where the shop shows the purse: beside the act, as in a fight. */
  const [purseSeat, setPurseSeat] = useState<HTMLElement | null>(null);
  const [undoSeat, setUndoSeat] = useState<HTMLElement | null>(null);
  /** A shelf the shop has just gained. It says what it sells, that once. */
  const [newShelf, setNewShelf] = useState<NewShelf | null>(null);
  const goldRef = useRef<HTMLSpanElement>(null);

  // Progress between runs, and the run on screen.
  const [savedProfile, setProfile] = useState(loadProfile);
  const sandboxProfile = useMemo(() => (preferences.unlockAll ? completeProfile() : null), [preferences.unlockAll]);
  const [sandboxTable, setSandboxTable] = useState<string>();
  const profile = sandboxProfile ?? savedProfile;
  const activeTable = sandboxProfile ? sandboxTable : profile.table;
  const profileRef = useRef(profile);
  profileRef.current = profile;
  const regular = useRunSlot(false);
  const sandbox = useRunSlot(true);
  const { run, setRun, lastChoice, setLastChoice } = preferences.unlockAll ? sandbox : regular;
  const { sheet, setSheet, openSheet, openDeck, closeSheet, closeMenu, closeRunSheets, cancelPendingSheet } = useSheets(run);
  const mainRun = resumable(run);
  const [screen, setScreen] = useState<Screen>('title');
  /** Walking out to the title brings New Run's card with you, from the pause menu's pile or from choosing a deck. */
  const [walkedOut, setWalkedOut] = useState(false);

  // Choices that haven't changed the run yet.
  const [sortMode, setSortMode] = useState<'rank' | 'element'>('rank');
  const [customHandOrder, setCustomHandOrder] = useState(false);
  const [pickedIds, setSelectedIds] = useState<string[]>([]);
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
  const leavingGoRef = useRef<(() => void) | null>(null);
  /** The next act is being laid: first its cloth crosses, then its name goes to the corner. */
  const [turn, setTurn] = useState<{ act: number; back: string | undefined; crossing: boolean } | null>(null);
  const leavingCancelRef = useRef<(() => void) | null>(null);
  /** What the player keeps crosses from one screen to the next. This runs after the new screen's own effects. */
  const table = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    // A new act starts on a cleared table.
    if (leaving) { if (!turn) holdKept(table.current); }
    else {
      if (leavingRef.current === BUILDING) leavingRef.current = 0;
      releaseKept(table.current, speedScale);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leaving]);
  /** Latest committed run while an animation is still playing, so Save & Quit never rolls it back. */
  const pendingRunRef = useRef<RunState | null>(null);

  const cancelLeave = () => {
    if (leavingRef.current > 0) window.clearTimeout(leavingRef.current);
    leavingCancelRef.current?.();
    leavingCancelRef.current = null;
    leavingRef.current = 0;
    setTurn(null);
  };

  /** `onto` is the run being walked into. If that is the next act, its cloth is laid on the way. */
  const leave = (next: () => void, urls: Iterable<string | undefined | null> = [], onto?: RunState) => {
    if (leavingRef.current) return;
    cancelPendingSheet();
    if (prefersReducedMotion()) {
      let settledSync = false;
      const cancel = whenReady(urls, () => {
        settledSync = true;
        leavingCancelRef.current = null;
        leavingRef.current = 0;
        setLeaving(false);
        next();
      });
      if (!settledSync) {
        leavingCancelRef.current = cancel;
        leavingRef.current = -1;
        setLeaving(true);
      } else {
        cancel();
      }
      return;
    }
    const ready = ensureImages(urls);
    setLeaving(true);
    const act = onto?.encounters[onto.encounterIndex]?.act;
    const turns = onto !== undefined && act !== undefined && enemy && act > enemy.act;
    if (turns) {
      setTurn({ act, back: deckArtOf(onto.deck), crossing: true });
      sfx.actTurn(speedScale);
    }
    const go = () => {
      void ready.then(() => {
        if (!leavingRef.current) return;
        leavingRef.current = BUILDING;
        // A whole screen can take more than one frame to build, so the cloth keeps moving meanwhile.
        startTransition(() => {
          setLeaving(false);
          setTurn((now) => now && { ...now, crossing: false });
          next();
        });
      });
    };
    leavingGoRef.current = go;
    leavingRef.current = window.setTimeout(go, (turns ? ACT_TURN_MS : LEAVE_MS) * speedScale);
  };
  const hurryLeave = (ms: number) => {
    if (leavingRef.current <= 0 || !leavingGoRef.current) return;
    window.clearTimeout(leavingRef.current);
    leavingRef.current = window.setTimeout(leavingGoRef.current, ms);
  };
  useEffect(() => cancelLeave, []);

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
    if (events.some(event => event.type === 'run-started')) logRun(next, preferences.unlockAll);
    else if (before) logMove(before, move, preferences.unlockAll);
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
    const settled = unlocks.length ? { ...next, unlocks: [...next.unlocks, ...unlocks] } : next;
    pendingRunRef.current = settled;
    saveRun(settled, false);
    return settled;
  };

  const beginner = profile.stats.runs <= 1 || !profile.enemies?.length;
  const frozen = run?.ailing?.kind === 'frozen' ? run.ailing.ids : undefined;
  const arrange = useCallback(
    (cards: ArcanaCard[]) => {
      const row = customHandOrder ? cards : sortHand(cards, sortMode);
      // Ice holds its cards to the ends of the hand, however the rest is laid out. It takes a left one, then a right.
      if (!frozen) return row;
      const held = (side: number) => frozen.filter((_, i) => i % 2 === side).flatMap((id) => row.filter((c) => c.id === id));
      return [...held(0), ...row.filter((c) => !frozen.includes(c.id)), ...held(1).reverse()];
    },
    [sortMode, customHandOrder, frozen]
  );
  const baseHand = useMemo(() => (run ? arrange(run.hand) : []), [run, arrange]);

  /** The Cobra holds one card up, so it is part of every hand. A reagent can still pick any card. */
  const charmed = useMemo(() => (run?.phase === 'playing' && run.enemyHp > 0 && applying === null ? ailingIds(run, 'charmed') : []), [run, applying]);
  const selectedIds = useMemo(() => (charmed.length ? [...charmed, ...pickedIds.filter((id) => !charmed.includes(id))] : pickedIds), [charmed, pickedIds]);

  const combat = useCombatPresentation({
    run,
    baseHand,
    arrange,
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

  /** A hand that has just gained a level, while it is shown. */
  const [raised, setRaised] = useState<{ raise: HandRaise; origin: DOMRect | null } | null>(null);
  const {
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
  } = useBetweenFights({
    run,
    isBusy,
    leavingRef,
    profileRef,
    commit,
    showRun,
    leave,
    settleTable,
    onNextFightIntro: () => setIntroKey((k) => k + 1),
    onDealt: combat.openFight,
    onMovedCurio: () => updatePreferences({ movedCurio: true }),
    onRaised: (raise, origin) => setRaised({ raise, origin }),
  });

  const keepProfile = (next: Profile, replacing = false) => {
    if (preferences.unlockAll && !replacing) return;
    if (!preferences.unlockAll) profileRef.current = next;
    setProfile(next);
    saveProfile(next, replacing);
  };

  const takeNews = useEffectEvent(() => {
    const next = loadProfile();
    if (!preferences.unlockAll) profileRef.current = next;
    setProfile(next);
    for (const slot of [regular, sandbox]) slot.refresh(screen === 'run');
  });
  useEffect(() => onSavesChanged(() => takeNews()), []);

  const handleBegin = ({ deck, omen, seed, challenge }: Pick<RunState, 'deck' | 'omen' | 'seed' | 'challenge'>) => {
    if (leavingRef.current) return;
    if (!challenge) setLastChoice({ deck, omen });
    // A new player learns the hands before anything changes them.
    const dealt = commit(enterFight(startRun({ deck, omen, seed, challenge, opening: hasFinishedRun(profileRef.current) })));
    combat.clearTimers();
    closeRunSheets();
    leave(() => {
      settleTable();
      setBounty(null);
      clearBetweenFights();
      setIntroKey((k) => k + 1);
      setScreen('run');
      haptic.press();
      showRun(dealt);
      if (dealt.opening) return;
      sfx.cardDeal();
      combat.openFight(dealt);
    }, runAssets(dealt));
  };

  const handleKeepOpening = (ids: string[]) => {
    if (!run || leavingRef.current) return;
    const move = keepOpening(run, ids);
    if (move.run === run) return;
    const next = commit(move);
    leave(() => {
      settleTable();
      setIntroKey((k) => k + 1);
      sfx.cardDeal();
      showRun(next);
      combat.openFight(next);
    }, runAssets(next));
  };

  const handleReplaySeed = () => {
    if (!run) return;
    handleBegin(run);
  };

  const handleResetProfile = () => {
    cancelLeave();
    keepProfile(parseProfile(null), true);
    setSheet(null);
    settleTable();
    for (const unlockAll of [false, true]) clearRun(unlockAll);
    clearLog();
    regular.reset();
    sandbox.reset();
    pendingRunRef.current = null;
    updatePreferences({ movedCurio: false, movedCard: false, unlockAll: false });
    setBounty(null);
    clearBetweenFights();
    setNewShelf(null);
    setScreen('title');
  };

  /** The pause menu stays up until the title is laid, since its cards become the title's hand. */
  const handleSaveAndExit = () => {
    if (leavingRef.current) return;
    combat.clearTimers();
    const pending = pendingRunRef.current;
    const left = pending ?? run;
    pendingRunRef.current = null;
    leave(() => {
      settleTable();
      if (pending) setRun(pending.phase === 'defeat' ? null : pending);
      // The shop has already poured this bounty and introduced its shelf.
      setBounty(null);
      clearBetweenFights();
      setNewShelf(null);
      setWalkedOut(true);
      setScreen('title');
    }, titleAssets(resumable(left)));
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
    if (leavingRef.current) return;
    combat.clearTimers();
    closeRunSheets();
    pendingRunRef.current = null;
    leave(() => {
      settleTable();
      if (run) clearRun(preferences.unlockAll);
      setRun(null);
      setScreen('title');
    }, titleAssets(null));
  };

  /** Choose a deck and an Omen, or deal at once when there is nothing to choose yet. */
  const openNewRun = () => {
    if (hasRunChoices(profileRef.current)) leave(() => setScreen('setup'), setupAssets(lastChoice.deck, lastChoice.omen));
    else handleBegin({ deck: 'vellum', omen: 0 });
  };

  const startAfterEnd = () => {
    if (!hasRunChoices(profileRef.current)) return openNewRun();
    leave(() => {
      settleTable();
      if (run) clearRun(preferences.unlockAll);
      setRun(null);
      setScreen('setup');
    }, setupAssets(lastChoice.deck, lastChoice.omen));
  };

  const preview = useMemo(
    () => {
      if (screen !== 'run' || run?.phase !== 'playing') return null;
      const score = scoreCards(run, selectedCards);
      return score && SECRET_HAND_ORDER.includes(score.patternKey) && !run.runStats.hands?.[score.patternKey]
        ? { ...score, patternName: UNNAMED_HAND }
        : score;
    },
    [screen, run, selectedCards]
  );

  const turning = run?.phase === 'playing' && screen === 'run' ? nextResistance(run, scoringOf(run, selectedCards, preview)) : undefined;

  useEffect(() => {
    warmAudio();
    warmGameAssets(run);
    // Fetched before they are asked for. A newer build may take these files away while this page stays open.
    for (const load of [loadMenu, loadCollection]) load().catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!run) return;
    void ensureImages(runAssets(run)).then(() => {
      void ensureImages(runAheadAssets(run), 0);
    });
  }, [run, screen]);

  const opening = screen === 'run' ? run?.opening : undefined;
  const phase = screen === 'run' && run ? (opening ? 'opening' : run.phase) : 'menu';
  const enemy = run ? enemyOf(run) : null;
  const meeting = screen === 'run' && run?.phase === 'shop' ? run.event ?? met?.id : undefined;
  const spoils = !meeting && screen === 'run' && run?.phase === 'shop' ? won?.before.trophy ?? run.trophy : null;
  const rules = run ? rulesOf(run) : null;
  const fight = run ? fightRulesOf(run) : null;
  const inRun = screen === 'run' && (phase === 'playing' || phase === 'shop' || phase === 'opening');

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
  const mood = phase === 'shop' || phase === 'opening' ? 'shop' : phase === 'playing' && run?.turnsLeft === 1 ? 'last-play' : 'fight';
  const boss = music === 'boss' ? enemy?.id : undefined;
  useEffect(() => setMusicScene({ place: music, act, boss, mood }), [music, act, boss, mood]);

  const enemyHp = combat.shownHp ?? run?.enemyHp ?? 0;
  const standing = (relic: Relic) => (run ? curioStanding(run, relic) : null);

  // Hold its key (R) for 700ms during an active run to quick-restart the same setup/deck.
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
    let code = '';
    const cancel = () => {
      if (timer) {
        window.clearTimeout(timer);
        timer = 0;
      }
      setHoldingRestart(false);
    };
    const onDown = (event: KeyboardEvent) => {
      if (event.repeat || event.ctrlKey || event.altKey || event.metaKey || topDialog()) return;
      const target = event.target as HTMLElement | null;
      if (target && target.matches('input, textarea, select')) return;
      if (timer || !isKey(event, 'restart')) return;
      code = event.code;
      setHoldingRestart(true);
      timer = window.setTimeout(() => {
        timer = 0;
        setHoldingRestart(false);
        // Something may have been opened over the table meanwhile.
        if (!topDialog()) quickRestartRef.current();
      }, 700);
    };
    const onUp = (event: KeyboardEvent) => {
      if (event.code === code) cancel();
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

  // Global keyboard shortcuts for the guide, the deck and sound. Escape pauses in the shop.
  const onGlobalKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.defaultPrevented || event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
    const target = event.target as HTMLElement | null;
    if (target && target.matches('input, textarea, select')) return;

    if (isKey(event, 'mute')) {
      toggleMute();
      return;
    }
    if (topDialog()) return;

    if (isKey(event, 'guide')) {
      sfx.uiClick();
      openSheet({ kind: 'guide' });
      return;
    }
    if (inRun && isKey(event, 'deck')) {
      sfx.uiClick();
      openDeck();
      return;
    }
    if (event.key === 'Escape' && screen === 'run' && (phase === 'shop' || phase === 'opening')) {
      // ShopPanel handles Esc while its side place is in use. Otherwise it pauses.
      if (!document.querySelector('.shop-detail')) {
        event.preventDefault();
        sfx.uiClick();
        openSheet({ kind: 'pause' });
      }
    }
  });
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => onGlobalKeyDown(event);
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  /** The last selection cleared, which a second press puts back. */
  const clearedRef = useRef<string[]>([]);
  const handleClear = () => {
    if (!pickedIds.length) {
      const back = applying === null ? clearedRef.current.filter((id) => run?.hand.some((c) => c.id === id)) : [];
      clearedRef.current = [];
      if (!back.length) return;
      sfx.cardSelect(true);
      haptic.tap();
      setSelectedIds(back);
      return;
    }
    clearedRef.current = applying === null ? pickedIds : [];
    sfx.cardSelect(false);
    haptic.tap();
    setSelectedIds([]);
  };

  /** The blades the chosen cards would leave the Sentinel. */
  const bladesLeft = run?.blades && bladesAfter(run, scoringOf(run, selectedCards, preview));

  const nextSort = sortMode === 'rank' ? 'element' : 'rank';
  const handleSort = () => {
    sfx.sort();
    haptic.tap();
    setCustomHandOrder(false);
    setSortMode(nextSort);
  };

  const handleMoveCard = (id: string, to: number) => {
    if (!run || isBusy) return;
    // The place is one in the hand as it is laid out, which sorting and ice both arrange.
    const base = { ...run, hand };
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
    // A reagent can pick one card out of a web, but a hand can't.
    setSelectedIds((prev) => (run && canLeave(run, prev) ? prev : []));
  };

  const pickedIdsRef = useRef(pickedIds);
  pickedIdsRef.current = pickedIds;

  const handleToggleCard = (id: string) => {
    if (!run || isBusy) return;
    const satchelId = applying === null ? undefined : run.satchel[applying];
    if (charmed.includes(id)) return;
    const limit = satchelId ? REAGENTS[satchelId].targets : 5 - charmed.length;
    const prev = pickedIdsRef.current;
    const selected = prev.includes(id);
    // Choosing never uses a reagent, since it can undo what a card already had. One that takes a single card moves to the next.
    const moves = Boolean(satchelId) && limit === 1;
    if (!selected && !moves && prev.length >= limit) return;
    const next = selected ? prev.filter((x) => x !== id) : moves ? [id] : [...prev, id];
    pickedIdsRef.current = next;
    clearedRef.current = [];
    sfx.cardSelect(!selected, next.length);
    haptic.tap();
    setSelectedIds(next);
  };

  const handleOpenLock = (id: string) => {
    if (!run || isBusy) return false;
    const move = openLock(run, id);
    if (move.run === run) {
      sfx.refuse();
      haptic.refuse();
      return false;
    }
    sfx.coin();
    sfx.undone('lock');
    haptic.press();
    showRun(commit(move));
    return true;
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
    const usable = pickedIds.filter((id) =>
      selectedCards.some((c) => c.id === id && canApply(reagent, c, run.deck))
    );
    setSelectedIds(usable.slice(0, reagent.targets));
    setApplying(slot);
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
      : beginner && run.encounterIndex === 0 && !run.lastFightHand && run.discardsLeft === fight.discards && !selectedIds.length
        ? 'hand' as const
        : !preferences.movedCurio && orderMatters(run.relics)
          ? 'curios' as const
          : !preferences.movedCard && selectedIds.length > 1 &&
              (run.relics.some((r) => r.id === 'metronome' || r.id === 'resonant-tuning-fork') ||
                (hand.some((c) => c.treatment === 'runed') && hand.some((c) => c.treatment === 'crystal')))
            ? 'cards' as const
            : null;

  // The room stays as dark as the last play left it when a run is lost.
  const menace = run?.phase === 'defeat' ? 1 :
    run?.phase === 'playing' && fight && fight.plays > 1
      ? Math.min(1, Math.max(0, (fight.plays - run.turnsLeft) / (fight.plays - 1)))
      : 0;

  const actFights = useMemo(() => {
    if (!run || !enemy) return [];
    return run.encounters.map((enc, idx) => ({ enc, idx })).filter(({ enc }) => enc.act === enemy.act);
  }, [run, enemy]);

  // Before the first hand is on the table the deck is whole, so what is missing from it can't give the hand away.
  const wholeDeck = phase === 'shop' || phase === 'opening';
  const drawPile = wholeDeck || !run ? undefined : run.drawPile;
  const deckCount = (drawPile ?? run?.template)?.length ?? 0;
  const lodestoneElement = useMemo(() => {
    if (run?.deck !== 'lodestone') return undefined;
    if (run.seed) return seedAttunement(run.seed);
    // A run without a seed shows its most common element, which its deck was built around.
    const count = (el: ElementType) => run.template.filter((c) => c.element === el).length;
    return [...ELEMENT_LIST].sort((a, b) => count(b) - count(a))[0];
  }, [run?.deck, run?.seed, run?.template]);
  const deckSize = (wholeDeck ? run?.template.length : run?.deckSize) ?? 0;

  return (
    <div
      className="game-viewport"
      style={{ '--game-speed': speedScale * (combat.hurried ? HURRY : 1) } as React.CSSProperties}
    >
      <main ref={table} className={`felt-table is-proportional ${leaving ? 'is-leaving' : ''}`}
        data-wide-hand={(screen === 'run' && phase === 'playing' && run && fightRulesOf({ ...run, hushed: undefined }).handSize > 8) || undefined}
        onClickCapture={(event) => { if (pendingShopRef.current) event.stopPropagation(); }}>
        <FeltCloth
          surface={activeTable}
          act={turn ? turn.act + 1 : screen === 'run' && enemy ? enemy.act + 1 : 1}
          crossing={turn?.crossing}
          boss={screen === 'run' && (phase === 'playing' || phase === 'defeat') && enemy?.isBoss ? enemy : null}
          dread={screen === 'run' ? menace * menace : 0}
        />
        {/* Top-left Run Progress pill during an active run */}
        {inRun && run && enemy && (
          <Tooltip variant="compact" preferred="right" omitAriaDescription content="Run overview">
            <button
              type="button"
              className="run-progress-pill"
              data-linger="progress"
              onClick={() => openSheet({ kind: 'runInfo' }, true)}
              aria-label={`Run overview: ${actName(enemy.act)}, ${run.challenge ? CHALLENGE_BY_ID[run.challenge].name : DECK_BY_ID[run.deck].name}${run.omen > 0 ? `, Omen ${ROMAN[run.omen]}` : ''}, $${phase === 'shop' ? run.gold : purse}`}
            >
              <span className="run-progress-act">{actName(enemy.act)}</span>
              <span className="run-progress-pips" aria-hidden="true">
                {actFights.map(({ enc, idx }) => {
                  const isPast =
                    idx < run.encounterIndex || (idx === run.encounterIndex && phase === 'shop');
                  const isCurrent = idx === run.encounterIndex && !isPast;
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
              {(phase === 'playing' || phase === 'opening') && (
                <span ref={goldRef} className="run-progress-gold" aria-hidden="true">
                  ${purse}
                  {run.threat === 'steal' && !combat.casting && <Reach />}
                </span>
              )}
            </button>
          </Tooltip>
        )}

        {holdingRestart && (
          <div className="hold-restart-pill" role="status" aria-live="polite">
            <span className="hold-restart-bar" aria-hidden="true" />
            <span>Holding {keyName(preferences.keys.restart)} to restart</span>
          </div>
        )}
        {inRun && run && (
          <>
            <div className="table-utility-cluster" data-linger="tools" role="toolbar" aria-label="Table tools">
              {/* First, so the others hold still when there is no hand to sort. */}
              {phase === 'shop' && <span ref={setUndoSeat} className="table-undo-seat" />}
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
                  aria-label={wholeDeck ? `Deck, ${deckCount} cards` : `Deck, ${deckCount} of ${deckSize} cards left to draw`}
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
                    openSheet({ kind: 'guide' });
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
                    openSheet({ kind: 'pause' });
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
            lastChoice={lastChoice}
            from={walkedOut ? 'new' : undefined}
            pace={speedScale}
            silent={preferences.audio.muted}
            onResume={handleResume}
            onOpenNewRun={openNewRun}
            onOpenCollection={() => openSheet({ kind: 'collection' }, true)}
            onOpenHowToPlay={() => openSheet({ kind: 'guide' })}
            onOpenOptions={() => openSheet({ kind: 'options' })}
          />
        )}

        {screen === 'setup' && (
          <RunSetup
            profile={profile}
            initialDeck={lastChoice.deck}
            initialOmen={Math.min(lastChoice.omen, profile.omen)}
            replaces={mainRun}
            onBack={() => leave(() => { setWalkedOut(true); setScreen('title'); }, titleAssets(mainRun))}
            pace={speedScale}
            onBegin={(deck, omen, seed) => handleBegin({ deck, omen, seed })}
          />
        )}

        {opening && run && (
          <OpeningRoom offers={opening} keeps={openingPicks(run)} pace={speedScale} onKeep={handleKeepOpening} />
        )}

        {screen === 'run' && run?.phase === 'playing' && !opening && enemy && fight && (
          <PokerTable
            hand={hand}
            relics={run.relics}
            boundCurios={run.boundCurios ?? []}
            selectedIds={selectedIds}
            discardingIds={combat.discardingIds}
            // A play or a discard is spent the moment it is committed, not once its cards have cleared.
            turnsLeft={run.turnsLeft - (combat.casting ? 1 : 0)}
            discardsLeft={run.discardsLeft - (combat.discardingIds.length ? 1 : 0)}
            plays={fight.plays}
            discards={fight.discards}
            enemy={enemy}
            enemyBanner={
              <EnemyStage
                enemy={enemy}
                currentHp={enemyHp}
                casting={Boolean(combat.casting)}
                impactDamage={combat.impactDamage}
                impactRest={combat.impactRest}
                impactTag={combat.impactTag}
                impactElement={combat.impactElement}
                count={combat.casting && combat.animScore ? combat.animScore.power * combat.animScore.mult : 0}
                damageFlashKey={combat.damageFlashKey}
                screenShake={preferences.shake}
                lyrics={preferences.bossLyrics}
                speedScale={speedScale}
                hitScale={speedScale * (combat.hurried ? HURRY : 1)}
                vanquished={combat.vanquished}
                lastStand={Boolean(combat.casting) && run.turnsLeft === 1}
                introKey={introKey}
                menace={menace}
                answer={combat.answer}
                threat={run.threat}
                overdue={run.overdue}
                duel={run.threat === 'duel' ? run.duel : undefined}
                swallowed={run.swallowed}
                aboard={run.aboard}
                alight={run.alight}
                steps={run.steps}
                risen={run.risen}
                doused={run.doused}
                called={run.threat === 'call' ? run.called : undefined}
                heeded={heedsCall(run, preview?.patternKey)}
                accused={run.threat === 'accuse' ? run.accused : undefined}
                boxed={run.loan?.took}
                under={isUnder(run)}
                wanted={run.wanted}
                pleased={pleases(run, selectedCards)}
                fed={run.fed}
                blades={run.blades && { held: run.blades, after: bladesLeft ?? run.blades }}
                parried={Boolean(preview && beatsDuel(run, selectedCards, preview))}
                holding={combat.casting ? combat.stood : standsGround(run, selectedCards, preview)}
                hitCap={hasTrait(enemy, 'armored') ? (preview?.heated ? HEATED_CAP : armorCapOf(enemy)) : undefined}
                marked={targetsOf(run)}
                mending={combat.casting ? 0 : mendAhead(run, selectedIds)}
                omen={run.omen}
                onInspect={() => openSheet({ kind: 'enemyInspect' })}
              />
            }
            markedIds={pleases(run, selectedCards) ? [] : run.threat === 'blades' ? underBlades(hand.filter((c) => !selectedIds.includes(c.id)), bladesLeft) : aimedAt(run, selectedCards)}
            answerIds={answersTo(run)}
            discardWakes={nextDiscardWakes(run)}
            threat={run.threat ?? undefined}
            overdue={run.overdue}
            answered={Boolean(preview && wouldFoil(run, scoringOf(run, selectedCards, preview)))}
            rootedIds={run.rooted}
            ailing={run.ailing}
            hooked={run.hooked}
            lentId={run.loan?.lent}
            outOfReach={isUnder(run)}
            incoming={turningAhead(run, hand.filter((c) => !selectedIds.includes(c.id)))}
            padlocks={run.locked && { ids: run.locked, price: TOLL, onOpen: handleOpenLock }}
            landing={combat.landing}
            heatedId={run.threat === 'heat' ? run.marked : undefined}
            hushedId={run.hushed}
            hushTargetId={run.threat === 'hush' ? run.relics[0]?.id : undefined}
            relicFlare={combat.relicFlare}
            curioStanding={standing}
            scoreDisplay={scoreDisplay}
            preview={preview}
            casting={combat.casting}
            speedScale={speedScale}
            pace={speedScale * (combat.hurried ? HURRY : 1)}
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
            onOpenPause={() => openSheet({ kind: 'pause' })}
            onHurry={() => { if (combat.casting && !combat.hurried) keepingPlace(() => flushSync(combat.hurry)); }}
            nudge={nudge}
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
            bounty={bounty}
            pace={speedScale}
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
            bounty={bounty}
            pace={speedScale}
            onTake={handleTakeTrophy}
            onLeave={handleLeaveTrophy}
          />
        )}

        {screen === 'run' && run?.phase === 'shop' && rules && !meeting && !spoils && (
          <ShopPanel
            purseSeat={purseSeat}
            speedScale={speedScale}
            deck={run.deck}
            firstRun={!hasFinishedRun(profile)}
            newShelf={newShelf}
            gold={run.gold}
            relics={run.relics}
            shopRelics={run.shopRelics}
            shrineOffers={run.shrineOffers}
            apothecary={run.apothecary}
            specimen={run.specimen}
            crate={run.crate ?? null}
            boundCurios={run.boundCurios ?? []}
            shopBoundCurios={run.shopBoundCurios ?? []}
            shopSample={run.shopSample ?? []}
            satchel={run.satchel}
            restocked={run.restocked ?? 0}
            rerollCost={run.rerollCost}
            pokerLevels={run.pokerLevels}
            handsPlayed={run.runStats.hands ?? {}}
            multScale={rules.multScale}
            standing={standing}
            sellPrice={(r) => sellValue(r, run)}
            jarPrice={(slot) => reagentPrice(run, slot)}
            undoSeat={undoSeat}
            canUndo={Boolean(run.takeBacks?.length)}
            onUndo={() => shopMove(takeBack(run))}
            maxCurios={rules.maxCurios}
            maxSatchel={rules.satchelSize}
            boss={run.encounters[run.encounterIndex + 1]?.isBoss ? run.encounters[run.encounterIndex + 1]! : null}
            onInspectBoss={() => openSheet({ kind: 'runInfo' }, true)}
            bounty={bounty}
            onBuyRelic={(id) => shopMove(buyCurio(run, id))}
            onBuyShrine={(id, from) => shopMove(studyTome(run, id), undefined, true, from)}
            onBuyReagent={(id) => shopMove(buyReagent(run, id))}
            onOpenCrate={() => shopMove(openCrate(run, profileRef.current))}
            onLeaveCrate={() => shopMove(leaveCrate(run), sfx.cardDeal)}
            onUseReagent={(slot, uids, effect) => shopMove(applyShopReagent(run, slot, uids), () => sfx.reagentApply(effect))}
            onBuySpecimen={() => shopMove(buySpecimen(run))}
            onRerollShop={() => shopMove(rerollShop(run, profileRef.current), sfx.cardDeal)}
            onMoveCurio={handleMoveCurio}
            onSellCurio={(id) => shopMove(sellCurio(run, id))}
            onSellReagent={(slot) => shopMove(sellReagent(run, slot))}
            onNextEncounter={handleNextFight}
          />
        )}

        {screen === 'run' && run && enemy && (phase === 'victory' || phase === 'defeat') && (
          <EndScreen
            run={run}
            profile={profile}
            enemy={enemy}
            enemyHp={enemyHp}
            onMenu={handleAbandonRun}
            onNewRun={startAfterEnd}
            pace={speedScale}
            shake={preferences.shake}
          />
        )}

        {turn && <ActTurn name={actName(turn.act)} back={turn.back} crossing={turn.crossing} pace={speedScale} onHurry={hurryLeave} onDone={() => setTurn(null)} />}

        {raised && screen === 'run' && rules && (
          <HandLevel {...raised} multScale={rules.multScale} pace={speedScale} onDone={() => setRaised(null)} />
        )}
      </main>

      <Suspense fallback={null}>
        <MenuSheet
          open={menuPage(sheet) !== null}
          page={menuPage(sheet) ?? 'menu'}
          run={run}
          pace={speedScale}
          sessionOnly={isSessionOnly(preferences.unlockAll)}
          atTitle={screen === 'title' && !leaving}
          guide={inRun && run && rules ? {
            pokerLevels: run.pokerLevels,
            handsPlayed: run.runStats.hands,
            multScale: rules.multScale,
            deckId: run.deck,
            deckElement: lodestoneElement,
            bitterResistance: fight?.bitterResistance,
          } : {}}
          options={{
            atTitle: screen === 'title',
            preferences,
            onPreferencesChange: updatePreferences,
            onRestoreDefaults: restoreDefaults,
            profile: savedProfile,
            onImportProfile: (next) => keepProfile(next, true),
            onResetProfile: handleResetProfile,
          }}
          onClose={closeMenu}
          onRestart={handleReplaySeed}
          onMainMenu={handleSaveAndExit}
        />
      </Suspense>

      <DeckSheet
        open={sheet?.kind === 'deck'}
        onClose={() => closeSheet('deck')}
        deck={run?.template ?? []}
        drawPile={drawPile}
        size={deckSize}
        drawn={sheet?.kind === 'deck' && run ? [...run.hand, ...(run.discardPile ?? []), ...(run.swallowed ?? []), ...(run.aboard ?? [])] : undefined}
        deckId={run?.deck}
        effects={sheet?.kind === 'deck' && run ? treatmentEffects(run.relics, silenced(run)) : undefined}
      />

      {enemy && fight && (
        <EnemyInspectSheet
          open={sheet?.kind === 'enemyInspect'}
          onClose={() => closeSheet('enemyInspect')}
          enemy={enemy}
          currentHp={enemyHp}
          bitterResistance={fight.bitterResistance}
          omen={run?.omen}
          threat={run?.threat}
          overdue={run?.overdue}
          nextResistance={turning}
          holding={Boolean(run && standsGround(run))}
          marked={run ? targetsOf(run) : undefined}
        />
      )}

      <Suspense fallback={null}>
        <CollectionSheet
          activeTable={activeTable ?? 'felt'}
          onTable={(id) => sandboxProfile ? setSandboxTable(id) : keepProfile({ ...profile, table: id })}
          open={sheet?.kind === 'collection'}
          onClose={() => closeSheet('collection')}
          profile={profile}
          replaces={mainRun}
          onChallenge={(challenge) => handleBegin({ deck: CHALLENGE_BY_ID[challenge].deck, omen: 0, challenge })}
        />
      </Suspense>
    </div>
  );
}

export default App;
