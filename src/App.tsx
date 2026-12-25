import { startTransition, useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Menu, Skull } from 'lucide-react';
import { type AudioSettings, setAudioSettings, sfx, warmAudio } from './audio';
import { CabinetDialog } from './components/CabinetDialog';
import type { RelicFlare } from './components/CurioShelf';
import { DeckDialog } from './components/DeckDialog';
import { DeckPile } from './components/DeckPile';
import { EndScreen } from './components/EndScreen';
import { FeltCloth } from './components/FeltCloth';
import { EnemyInspectDialog } from './components/EnemyInspectDialog';
import { EnemyStage, STRIKE_FLIGHT_MS } from './components/EnemyStage';
import { GuideDialog, type GuideTab } from './components/GuideDialog';
import { MainMenu } from './components/MainMenu';
import { OptionsDialog } from './components/OptionsDialog';
import { PauseDialog } from './components/PauseDialog';
import { type CardFx, FX_MS } from './components/PlayingCard';
import { CardOriginRect, CastingState, LiveScoreDisplay, PokerTable } from './components/PokerTable';
import { RunInfoDialog } from './components/RunInfoDialog';
import { RunSetup } from './components/RunSetup';
import { ShopPanel } from './components/ShopPanel';
import { Tooltip } from './components/Tooltip';
import { whileOpen } from './components/whileOpen';
import { ELEMENT_LIST, ELEMENTS } from './game/data';
import { DECK_BY_ID } from './game/decks';
import { applyEvent, chosenGoal, hasFinishedRun, hasRunChoices, MECHANIC_CONDITIONS, parseProfile, type Profile, toggleGoal, type Unlock } from './game/progress';
import { canApply, REAGENTS } from './game/reagents';
import { actName, ROMAN } from './game/rules';
import {
  applyFromSatchel, type Bounty, buyCurio, buyReagent, buySpecimen, continueEndless, curioStanding, discardCards, enemyOf,
  fightRulesOf, type Move, moveCurio, openShop, orderMatters, playCards, rerollShop, rulesOf, type RunState,
  scoreCards, sellCurio, sellReagent, sortHand, startFight, startRun, studyTome,
} from './game/run';
import type { ArcanaCard, DeckId, ElementType, Relic, ScoreBreakdown } from './game/types';
import { swell } from './flight';
import { topDialog } from './dialogs';
import { haptic, setVibration } from './haptics';
import { prefersReducedMotion, setReducedMotionOverride } from './motion';
import { type AnimSpeed, DEFAULT_PREFERENCES, loadPreferences, savePreferences } from './preferences';
import { preloadImage, warmGameAssets } from './preload';
import { isRehearsing, rehearsalOver } from './rehearsal';
import { clearRun, loadProfile, loadRun, saveProfile, saveRun } from './storage';

const CabinetSheet = whileOpen(CabinetDialog);
const DeckSheet = whileOpen(DeckDialog);
const EnemyInspectSheet = whileOpen(EnemyInspectDialog);
const GuideSheet = whileOpen(GuideDialog);
const OptionsSheet = whileOpen(OptionsDialog);
const PauseSheet = whileOpen(PauseDialog);
const RunInfoSheet = whileOpen(RunInfoDialog);

type Screen = 'title' | 'setup' | 'run';

/** What a hurried scoring sequence keeps of the time it had left. */
const HURRY = 0.3;

/** How long a screen takes to clear, at normal speed. Matches `.is-leaving` in table.css. */
const LEAVE_MS = 170;

/** The longest the cleared table waits for its effects to be ready, on a first visit. */
const REHEARSAL_WAIT_MS = 12000;

/**
 * Presents a run. The rules live in game/run.ts: each move returns its settled result, which is
 * saved at once, and this component animates from the run on screen to that result.
 */
export function App() {
  const [preferences] = useState(loadPreferences);
  const [guideOpen, setGuideOpen] = useState(false);
  const [guideTab, setGuideTab] = useState<GuideTab>('hands');
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [pauseOpen, setPauseOpen] = useState(false);
  const [runInfoOpen, setRunInfoOpen] = useState(false);
  const [deckOpen, setDeckOpen] = useState(false);
  const [enemyInspectOpen, setEnemyInspectOpen] = useState(false);
  const [cabinetOpen, setCabinetOpen] = useState(false);
  /** A shelf the shop has just gained. It says what it sells, that once. */
  const [newShelf, setNewShelf] = useState<string | null>(null);
  const returnToPauseRef = useRef(false);

  const [animSpeed, setAnimSpeed] = useState<AnimSpeed>(preferences.speed);
  const [screenShake, setScreenShake] = useState(preferences.shake);
  const [vibrates, setVibrates] = useState(preferences.vibration);
  const [reducedMotion, setReducedMotion] = useState(preferences.reducedMotion);
  const [audio, setAudio] = useState<AudioSettings>(preferences.audio);
  const goldRef = useRef<HTMLSpanElement>(null);
  const [movedCurio, setMovedCurio] = useState(preferences.movedCurio);

  useEffect(() => {
    setAudioSettings(audio);
    setReducedMotionOverride(reducedMotion);
    setVibration(vibrates);
    savePreferences({ speed: animSpeed, shake: screenShake, vibration: vibrates, reducedMotion, audio, movedCurio });
  }, [animSpeed, screenShake, vibrates, reducedMotion, audio, movedCurio]);

  // Progress between runs, and the run on screen.
  const [profile, setProfile] = useState(loadProfile);
  const profileRef = useRef(profile);
  const [run, setRun] = useState<RunState | null>(() => loadRun());
  /** Dollars the cards on the table have just earned, before the run catches up. */
  const [earned, setEarned] = useState(0);
  const purse = (run?.gold ?? 0) + earned;
  useEffect(() => swell(goldRef.current, 1.2), [purse]);
  /** What has been unlocked since the cabinet was last looked through. A resumed run brings its own. */
  const [newUnlocks, setNewUnlocks] = useState<Unlock[]>(() => run?.unlocks ?? []);
  const [screen, setScreen] = useState<Screen>('title');
  /** The player's own last deck and Omen. A Daily Deal picks its own, so it leaves these alone. */
  const [lastChoice, setLastChoice] = useState<{ deck: DeckId; omen: number }>(() =>
    run && !run.dailyDate ? { deck: run.deck, omen: run.omen } : { deck: 'vellum', omen: 0 });

  // Choices that haven't changed the run yet.
  const [sortMode, setSortMode] = useState<'rank' | 'element'>('rank');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [applying, setApplying] = useState<number | null>(null);

  // What the table is in the middle of showing.
  const [casting, setCasting] = useState<CastingState | null>(null);
  const [animScore, setAnimScore] = useState<LiveScoreDisplay | null>(null);
  const [relicFlare, setRelicFlare] = useState<RelicFlare | null>(null);
  const [discardingIds, setDiscardingIds] = useState<string[]>([]);
  /** Cards a reagent is acting on, and the hand as it lies until that finishes. */
  const [reagentAct, setReagentAct] = useState<{ hand: ArcanaCard[]; fx: Record<string, CardFx> } | null>(null);
  /** Enemy health while a hit lands, before the run catches up. */
  const [shownHp, setShownHp] = useState<number | null>(null);
  const [impactDamage, setImpactDamage] = useState<number | null>(null);
  const [impactArmored, setImpactArmored] = useState(false);
  const [damageFlashKey, setDamageFlashKey] = useState(0);
  const [vanquished, setVanquished] = useState(false);
  const [heal, setHeal] = useState<{ amount: number; key: number } | null>(null);
  const [introKey, setIntroKey] = useState(0);
  const [bounty, setBounty] = useState<Bounty | null>(null);

  const speedScale = animSpeed === 'fastest' ? 0.33 : animSpeed === 'fast' ? 0.5 : 1.0;
  const timersRef = useRef<{ id: number; due: number; act: () => void }[]>([]);
  const [hurried, setHurried] = useState(false);
  const schedule = (delay: number, act: () => void) => {
    const timer = { id: 0, due: performance.now() + delay, act };
    timer.id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((t) => t !== timer);
      act();
    }, delay);
    timersRef.current.push(timer);
  };
  /** Runs after `ms` at normal speed, unless the table is cleared first. */
  const after = (ms: number, act: () => void) => schedule(Math.round(ms * speedScale), act);
  const clearTimers = () => {
    timersRef.current.forEach((t) => window.clearTimeout(t.id));
    timersRef.current = [];
  };
  /** Plays out the rest of a scoring sequence quickly. Nothing is skipped, so the result still reads. */
  const hurry = () => {
    if (hurried || !casting) return;
    setHurried(true);
    const now = performance.now();
    const waiting = timersRef.current;
    clearTimers();
    waiting.forEach((t) => schedule(Math.max(0, t.due - now) * HURRY, t.act));
  };
  useEffect(() => clearTimers, []);

  // One screen clears before the next is laid. Nothing else can be pressed on the way.
  const [leaving, setLeaving] = useState(false);
  const [settingTable, setSettingTable] = useState(false);
  const leavingRef = useRef(0);
  /** Latest committed run while an animation is still playing, so Save & Quit never rolls it back. */
  const pendingRunRef = useRef<RunState | null>(null);
  /** `toTable` when a run is next, which needs its effects ready. */
  const leave = (next: () => void, toTable = false) => {
    if (leavingRef.current) return;
    const hold = toTable && isRehearsing();
    if (prefersReducedMotion() && !hold) return next();
    setLeaving(true);
    leavingRef.current = window.setTimeout(() => {
      const enter = () => {
        leavingRef.current = 0;
        setLeaving(false);
        setSettingTable(false);
        next();
      };
      if (!hold) return enter();
      setSettingTable(true);
      void rehearsalOver(REHEARSAL_WAIT_MS).then(enter);
    }, LEAVE_MS * speedScale);
  };
  useEffect(() => () => {
    window.clearTimeout(leavingRef.current);
    leavingRef.current = 0;
  }, []);

  // A whole deck of cards takes more than one frame to build, so the table keeps moving meanwhile.
  const openDeck = () => startTransition(() => setDeckOpen(true));

  const closeRunModals = () => {
    returnToPauseRef.current = false;
    setPauseOpen(false);
    setDeckOpen(false);
    setEnemyInspectOpen(false);
    setRunInfoOpen(false);
  };

  const settleTable = () => {
    clearTimers();
    setLeaving(false);
    setHurried(false);
    setSelectedIds([]);
    setApplying(null);
    setCasting(null);
    setAnimScore(null);
    setRelicFlare(null);
    setDiscardingIds([]);
    setReagentAct(null);
    setShownHp(null);
    setImpactDamage(null);
    setImpactArmored(false);
    setVanquished(false);
    setHeal(null);
    setEarned(0);
  };

  const isBusy = Boolean(leaving || casting || reagentAct || discardingIds.length);

  /** Records a move's progress and saves the run it led to. Refreshing can't take it back. */
  const commit = ({ run: next, events }: Move): RunState => {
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
    saveRun(settled);
    return settled;
  };

  // A save from before plays settled in one step can stop between the win and its shop.
  useEffect(() => {
    if (run?.phase === 'playing' && run.enemyHp <= 0) {
      if (!run.endless && run.encounterIndex >= run.encounters.length - 1) {
        const won = { ...run, phase: 'victory' as const };
        saveRun(won);
        setRun(won);
      } else {
        const shop = openShop(run, profileRef.current);
        setBounty(shop.bounty);
        setRun(commit(shop));
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** A replay passes the `traits` its run was dealt with, since unlocking them since would change the deal. */
  const handleBegin = (deck: DeckId, omen: number, seed?: string, dailyDate?: string, traits?: boolean) => {
    if (leavingRef.current) return;
    const { stats, curios, mechanics } = profileRef.current;
    profileRef.current = { ...profileRef.current, stats: { ...stats, runs: stats.runs + 1 } };
    setProfile(profileRef.current);
    saveProfile(profileRef.current);
    if (!dailyDate) setLastChoice({ deck, omen });
    const dealt = commit({
      run: startRun({
        deck,
        omen,
        seed,
        dailyDate,
        curios,
        traits: dailyDate ? true : traits ?? mechanics.includes('traits'),
      }),
      events: [],
    });
    clearTimers();
    closeRunModals();
    leave(() => {
      settleTable();
      setBounty(null);
      setIntroKey((k) => k + 1);
      setScreen('run');
      sfx.cardDeal();
      haptic.press();
      pendingRunRef.current = null;
      setRun(dealt);
    }, true);
  };

  const handleReplaySeed = () => {
    if (!run) return;
    handleBegin(run.deck, run.omen, run.seed, run.dailyDate, run.traits);
  };

  const handleImportProfile = (next: Profile) => {
    profileRef.current = next;
    setProfile(next);
    saveProfile(next);
  };

  const handleToggleGoal = (id: string) => handleImportProfile(toggleGoal(profileRef.current, id));

  const handleResetProfile = () => {
    const fresh = parseProfile(null);
    profileRef.current = fresh;
    setProfile(fresh);
    saveProfile(fresh);
    closeRunModals();
    settleTable();
    clearRun();
    pendingRunRef.current = null;
    setRun(null);
    setNewUnlocks([]);
    setMovedCurio(false);
    setLastChoice({ deck: 'vellum', omen: 0 });
    setBounty(null);
    setNewShelf(null);
    setScreen('title');
  };

  const handleRestoreDefaults = () => {
    setAnimSpeed(DEFAULT_PREFERENCES.speed);
    setScreenShake(DEFAULT_PREFERENCES.shake);
    setVibrates(DEFAULT_PREFERENCES.vibration);
    setReducedMotion(DEFAULT_PREFERENCES.reducedMotion);
    setAudio(DEFAULT_PREFERENCES.audio);
  };

  const handleToggleMute = () => {
    const nextMuted = !audio.muted;
    setAudio((prev) => ({ ...prev, muted: nextMuted }));
    if (!nextMuted) window.setTimeout(() => sfx.uiClick(), 20);
  };

  const handleContinueEndless = () => {
    if (!run || run.phase !== 'victory' || leavingRef.current) return;
    const next = continueEndless(run, profileRef.current);
    if (!next) return;
    const opened = commit(next);
    clearTimers();
    closeRunModals();
    leave(() => {
      settleTable();
      setBounty(next.bounty);
      pendingRunRef.current = null;
      setRun(opened);
    });
  };

  const handleSaveAndExit = () => {
    clearTimers();
    closeRunModals();
    const pending = pendingRunRef.current;
    pendingRunRef.current = null;
    leave(() => {
      settleTable();
      if (pending) setRun(pending.phase === 'defeat' ? null : pending);
      // The shop has already poured this bounty and introduced its shelf.
      setBounty(null);
      setNewShelf(null);
      setScreen('title');
    });
  };

  const handleAbandonRun = () => {
    clearTimers();
    closeRunModals();
    pendingRunRef.current = null;
    leave(() => {
      settleTable();
      clearRun();
      setRun(null);
      setScreen('title');
    });
  };

  /** Choose a deck and an Omen, or deal at once when there is nothing to choose yet. */
  const openNewRun = () => {
    if (hasRunChoices(profileRef.current)) leave(() => setScreen('setup'));
    else handleBegin('vellum', 0);
  };

  const startAfterEnd = () => {
    if (!hasRunChoices(profileRef.current)) return openNewRun();
    leave(() => {
      settleTable();
      clearRun();
      setRun(null);
      setScreen('setup');
    });
  };

  const hand = useMemo(
    () => reagentAct?.hand ?? (run ? sortHand(run.hand, sortMode) : []),
    [reagentAct, run, sortMode]
  );
  const selectedCards = useMemo(() => hand.filter((c) => selectedIds.includes(c.id)), [hand, selectedIds]);
  const preview = useMemo(
    () => (screen === 'run' && run?.phase === 'playing' ? scoreCards(run, selectedCards) : null),
    [screen, run, selectedCards]
  );

  useEffect(() => {
    warmAudio();
    warmGameAssets();
  }, []);

  useEffect(() => {
    const next = run?.phase === 'shop' && run.encounters[run.encounterIndex + 1];
    if (next) preloadImage(next.art);
  }, [run]);

  const phase = screen === 'run' && run ? run.phase : 'menu';
  const enemy = run ? enemyOf(run) : null;
  const rules = run ? rulesOf(run) : null;
  const fight = run ? fightRulesOf(run) : null;
  const inRun = screen === 'run' && (phase === 'playing' || phase === 'shop');
  const affinitiesOf = (score: ScoreBreakdown): ElementType[] => enemy
    ? [...(score.hitWeakness ? [enemy.weakness] : []), ...(score.hitResistance ? [enemy.resistance] : [])]
    : [];
  const enemyHp = shownHp ?? run?.enemyHp ?? 0;
  const standing = (relic: Relic) => (run ? curioStanding(run, relic) : null);

  // Global keyboard shortcuts (H = Hands, V = Deck, M = Mute, Esc = Pause in Shop).
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
      const target = event.target as HTMLElement | null;
      if (target && target.matches('input, textarea, select')) return;

      if (event.key === 'm' || event.key === 'M') {
        handleToggleMute();
        return;
      }
      if (topDialog()) return;

      if (event.key === 'h' || event.key === 'H') {
        sfx.uiClick();
        setGuideTab('hands');
        setGuideOpen(true);
        return;
      }
      if ((event.key === 'v' || event.key === 'V') && inRun) {
        sfx.uiClick();
        openDeck();
        return;
      }
      if (event.key === 'Escape' && screen === 'run' && phase === 'shop') {
        // ShopPanel handles Esc to dismiss an inspected offer; if none is active, open Pause.
        if (!document.querySelector('.shop-detail')) {
          event.preventDefault();
          sfx.uiClick();
          setPauseOpen(true);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [inRun, screen, phase, audio.muted]);

  const handleClear = () => {
    if (!selectedIds.length) return;
    sfx.cardSelect(false);
    haptic.tap();
    setSelectedIds([]);
  };

  const handleSort = (mode: 'rank' | 'element') => {
    if (mode === sortMode) return;
    sfx.sort();
    haptic.tap();
    setSortMode(mode);
  };

  const putReagentBack = () => {
    sfx.jar(false);
    haptic.tap();
    setApplying(null);
  };

  const handleToggleCard = (id: string) => {
    if (!run || isBusy) return;
    const limit = applying === null ? 5 : REAGENTS[run.satchel[applying]].targets;
    setSelectedIds((prev) => {
      if (prev.includes(id)) {
        sfx.cardSelect(false);
        haptic.tap();
        return prev.filter((x) => x !== id);
      }
      if (prev.length >= limit) return prev;
      sfx.cardSelect(true);
      haptic.tap();
      return [...prev, id];
    });
  };

  const handlePlayHand = (origins: Record<string, CardOriginRect>) => {
    if (!run || isBusy || applying !== null) return;
    const play = playCards({ ...run, hand }, selectedIds);
    if (!play) return;
    clearTimers();
    setRelicFlare(null);
    setImpactDamage(null);
    setImpactArmored(false);
    setHeal(null);
    const { cards, score, dealt, healed, isLethal } = play;
    let settled = commit(play);
    let payout: Bounty | null = null;
    if (isLethal && settled.phase === 'playing') {
      const shop = openShop(settled, profileRef.current);
      payout = shop.bounty;
      settled = commit(shop);
    }

    setSelectedIds([]);
    haptic.press();
    sfx.cardBookendFold(Math.max(0, hand.length - cards.length), speedScale);
    setCasting({
      playedCards: cards, origins, scoringIds: score.scoringIds,
      held: hand.filter((c) => score.heldSteps.some((s) => s.id === c.id)),
      active: null, broken: {}, phase: 'enter', burstDamage: null,
    });

    let power = score.basePower;
    let mult = score.baseMult;
    let pulseKey = 0;
    const showScore = (shown: { power: number; mult: number }, totalDamage: number | null = null) =>
      setAnimScore({
        handName: score.patternName,
        handLevel: score.patternLevel,
        ...shown,
        elementalMult: score.elementalMult,
        affinities: affinitiesOf(score),
        named: beginner,
        totalDamage,
        isAnimating: true,
        pulseKey: ++pulseKey,
      });
    const changeCasting = (change: (prev: CastingState) => Partial<CastingState>) =>
      setCasting((prev) => (prev ? { ...prev, ...change(prev) } : null));
    showScore({ power, mult });
    // A new player's first two hands linger on the count: once as it opens, and once before it lands.
    const linger = beginner && run.encounterIndex === 0 && run.turnsLeft > fightRulesOf(run).plays - 2 ? 650 : 0;
    let delay = 380 + (cards.length - 1) * 45 + linger;

    let previous: string | null = null;
    let stepIndex = 0;
    const cardById = new Map([...cards, ...hand].map((c) => [c.id, c]));
    for (const step of [...score.cardSteps, ...score.heldSteps]) {
      if (step.id === previous) {
        after(delay, () => changeCasting(() => ({ active: null })));
        delay += 110;
      }
      previous = step.id;
      power += step.power;
      mult = Math.round((mult + step.addMult) * step.xMult * 100) / 100;
      const shown = { power, mult };
      const idx = stepIndex++;
      const card = cardById.get(step.id);
      after(delay, () => {
        sfx.cardScore(idx, {
          crystal: step.crystal,
          gilded: step.gold > 0,
          fossil: card?.treatment === 'fossil',
          etched: card?.treatment === 'etched',
          runed: card?.treatment === 'runed',
          chimera: card?.treatment === 'chimera',
          talisman: step.held,
          muted: !step.held && step.power === 0 && step.addMult === 0 && step.xMult === 1,
          brass: card?.pin === 'brass',
        });
        changeCasting((prev) => ({
          phase: 'scoring',
          active: step,
          broken: step.crystal ? { ...prev.broken, [step.id]: step.crystal } : prev.broken,
        }));
        showScore(shown);
        if (step.gold) setEarned((sum) => sum + step.gold);
      });
      delay += 310;
    }

    let flareIndex = 0;
    for (const trigger of score.relicTriggers) {
      power += trigger.addPower ?? 0;
      mult = Math.round((mult + (trigger.addMult ?? 0)) * (trigger.xMult ?? 1) * 100) / 100;
      const relic = run.relics.find((r) => r.id === trigger.relicId);
      if (!relic) continue;
      const shown = { power, mult };
      const idx = flareIndex++;
      after(delay, () => {
        sfx.curioFlare(idx);
        changeCasting(() => ({ active: null }));
        setRelicFlare({ relicId: relic.id, badge: trigger.badge, kind: trigger.kind, key: pulseKey });
        showScore(shown);
      });
      // A multiplier is the leap in the count, so it gets longer to read.
      delay += trigger.xMult ? 540 : 370;
    }

    if (score.elementalMult !== 1) {
      after(delay, () => {
        setRelicFlare(null);
        changeCasting(() => ({ phase: 'elemental', active: null }));
      });
      delay += 460;
    }

    delay += linger;
    // The total leaves the felt and lands on the opponent, and everything it does happens as it lands.
    after(delay, () => {
      setRelicFlare(null);
      changeCasting(() => ({ phase: 'strike', active: null, burstDamage: score.finalDamage }));
      showScore({ power: score.totalPower, mult: score.totalMult }, score.finalDamage);
      setImpactDamage(dealt);
      setImpactArmored(dealt < score.finalDamage);
    });
    delay += STRIKE_FLIGHT_MS;
    after(delay, () => {
      haptic.hit(dealt / enemyOf(run).maxHp, isLethal);
      sfx.enemyHit({
        weight: dealt / enemyOf(run).maxHp,
        lethal: isLethal,
        armored: dealt < score.finalDamage,
        weakness: score.elementalMult > 1,
        resisted: score.elementalMult < 1,
      });
      setShownHp(Math.max(0, run.enemyHp - dealt));
      setDamageFlashKey((k) => k + 1);
      setVanquished(isLethal);
    });
    // The fall ends just before the table clears. It matches enemyVanquish in responsive.css.
    if (isLethal && !prefersReducedMotion()) {
      const { isBoss } = enemyOf(run);
      after(delay + (isBoss ? 520 + 1050 * 0.8 : 360 + 520 * 0.8), () => sfx.topple(isBoss));
    }
    const healing = healed > 0 ? { amount: healed, key: run.turnsLeft } : null;
    // A beaten boss closes an act, so the table holds on it before the shop opens.
    const hold = isLethal && enemyOf(run).isBoss ? 700 : 0;
    after(delay + 480 + hold, () => {
      changeCasting(() => ({ phase: 'sweep' }));
      if (healing) {
        sfx.enemyHeal();
        setShownHp(run.enemyHp - dealt + healed);
        setHeal(healing);
      }
    });
    // Once the opponent has fallen, or the last play has failed, the table clears for what comes next.
    const settleAt = delay + (isLethal ? 1150 : 860) + hold;
    if (settled.phase !== 'playing') after(settleAt - LEAVE_MS, () => setLeaving(true));
    after(settleAt, () => {
      const impactLeft = isLethal ? null : dealt;
      const armoredLeft = !isLethal && dealt < score.finalDamage;
      settleTable();
      if (settled.phase !== 'playing') closeRunModals();
      if (settled.phase === 'victory' || settled.phase === 'defeat') haptic.ending(settled.phase === 'victory');
      if (settled.phase === 'victory') sfx.victory();
      else if (settled.phase === 'defeat') sfx.defeat();
      else if (!isLethal) sfx.cardBookendUnfold(speedScale);
      pendingRunRef.current = null;
      setRun(settled);
      setBounty(payout);
      const opened = settled.unlocks.slice(run.unlocks.length)
        .find((u) => u.kind === 'mechanic' && (u.id === 'apothecary' || u.id === 'tomes'));
      setNewShelf(MECHANIC_CONDITIONS.find((c) => c.id === opened?.id)?.about ?? null);
      setImpactDamage(impactLeft);
      setImpactArmored(armoredLeft);
      setHeal(healing);
      after(40, () => {
        setImpactDamage(null);
        setImpactArmored(false);
      });
      after(520, () => setHeal(null));
    });
  };

  const handleDiscard = () => {
    if (!run || isBusy || applying !== null) return;
    const move = discardCards(run, selectedIds);
    if (move.run === run) return;
    clearTimers();
    setRelicFlare(null);
    setImpactDamage(null);
    setImpactArmored(false);
    setHeal(null);
    const settled = commit(move);
    sfx.cardDeal();
    haptic.press();
    if (settled.gold > run.gold) sfx.coin();
    // The Censer shows which element it caught, since it says nothing more until a card of it is chosen.
    if (settled.lingering && run.relics.some((r) => r.id === 'lingering-censer')) {
      const caught = { relicId: 'lingering-censer', badge: ELEMENTS[settled.lingering].name, kind: 'mult' as const, key: performance.now() };
      sfx.curioFlare(0);
      setRelicFlare(caught);
      after(900, () => setRelicFlare((now) => (now === caught ? null : now)));
    }
    setEarned(settled.gold - run.gold);
    setDiscardingIds(selectedIds);
    setSelectedIds([]);
    after(370, () => {
      setDiscardingIds([]);
      setEarned(0);
      pendingRunRef.current = null;
      setRun(settled);
    });
  };

  const handlePickReagent = (slot: number) => {
    if (!run || isBusy) return;
    if (applying === slot) return putReagentBack();
    sfx.jar(true);
    haptic.tap();
    const reagent = REAGENTS[run.satchel[slot]];
    // Kept in the order they were chosen, since an Alembic overwrites the first.
    const usable = selectedIds.filter((id) => selectedCards.some((c) => c.id === id && canApply(reagent, c, run.deck)));
    setSelectedIds(usable.length <= reagent.targets ? usable : []);
    setApplying(slot);
  };

  const handleApplyReagent = () => {
    if (!run || applying === null || isBusy) return;
    const { kind } = REAGENTS[run.satchel[applying]].effect;
    const move = applyFromSatchel(run, applying, selectedIds);
    if (move.run === run) return;
    const settled = commit(move);
    sfx.reagentApply(kind);
    haptic.press();
    const changed = new Map(settled.hand.map((c) => [c.id, c]));
    const affected = kind === 'burn' ? selectedCards.filter((c) => !changed.has(c.id)) : selectedCards;
    setReagentAct({
      hand: hand.map((c) => changed.get(c.id) ?? c),
      fx: Object.fromEntries(affected.map((c) => [
        c.id, { kind: kind === 'distil' && c.id !== selectedIds[0] ? 'source' : kind, before: c },
      ])),
    });
    setApplying(null);
    setSelectedIds([]);
    after(FX_MS, () => {
      setReagentAct(null);
      pendingRunRef.current = null;
      setRun(settled);
    });
  };

  const handleMoveCurio = (id: string, to: number) => {
    if (!run || isBusy) return;
    const move = moveCurio(run, id, to);
    if (move.run === run) return;
    setMovedCurio(true);
    setRun(commit(move));
  };

  const handleNextFight = () => {
    if (!run || leavingRef.current) return;
    const next = commit({ run: startFight(run), events: [] });
    leave(() => {
      settleTable();
      setIntroKey((k) => k + 1);
      sfx.cardDeal();
      haptic.press();
      pendingRunRef.current = null;
      setRun(next);
    });
  };

  const shopMove = (move: Move, soundEffect?: 'pay' | 'sold' | 'page' | 'deal') => {
    if (move.run === run || leavingRef.current) return;
    haptic.press();
    if (soundEffect === 'pay') sfx.pay();
    else if (soundEffect === 'sold') sfx.sold();
    else if (soundEffect === 'page') sfx.pageTurn();
    else if (soundEffect === 'deal') sfx.cardDeal();
    const next = commit(move);
    pendingRunRef.current = null;
    setRun(next);
  };

  const scoreDisplay: LiveScoreDisplay | null =
    animScore ??
    (preview
      ? {
          handName: preview.patternName,
          handLevel: preview.patternLevel,
          power: preview.basePower,
          mult: preview.baseMult,
          elementalMult: preview.elementalMult,
          affinities: affinitiesOf(preview),
          totalDamage: null,
          isAnimating: false,
          pulseKey: 0,
        }
      : null);

  // On a first run, and until a player has won a fight, a line says the three things the table can't: how to
  // begin, what a discard is for, and that a run ends when its plays do. The first two leave once done.
  // The order Curios lie in can triple a hand, so the table says so once it matters, until they move one.
  const beginner = profile.stats.runs <= 1 || !profile.enemies?.length;
  const firstRunHint = !run || !fight || !beginner ? null
    : run.turnsLeft === 1 ? 'Your last play must win the fight'
    : run.encounterIndex > 0 ? null
    : run.turnsLeft === fight.plays && run.discardsLeft === fight.discards ? 'Choose up to five cards'
    : run.discardsLeft === fight.discards ? 'Discard to trade cards for new ones'
    : null;
  const hint = firstRunHint
    ?? (run && !movedCurio && orderMatters(run.relics) ? 'Curios act in order. Drag one to move it.' : null);

  const menace = run?.phase === 'playing' && fight && fight.plays > 1
    ? Math.min(1, Math.max(0, (fight.plays - run.turnsLeft) / (fight.plays - 1)))
    : 0;

  const actFights = useMemo(() => {
    if (!run || !enemy) return [];
    return run.encounters
      .map((enc, idx) => ({ enc, idx }))
      .filter(({ enc }) => enc.act === enemy.act);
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
      style={{ '--game-speed': speedScale * (hurried ? HURRY : 1) } as React.CSSProperties}
    >
      <main className={`felt-table is-proportional ${leaving ? 'is-leaving' : ''}`}>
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
              onClick={() => setRunInfoOpen(true)}
              aria-label={`Run overview: ${actName(enemy.act)}, ${DECK_BY_ID[run.deck].name}${run.omen > 0 ? `, Omen ${ROMAN[run.omen]}` : ''}`}
            >
              <span className="run-progress-act">{actName(enemy.act)}</span>
              <span className="run-progress-pips" aria-hidden="true">
                {actFights.map(({ enc, idx }) => {
                  const isPast =
                    idx < run.encounterIndex ||
                    (idx === run.encounterIndex && phase === 'shop');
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
              {phase === 'playing' && (
                <span ref={goldRef} className="run-progress-gold" aria-label={`Gold: $${purse}`}>
                  ${purse}
                </span>
              )}
            </button>
          </Tooltip>
        )}

        {inRun && run && (
          <>
            <div className="table-utility-cluster" role="toolbar" aria-label="Table tools">
              <Tooltip variant="compact" preferred="bottom" omitAriaDescription content="Poker hands (H)">
                <button
                  type="button"
                  className="table-util-btn"
                  onClick={() => {
                    sfx.uiClick();
                    setGuideTab('hands');
                    setGuideOpen(true);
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
                    setPauseOpen(true);
                  }}
                  aria-label="Pause"
                >
                  <Menu size={24} />
                </button>
              </Tooltip>
            </div>
            <DeckPile
              deckId={run.deck}
              element={lodestoneElement}
              count={deckCount}
              of={phase === 'shop' ? null : deckSize}
              onOpen={() => {
                sfx.uiClick();
                openDeck();
              }}
            />
          </>
        )}

        {settingTable && <p className="table-wait" role="status">Setting the table</p>}

        {screen === 'title' && (
          <MainMenu
            profile={profile}
            activeRun={run}
            hasNewUnlocks={newUnlocks.length > 0}
            onContinueRun={() => leave(() => setScreen('run'), true)}
            onOpenNewRun={openNewRun}
            onStartDaily={handleBegin}
            onOpenCabinet={() => startTransition(() => setCabinetOpen(true))}
            onOpenHowToPlay={() => {
              setGuideTab('rules');
              setGuideOpen(true);
            }}
            onOpenOptions={() => setOptionsOpen(true)}
          />
        )}

        {screen === 'setup' && (
          <RunSetup
            profile={profile}
            fresh={newUnlocks}
            initialDeck={lastChoice.deck}
            initialOmen={Math.min(lastChoice.omen, profile.omen)}
            hasActiveRun={Boolean(run && run.phase !== 'defeat')}
            onBack={() => leave(() => setScreen('title'))}
            onBegin={(...choice) => {
              // The rack has shown its new decks.
              setNewUnlocks((earlier) => earlier.filter((u) => u.kind !== 'deck'));
              handleBegin(...choice);
            }}
          />
        )}

        {screen === 'run' && run?.phase === 'playing' && enemy && fight && (
          <PokerTable
            hand={hand}
            relics={run.relics}
            selectedIds={selectedIds}
            discardingIds={discardingIds}
            // A play or a discard is spent the moment it is committed, not once its cards have cleared.
            turnsLeft={run.turnsLeft - (casting ? 1 : 0)}
            discardsLeft={run.discardsLeft - (discardingIds.length ? 1 : 0)}
            enemy={enemy}
            enemyBanner={
              <EnemyStage
                enemy={enemy}
                currentHp={enemyHp}
                casting={Boolean(casting)}
                impactDamage={impactDamage}
                impactArmored={impactArmored}
                damageFlashKey={damageFlashKey}
                screenShake={screenShake}
                speedScale={speedScale}
                hitScale={speedScale * (hurried ? HURRY : 1)}
                vanquished={vanquished}
                introKey={introKey}
                menace={menace}
                heal={heal}
                bitterResistance={fight?.bitterResistance ?? false}
                meets={preview ? { weakness: preview.hitWeakness, resistance: preview.hitResistance } : undefined}
                onInspect={() => setEnemyInspectOpen(true)}
              />
            }
            relicFlare={relicFlare}
            curioStanding={standing}
            scoreDisplay={scoreDisplay}
            preview={preview}
            casting={casting}
            sortMode={sortMode}
            speedScale={speedScale}
            onClear={handleClear}
            onToggleCard={handleToggleCard}
            onMoveCurio={handleMoveCurio}
            onPlayHand={handlePlayHand}
            onDiscard={handleDiscard}
            onSetSortMode={handleSort}
            deckId={run.deck}
            satchel={run.satchel}
            applying={applying}
            cardFx={reagentAct?.fx ?? null}
            onPickReagent={handlePickReagent}
            onCancelReagent={putReagentBack}
            onApplyReagent={handleApplyReagent}
            onOpenPause={() => setPauseOpen(true)}
            onHurry={hurry}
            hint={hint}
          />
        )}

        {screen === 'run' && run?.phase === 'shop' && rules && (
          <ShopPanel
            speedScale={speedScale}
            firstRun={!hasFinishedRun(profile)}
            newShelf={newShelf}
            gold={run.gold}
            relics={run.relics}
            shopRelics={run.shopRelics}
            shrineOffers={run.shrineOffers}
            apothecary={run.apothecary}
            specimen={run.specimen}
            satchel={run.satchel}
            rerollCost={run.rerollCost}
            pokerLevels={run.pokerLevels}
            handsPlayed={run.runStats.hands ?? {}}
            multScale={rules.multScale}
            standing={standing}
            maxCurios={rules.maxCurios}
            maxSatchel={rules.satchelSize}
            nextIsBoss={run.encounters[run.encounterIndex + 1]?.isBoss ?? false}
            bounty={bounty}
            onBuyRelic={(id) => shopMove(buyCurio(run, id), 'pay')}
            onBuyShrine={(id) => shopMove(studyTome(run, id), 'page')}
            onBuyReagent={(id) => shopMove(buyReagent(run, id), 'pay')}
            onBuySpecimen={() => shopMove(buySpecimen(run), 'pay')}
            onRerollShop={() => shopMove(rerollShop(run, profileRef.current), 'deal')}
            onMoveCurio={handleMoveCurio}
            onSellCurio={(id) => shopMove(sellCurio(run, id), 'sold')}
            onSellReagent={(slot) => shopMove(sellReagent(run, slot), 'sold')}
            onNextEncounter={handleNextFight}
          />
        )}

        {screen === 'run' && run && enemy && (phase === 'victory' || phase === 'defeat') && (
          <EndScreen
            run={run}
            profile={profile}
            enemy={enemy}
            enemyHp={enemyHp}
            onToggleGoal={handleToggleGoal}
            onMenu={run.phase === 'victory' ? handleSaveAndExit : handleAbandonRun}
            onEndless={handleContinueEndless}
            onReplay={handleReplaySeed}
            onNewRun={startAfterEnd}
          />
        )}
      </main>

      <GuideSheet
        open={guideOpen}
        onClose={() => {
          setGuideOpen(false);
        }}
        initialTab={guideTab}
        pokerLevels={(inRun && run?.pokerLevels) || {}}
        handsPlayed={(inRun && run?.runStats.hands) || {}}
        multScale={inRun && rules ? rules.multScale : 1}
        bitterResistance={(inRun && fight?.bitterResistance) || false}
      />

      {run && enemy && (
        <PauseSheet
          open={pauseOpen}
          onClose={() => setPauseOpen(false)}
          onOpenRunInfo={() => {
            returnToPauseRef.current = true;
            setRunInfoOpen(true);
          }}
          onOpenOptions={() => {
            returnToPauseRef.current = true;
            setOptionsOpen(true);
          }}
          onRestartRun={handleReplaySeed}
          onSaveAndExit={handleSaveAndExit}
        />
      )}

      {run && (
        <RunInfoSheet
          open={runInfoOpen}
          onClose={() => {
            setRunInfoOpen(false);
            if (returnToPauseRef.current) {
              returnToPauseRef.current = false;
              setPauseOpen(true);
            }
          }}
          deck={run.deck}
          omen={run.omen}
          encounters={run.encounters}
          encounterIndex={run.encounterIndex}
          phase={run.phase}
          seed={run.seed}
          dailyDate={run.dailyDate}
          goal={chosenGoal(profile) ?? run.unlocks.filter((u) => u.sought).at(-1) ?? null}
        />
      )}

      <OptionsSheet
        open={optionsOpen}
        onClose={() => {
          setOptionsOpen(false);
          if (returnToPauseRef.current) {
            returnToPauseRef.current = false;
            setPauseOpen(true);
          }
        }}
        animSpeed={animSpeed}
        onAnimSpeedChange={setAnimSpeed}
        screenShake={screenShake}
        onScreenShakeChange={setScreenShake}
        vibration={vibrates}
        onVibrationChange={(on) => {
          setVibration(on);
          setVibrates(on);
          haptic.press();
        }}
        reducedMotion={reducedMotion}
        onReducedMotionChange={setReducedMotion}
        audio={audio}
        onAudioChange={setAudio}
        onRestoreDefaults={handleRestoreDefaults}
        profile={profile}
        onImportProfile={handleImportProfile}
        onResetProfile={handleResetProfile}
      />

      <DeckSheet
        open={deckOpen}
        onClose={() => setDeckOpen(false)}
        deck={run?.template ?? []}
        drawPile={phase === 'shop' ? undefined : run?.drawPile}
        drawn={run ? [...run.hand, ...(run.discardPile ?? [])] : undefined}
        deckId={run?.deck}
        hasKiln={run?.relics.some((r) => r.id === 'glaziers-kiln') ?? false}
      />

      {enemy && fight && <EnemyInspectSheet
        open={enemyInspectOpen}
        onClose={() => setEnemyInspectOpen(false)}
        enemy={enemy}
        currentHp={enemyHp}
        bitterResistance={fight?.bitterResistance ?? false}
      />}

      <CabinetSheet
        open={cabinetOpen}
        onClose={() => {
          setCabinetOpen(false);
          setNewUnlocks([]);
        }}
        profile={profile}
        fresh={newUnlocks}
        onToggleGoal={handleToggleGoal}
        hasSavedRun={Boolean(run)}
        onReplayRun={handleBegin}
      />
    </div>
  );
}

export default App;
