import { useEffect, useMemo, useRef, useState } from 'react';
import { Settings, Skull, Trophy } from 'lucide-react';
import { DeckDialog } from './components/DeckDialog';
import { EnemyInspectDialog } from './components/EnemyInspectDialog';
import { EnemyStage } from './components/EnemyStage';
import { GuideDialog } from './components/GuideDialog';
import { AnimSpeed, OptionsDialog } from './components/OptionsDialog';
import {
  CardOriginRect,
  CastingState,
  LiveScoreDisplay,
  PokerTable,
  RelicFlare,
} from './components/PokerTable';
import { RelicsDialog } from './components/RelicsDialog';
import { CabinetDialog } from './components/CabinetDialog';
import { RunSetup } from './components/RunSetup';
import { ShopPanel, ShrineOffer } from './components/ShopPanel';
import { ELEMENT_LIST, pickRandomShopRelics, RELIC_POOL } from './game/data';
import { buildFightDeck, createDeckTemplate, DECK_BY_ID } from './game/decks';
import { createEncounters } from './game/enemies';
import {
  evaluatePokerScore,
  POKER_HAND_ORDER,
  shuffleCards,
} from './game/pokerEngine';
import {
  applyReagent, type ApothecaryOffer, canApply, crystalChanges, type DeckChange, type ReagentId, REAGENTS,
  reviseFight, SATCHEL_SIZE, stockApothecary,
} from './game/reagents';
import { type CardFx, FX_MS } from './components/PlayingCard';
import { applyEvent, ProgressEvent, Unlock } from './game/progress';
import { ACT_NAMES, fightRules, ROMAN, runRules } from './game/rules';
import { damageDealt, mendingHeal } from './game/traits';
import { ArcanaCard, CardSpec, DeckId, ElementType, Enemy, HandKind, Relic, RunPhase } from './game/types';
import { clearRun, LoadedRun, loadProfile, loadRun, RunStats, saveProfile, saveRun } from './storage';

function sortHand(cards: ArcanaCard[], sortMode: 'rank' | 'element'): ArcanaCard[] {
  const elOrder = new Map(ELEMENT_LIST.map((e, i) => [e, i]));
  return [...cards].sort((a, b) => {
    if (sortMode === 'rank') {
      return b.rank - a.rank || (elOrder.get(a.element) ?? 0) - (elOrder.get(b.element) ?? 0);
    }
    return (elOrder.get(a.element) ?? 0) - (elOrder.get(b.element) ?? 0) || b.rank - a.rank;
  });
}

function createShrineOffers(cost: number, count: number): ShrineOffer[] {
  const keys = POKER_HAND_ORDER.filter((k) => k !== 'high_card');
  return shuffleCards(keys)
    .slice(0, count)
    .map((patternKey, i) => ({
      id: `shrine-${patternKey}-${i}-${Math.random().toString(36).slice(2, 6)}`,
      patternKey,
      cost,
      purchased: false,
    }));
}

/** The Reliquary Deck starts with one common Curio the player has unlocked. */
function getStarterRelics(deck: DeckId, unlocked: string[]): Relic[] {
  if (deck !== 'reliquary') return [];
  const commons = RELIC_POOL.filter((r) => r.rarity === 'common' && unlocked.includes(r.id));
  return commons.length ? [commons[Math.floor(Math.random() * commons.length)]] : [];
}

/** How many cards deck changes add or remove. */
const sizeChange = (changes: DeckChange[]) =>
  changes.reduce((n, c) => n + (c.kind === 'add' ? 1 : c.kind === 'remove' ? -1 : 0), 0);

const NO_RUN_STATS: RunStats = { tomes: 0, straights: 0 };

function readPreferences() {
  try {
    const saved = JSON.parse(localStorage.getItem('curiosa.preferences') ?? '{}');
    return { fast: saved?.speed === 'fast', shake: saved?.shake !== false };
  } catch {
    return { fast: false, shake: true };
  }
}

export function App() {
  const [preferences] = useState(readPreferences);
  const [guideOpen, setGuideOpen] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [deckOpen, setDeckOpen] = useState(false);
  const [relicsOpen, setRelicsOpen] = useState(false);
  const [enemyInspectOpen, setEnemyInspectOpen] = useState(false);
  const [animSpeed, setAnimSpeed] = useState<AnimSpeed>(preferences.fast ? 'fast' : 'normal');
  const [screenShake, setScreenShake] = useState(preferences.shake);
  useEffect(() => {
    try {
      localStorage.setItem('curiosa.preferences', JSON.stringify({ speed: animSpeed, shake: screenShake }));
    } catch {
      // Private browsing may disable storage. Keep preferences for this session.
    }
  }, [animSpeed, screenShake]);
  // Progress between runs, and the run in progress if one was saved.
  const [profile, setProfile] = useState(loadProfile);
  const profileRef = useRef(profile);
  const [boot] = useState(loadRun);
  const [cabinetOpen, setCabinetOpen] = useState(false);
  const [deckId, setDeckId] = useState<DeckId>(boot?.deck ?? 'vellum');
  const [omen, setOmen] = useState(boot?.omen ?? 0);
  const [template, setTemplate] = useState<CardSpec[]>(() => boot?.template ?? createDeckTemplate('vellum'));
  const [runStats, setRunStats] = useState<RunStats>(boot?.runStats ?? NO_RUN_STATS);
  const [fightWeakness, setFightWeakness] = useState(boot?.fightWeakness ?? true);
  const [discarded, setDiscarded] = useState(boot?.discarded ?? 0);
  const [runUnlocks, setRunUnlocks] = useState<Unlock[]>(boot?.unlocks ?? []);

  const [phase, setPhase] = useState<RunPhase>(boot?.phase ?? 'menu');
  const [encounters, setEncounters] = useState<Enemy[]>(() => boot?.encounters ?? createEncounters());
  const [encounterIndex, setEncounterIndex] = useState(boot?.encounterIndex ?? 0);
  const [enemyHp, setEnemyHp] = useState(boot?.enemyHp ?? encounters[0].maxHp);
  const [turnsLeft, setTurnsLeft] = useState(boot?.turnsLeft ?? 4);
  const [discardsLeft, setDiscardsLeft] = useState(boot?.discardsLeft ?? 3);
  const [gold, setGold] = useState(boot?.gold ?? 4);
  const [relics, setRelics] = useState<Relic[]>(boot?.relics ?? []);
  const [pokerLevels, setPokerLevels] = useState<Partial<Record<HandKind, number>>>(boot?.pokerLevels ?? {});

  const [impactDamage, setImpactDamage] = useState<number | null>(null);
  const [vanquished, setVanquished] = useState(false);
  const [introKey, setIntroKey] = useState(0);
  const [bounty, setBounty] = useState<{ from: number; reward: number; unusedPlays: number } | null>(null);
  const [damageFlashKey, setDamageFlashKey] = useState(0);
  const [heal, setHeal] = useState<{ amount: number; key: number } | null>(null);

  // Shop state
  const [shopRelics, setShopRelics] = useState<(Relic | null)[]>(boot?.shopRelics ?? []);
  const [shrineOffers, setShrineOffers] = useState<ShrineOffer[]>(boot?.shrineOffers ?? []);
  const [apothecary, setApothecary] = useState<ApothecaryOffer[]>(boot?.apothecary ?? []);
  const [satchel, setSatchel] = useState<ReagentId[]>(boot?.satchel ?? []);
  const [applying, setApplying] = useState<number | null>(null);
  const [cardFx, setCardFx] = useState<Record<string, CardFx> | null>(null);
  const [rerollCost, setRerollCost] = useState(boot?.rerollCost ?? 2);

  // Hand & deck state
  const [sortMode, setSortMode] = useState<'rank' | 'element'>('rank');
  const [pokerCards, setPokerCards] = useState<{ hand: ArcanaCard[]; deck: ArcanaCard[] }>(() => ({
    hand: boot?.hand ?? [],
    deck: boot?.drawPile ?? [],
  }));
  const [deckSize, setDeckSize] = useState(boot?.deckSize ?? 52);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Sequential scoring & discard animation state
  const [casting, setCasting] = useState<CastingState | null>(null);
  const [discardingIds, setDiscardingIds] = useState<string[]>([]);
  const [relicFlare, setRelicFlare] = useState<RelicFlare | null>(null);
  const [animScore, setAnimScore] = useState<LiveScoreDisplay | null>(null);
  const timersRef = useRef<number[]>([]);

  const clearTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  };

  useEffect(() => () => clearTimers(), []);

  const speedScale = animSpeed === 'fast' ? 0.5 : 1.0;
  const enemy = encounters[encounterIndex];
  const { hand, deck } = pokerCards;
  const rules = runRules(deckId, omen);
  const fight = fightRules(enemy, deckId, omen);
  const trophies = encounters.slice(0, encounterIndex).filter((e) => e.tier !== 'normal').length;

  /** Saves the profile and remembers what this run unlocked, to announce when it ends. */
  const record = (event: ProgressEvent): Unlock[] => {
    const { profile: next, unlocked } = applyEvent(profileRef.current, event);
    profileRef.current = next;
    setProfile(next);
    saveProfile(next);
    if (unlocked.length) setRunUnlocks((prev) => [...prev, ...unlocked]);
    return unlocked;
  };

  useEffect(() => {
    if (phase === 'shop' && encounters[encounterIndex + 1]) {
      const nextArt = new Image();
      nextArt.src = encounters[encounterIndex + 1].art;
    }
  }, [phase, encounters, encounterIndex]);

  const snapshot = (): LoadedRun => ({
    version: 1, phase: phase === 'shop' ? 'shop' : 'playing', deck: deckId, omen, template, encounters,
    encounterIndex, enemyHp, turnsLeft, discardsLeft, gold, relics, pokerLevels, hand, drawPile: deck,
    deckSize, shopRelics, shrineOffers, rerollCost, runStats, fightWeakness, discarded, unlocks: runUnlocks,
    satchel, apothecary,
  });

  // Keep the run at its last settled moment, so a refresh resumes it. Plays and reagents save
  // their own outcome when committed, so refreshing while they animate can't take them back.
  useEffect(() => {
    if ((phase !== 'playing' && phase !== 'shop') || casting || cardFx || discardingIds.length || vanquished) return;
    saveRun(snapshot());
  });

  /** After a fight is won: pay the bounty and stock the shop. */
  const openShop = (fromGold: number, playsLeft: number) => {
    const unusedPlays = playsLeft;
    const nextGold = fromGold + enemy.rewardGold + unusedPlays;
    const unlocked = profileRef.current;
    setBounty({ from: fromGold, reward: enemy.rewardGold, unusedPlays });
    setGold(nextGold);
    setShopRelics(
      pickRandomShopRelics(relics.map((r) => r.id), rules.curioOffers, unlocked.curios).map((r) => ({
        ...r,
        cost: r.cost + rules.priceBump,
      }))
    );
    setShrineOffers(unlocked.mechanics.includes('tomes') ? createShrineOffers(rules.tomeCost, rules.tomeOffers) : []);
    setApothecary(stockApothecary());
    setRerollCost(rules.rerollCost);
    setPhase('shop');
    record({ type: 'holdings', curios: relics.length, gold: nextGold, tomes: runStats.tomes });
  };

  // A run saved just after a winning play resumes at that fight's shop.
  useEffect(() => {
    if (boot?.phase === 'playing' && boot.enemyHp <= 0) openShop(boot.gold, boot.turnsLeft);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  interface RunSetupState {
    lineup: Enemy[];
    deck: DeckId;
    omen: number;
    template: CardSpec[];
  }

  const startEncounter = (targetIdx: number, run?: RunSetupState) => {
    clearTimers();
    setCasting(null);
    setDiscardingIds([]);
    setRelicFlare(null);
    setAnimScore(null);
    setHeal(null);
    setCardFx(null);
    setApplying(null);

    const lineup = run?.lineup ?? encounters;
    const nextEnemy = lineup[targetIdx];
    const nextRules = fightRules(nextEnemy, run?.deck ?? deckId, run?.omen ?? omen);
    const fullDeck = buildFightDeck(run?.template ?? template, run?.deck ?? deckId, nextEnemy);
    setEncounterIndex(targetIdx);
    setEnemyHp(nextEnemy.maxHp);
    setTurnsLeft(nextRules.plays);
    setDiscardsLeft(nextRules.discards);
    setFightWeakness(true);
    setDiscarded(0);
    setImpactDamage(null);
    setVanquished(false);
    setIntroKey((k) => k + 1);
    setPhase('playing');
    setDeckSize(fullDeck.length);
    setPokerCards({
      hand: sortHand(fullDeck.slice(0, nextRules.handSize), sortMode),
      deck: fullDeck.slice(nextRules.handSize),
    });
    setSelectedIds([]);
  };

  const startNewRun = (nextDeck: DeckId, nextOmen: number, attunement?: ElementType) => {
    clearTimers();
    clearRun();
    const p = profileRef.current;
    const started = { ...p, stats: { ...p.stats, runs: p.stats.runs + 1 } };
    profileRef.current = started;
    setProfile(started);
    saveProfile(started);

    const nextTemplate = createDeckTemplate(nextDeck, Math.random, attunement);
    const lineup = createEncounters(Math.random, { traits: p.mechanics.includes('traits'), omen: nextOmen });
    setDeckId(nextDeck);
    setOmen(nextOmen);
    setTemplate(nextTemplate);
    setRelics(getStarterRelics(nextDeck, p.curios));
    setGold(4);
    setPokerLevels({});
    setSatchel([]);
    setApothecary([]);
    setRunStats(NO_RUN_STATS);
    setRunUnlocks([]);
    setBounty(null);
    setEncounters(lineup);
    startEncounter(0, { lineup, deck: nextDeck, omen: nextOmen, template: nextTemplate });
  };

  const returnToMenu = () => {
    clearTimers();
    clearRun();
    setCasting(null);
    setAnimScore(null);
    setRelicFlare(null);
    setCardFx(null);
    setApplying(null);
    setPhase('menu');
  };

  const selectedCards = useMemo(
    () => hand.filter((c) => selectedIds.includes(c.id)),
    [hand, selectedIds]
  );

  const preview = useMemo(() => {
    if (phase !== 'playing') return null;
    return evaluatePokerScore({
      selectedCards,
      relics,
      patternLevels: pokerLevels,
      enemy,
      discardsLeft,
      turnsLeft,
      gold,
      multScale: rules.multScale,
      bitterResistance: rules.bitterResistance,
      playsTotal: fight.plays,
      cardsDiscarded: discarded,
      trophies,
    });
  }, [phase, selectedCards, relics, pokerLevels, enemy, discardsLeft, turnsLeft, gold, rules.multScale, rules.bitterResistance, fight.plays, discarded, trophies]);

  const drawFrom = (remainingHand: ArcanaCard[], currentDeck: ArcanaCard[], from = template) => {
    const needed = fight.handSize - remainingHand.length;
    let nextDeck = [...currentDeck];
    if (nextDeck.length < needed) {
      nextDeck = [...nextDeck, ...buildFightDeck(from, deckId, enemy)];
    }
    return {
      hand: sortHand([...remainingHand, ...nextDeck.slice(0, needed)], sortMode),
      deck: nextDeck.slice(needed),
    };
  };

  const drawReplacements = (remainingHand: ArcanaCard[], currentDeck: ArcanaCard[]) => {
    setPokerCards(drawFrom(remainingHand, currentDeck));
  };

  const handleToggleCard = (id: string) => {
    if (casting || cardFx) return;
    const limit = applying === null ? 5 : REAGENTS[satchel[applying]].targets;
    setSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= limit) return prev;
      return [...prev, id];
    });
  };

  /** Take a reagent in hand, or put it back. Cards already chosen stay chosen if it can use them. */
  const handlePickReagent = (slot: number) => {
    if (casting || cardFx) return;
    if (applying === slot) {
      setApplying(null);
      return;
    }
    const reagent = REAGENTS[satchel[slot]];
    const usable = hand.filter((c) => selectedIds.includes(c.id) && canApply(reagent, c, deckId)).map((c) => c.id);
    setSelectedIds(usable.length <= reagent.targets ? usable : []);
    setApplying(slot);
  };

  const handleApplyReagent = () => {
    if (applying === null || casting || cardFx || selectedCards.length === 0) return;
    const reagent = REAGENTS[satchel[applying]];
    const { template: nextTemplate, changes } = applyReagent(template, reagent, selectedCards.map((c) => c.uid), deckId);
    if (!changes.length) return;
    const revised = reviseFight(pokerCards, changes);
    const settled = { hand: sortHand(revised.hand, sortMode), deck: revised.deck };
    const nextSatchel = satchel.filter((_, i) => i !== applying);
    const nextSize = deckSize + sizeChange(changes);
    setTemplate(nextTemplate);
    setSatchel(nextSatchel);
    setDeckSize(nextSize);
    setApplying(null);
    setSelectedIds([]);
    setCardFx(Object.fromEntries(selectedCards.map((c) => [c.id, { kind: reagent.effect.kind, before: c }])));
    // Burned cards stay in place until they have crumbled; everything else changes under its effect.
    if (reagent.effect.kind !== 'burn') setPokerCards(revised);
    saveRun({
      ...snapshot(), template: nextTemplate, satchel: nextSatchel, deckSize: nextSize,
      hand: settled.hand, drawPile: settled.deck,
    });
    timersRef.current.push(window.setTimeout(() => {
      setCardFx(null);
      setPokerCards(settled);
    }, Math.round(FX_MS * speedScale)));
  };

  const handlePlayHand = (origins: Record<string, CardOriginRect>) => {
    if (!preview || selectedIds.length === 0 || casting || cardFx || applying !== null) return;

    const playedCards = [...selectedCards];
    const scoreSnap = preview;
    const scoringCards = playedCards.filter((c) => scoreSnap.scoringIds.includes(c.id));
    const steps = Object.fromEntries(scoreSnap.cardSteps.map((step) => [step.id, step]));
    // Crystals crack or shatter for good, including copies waiting in the draw pile.
    const { template: nextTemplate, changes } = crystalChanges(
      template,
      scoringCards.flatMap((c) => (steps[c.id].crystal ? [{ uid: c.uid, crystal: steps[c.id].crystal! }] : []))
    );
    const { hand: remainingHand, deck: currentDeck } = reviseFight(
      { hand: hand.filter((c) => !selectedIds.includes(c.id)), deck },
      changes
    );
    const nextGold = gold + scoreSnap.goldEarned;
    const nextSize = deckSize + sizeChange(changes);
    const dealt = damageDealt(enemy, scoreSnap.finalDamage);
    const isLethal = dealt >= enemyHp;
    const healed = isLethal
      ? 0
      : Math.min(enemy.maxHp - (enemyHp - dealt), mendingHeal(enemy, scoringCards.map((c) => c.element)));
    const scoringElementCount = new Set(scoringCards.map((c) => c.element)).size;
    const isStraight = scoreSnap.patternKey === 'straight' || scoreSnap.patternKey === 'straight_flush';
    const straightsThisRun = runStats.straights + (isStraight ? 1 : 0);
    const allWeakness = fightWeakness && scoreSnap.hitWeakness;
    const nextRunStats = { ...runStats, straights: straightsThisRun };
    const nextHp = isLethal ? 0 : enemyHp - dealt + healed;
    const nextTurns = turnsLeft - 1;
    const isFinalFight = encounterIndex >= encounters.length - 1;
    const nextCards = isLethal || nextTurns <= 0 ? null : drawFrom(remainingHand, currentDeck, nextTemplate);
    setTemplate(nextTemplate);
    setDeckSize(nextSize);
    setGold(nextGold);
    setRunStats(nextRunStats);
    setFightWeakness(allWeakness);

    // Commit the play now: progress and the saved run both reflect it before it finishes scoring.
    const unlocked = record({ type: 'play', kind: scoreSnap.patternKey, elementCount: scoringElementCount, straightsThisRun });
    if (isLethal) {
      unlocked.push(...record({
        type: 'fight-won',
        tier: enemy.tier,
        lethalCards: playedCards.length,
        lethalAllResisted: playedCards.every((c) => c.element === enemy.resistance),
        firstPlay: turnsLeft === fight.plays,
        elitesThisRun:
          encounters.slice(0, encounterIndex).filter((e) => e.tier === 'elite').length +
          (enemy.tier === 'elite' ? 1 : 0),
        playsLeft: nextTurns,
        discardsLeft,
        allWeakness,
      }));
      if (isFinalFight) unlocked.push(...record({ type: 'run-won', deck: deckId, omen }));
    }
    if ((isLethal && isFinalFight) || (!isLethal && nextTurns <= 0)) {
      clearRun();
    } else {
      saveRun({
        ...snapshot(),
        template: nextTemplate,
        deckSize: nextSize,
        gold: nextGold,
        enemyHp: nextHp,
        turnsLeft: nextTurns,
        hand: nextCards?.hand ?? remainingHand,
        drawPile: nextCards?.deck ?? currentDeck,
        runStats: nextRunStats,
        fightWeakness: allWeakness,
        unlocks: [...runUnlocks, ...unlocked],
      });
    }

    // Keep played cards in hand DOM (as invisible spacers via casting.playedCards)
    // so remaining cards NEVER snap sideways while the hand tucks down!
    setSelectedIds([]);

    let runningPower = scoreSnap.basePower;
    let runningMult = scoreSnap.baseMult;
    let pulse = 1;

    setCasting({
      playedCards,
      origins,
      scoringIds: scoreSnap.scoringIds,
      steps,
      brokenIds: [],
      activeCardId: null,
      phase: 'enter',
      burstDamage: null,
    });

    setAnimScore({
      handName: scoreSnap.patternName,
      handLevel: scoreSnap.patternLevel,
      power: runningPower,
      mult: runningMult,
      elementalMult: scoreSnap.elementalMult,
      totalDamage: null,
      isAnimating: true,
      pulseKey: pulse,
    });

    const speedMult = animSpeed === 'fast' ? 0.5 : 1.0;
    const flightTime = 380 + (playedCards.length - 1) * 45;
    let delay = Math.round(flightTime * speedMult);

    // Step 1: Pop each scoring card one-by-one
    for (const step of scoreSnap.cardSteps) {
      runningPower += step.power;
      runningMult = Math.round((runningMult + step.addMult) * step.xMult * 100) / 100;
      const snapPwr = runningPower;
      const snapMult = runningMult;
      const snapPulse = ++pulse;

      if (speedMult > 0) {
        const t = window.setTimeout(() => {
          setCasting((prev) =>
            prev
              ? {
                  ...prev,
                  phase: 'scoring',
                  activeCardId: step.id,
                  brokenIds: step.crystal ? [...prev.brokenIds, step.id] : prev.brokenIds,
                }
              : null
          );
          setAnimScore({
            handName: scoreSnap.patternName,
            handLevel: scoreSnap.patternLevel,
            power: snapPwr,
            mult: snapMult,
            elementalMult: scoreSnap.elementalMult,
            totalDamage: null,
            isAnimating: true,
            pulseKey: snapPulse,
          });
        }, delay);
        timersRef.current.push(t);
        delay += Math.round(310 * speedMult);
      }
    }

    // Step 2: Flare each triggered relic briefly out of the bottom-right Relic Bag
    for (const trig of scoreSnap.relicTriggers) {
      if (trig.addPower) runningPower += trig.addPower;
      if (trig.addMult) runningMult += trig.addMult;
      if (trig.xMult) runningMult = Math.round(runningMult * trig.xMult * 100) / 100;
      const snapPwr = runningPower;
      const snapMult = runningMult;
      const snapPulse = ++pulse;
      const relicObj = relics.find((r) => r.id === trig.relicId);

      if (speedMult > 0 && relicObj) {
        const t = window.setTimeout(() => {
          setCasting((prev) => (prev ? { ...prev, activeCardId: null } : null));
          setRelicFlare({
            relic: relicObj,
            badge: trig.badge,
            kind: trig.kind,
            key: snapPulse,
          });
          setAnimScore({
            handName: scoreSnap.patternName,
            handLevel: scoreSnap.patternLevel,
            power: snapPwr,
            mult: snapMult,
            elementalMult: scoreSnap.elementalMult,
            totalDamage: null,
            isAnimating: true,
            pulseKey: snapPulse,
          });
        }, delay);
        timersRef.current.push(t);
        delay += Math.round(370 * speedMult);
      }
    }

    // Step 2.5: Elemental Weakness / Resistance beat
    if (speedMult > 0 && scoreSnap.elementalMult !== 1) {
      const elTimer = window.setTimeout(() => {
        setRelicFlare(null);
        setCasting((prev) => (prev ? { ...prev, phase: 'elemental', activeCardId: null } : null));
      }, delay);
      timersRef.current.push(elTimer);
      delay += Math.round(320 * speedMult);
    }

    // Step 3: Fuse equation into total damage, lunge cards toward enemy, & trigger transient impact
    const burstTimer = window.setTimeout(() => {
      setRelicFlare(null);
      setCasting((prev) =>
        prev
          ? { ...prev, phase: 'strike', activeCardId: null, burstDamage: scoreSnap.finalDamage }
          : null
      );
      setAnimScore({
        handName: scoreSnap.patternName,
        handLevel: scoreSnap.patternLevel,
        power: scoreSnap.totalPower,
        mult: scoreSnap.totalMult,
        elementalMult: scoreSnap.elementalMult,
        totalDamage: scoreSnap.finalDamage,
        isAnimating: true,
        pulseKey: ++pulse,
      });
      setEnemyHp((hp) => Math.max(0, hp - dealt));
      setImpactDamage(dealt);
      setDamageFlashKey((k) => k + 1);
      if (isLethal) setVanquished(true);

      const clearImpact = window.setTimeout(
        () => setImpactDamage(null),
        Math.round(900 * speedScale)
      );
      timersRef.current.push(clearImpact);
    }, delay);
    timersRef.current.push(burstTimer);

    // Step 4: Sweep played cards cleanly off-stage
    const sweepTimer = window.setTimeout(() => {
      setCasting((prev) => (prev ? { ...prev, phase: 'sweep' } : null));
      if (healed > 0) {
        setEnemyHp((hp) => Math.min(enemy.maxHp, hp + healed));
        setHeal((prev) => ({ amount: healed, key: (prev?.key ?? 0) + 1 }));
      }
    }, delay + Math.round(480 * speedMult));
    timersRef.current.push(sweepTimer);

    // Step 5: Settle turn & smoothly deal replacement cards
    const settleTimer = window.setTimeout(() => {
      setCasting(null);
      setRelicFlare(null);
      setAnimScore(null);

      setHeal(null);

      if (isLethal) {
        if (isFinalFight) setPhase('victory');
        else openShop(nextGold, nextTurns);
        return;
      }

      if (nextTurns <= 0) {
        setTurnsLeft(0);
        setPhase('defeat');
        return;
      }

      setTurnsLeft(nextTurns);
      if (nextCards) setPokerCards(nextCards);
    }, delay + Math.round((isLethal ? 1500 : 860) * speedMult));
    timersRef.current.push(settleTimer);
  };

  const handleDiscard = () => {
    if (selectedIds.length === 0 || discardsLeft <= 0 || casting || cardFx || applying !== null || discardingIds.length > 0) return;
    const toDiscard = [...selectedIds];
    const remaining = hand.filter((c) => !toDiscard.includes(c.id));
    const currentDeck = [...deck];

    setDiscardingIds(toDiscard);
    setSelectedIds([]);
    setDiscardsLeft((d) => d - 1);
    setDiscarded((n) => n + toDiscard.length);
    record({ type: 'discard', count: toDiscard.length });

    const t = window.setTimeout(() => {
      setDiscardingIds([]);
      drawReplacements(remaining, currentDeck);
    }, Math.round(370 * speedScale));
    timersRef.current.push(t);
  };

  const handleSetSortMode = (next: 'rank' | 'element') => {
    setSortMode(next);
    setPokerCards((prev) => ({ ...prev, hand: sortHand(prev.hand, next) }));
  };

  // Shop actions
  const handleBuyRelic = (relic: Relic) => {
    if (gold < relic.cost || relics.length >= rules.maxCurios) return;
    setGold((g) => g - relic.cost);
    setRelics((prev) => [...prev, relic]);
    setShopRelics((prev) => prev.map((r) => r?.id === relic.id ? null : r));
    record({ type: 'holdings', curios: relics.length + 1, gold: gold - relic.cost, tomes: runStats.tomes });
  };

  const handleSellRelic = (relicId: string) => {
    const target = relics.find((r) => r.id === relicId);
    if (!target) return;
    setRelics((prev) => prev.filter((r) => r.id !== relicId));
    setGold((g) => g + Math.max(1, Math.floor(target.cost / 2)));
  };

  const handleBuyShrine = (offerId: string) => {
    const offer = shrineOffers.find((o) => o.id === offerId);
    if (!offer || offer.purchased || gold < offer.cost) return;
    setGold((g) => g - offer.cost);
    setShrineOffers((prev) =>
      prev.map((o) => (o.id === offerId ? { ...o, purchased: true } : o))
    );
    setPokerLevels((prev) => ({
      ...prev,
      [offer.patternKey]: (prev[offer.patternKey] ?? 1) + 1,
    }));
    setRunStats((prev) => ({ ...prev, tomes: prev.tomes + 1 }));
    record({ type: 'holdings', curios: relics.length, gold: gold - offer.cost, tomes: runStats.tomes + 1 });
  };

  const handleBuyReagent = (offerId: string) => {
    const offer = apothecary.find((o) => o.id === offerId);
    if (!offer || offer.purchased || gold < offer.cost || satchel.length >= SATCHEL_SIZE) return;
    setGold((g) => g - offer.cost);
    setSatchel((prev) => [...prev, offer.reagent]);
    setApothecary((prev) => prev.map((o) => (o.id === offerId ? { ...o, purchased: true } : o)));
  };

  const handleRerollShop = () => {
    if (gold < rerollCost) return;
    setGold((g) => g - rerollCost);
    const excluded = [...relics, ...shopRelics].flatMap(r => r ? [r.id] : []);
    setShopRelics(
      pickRandomShopRelics(excluded, rules.curioOffers, profileRef.current.curios).map((r) => ({
        ...r,
        cost: r.cost + rules.priceBump,
      }))
    );
    setApothecary(stockApothecary());
    setRerollCost((c) => c + 1);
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
          totalDamage: null,
          isAnimating: false,
          pulseKey: 0,
        }
      : null);

  const activeTriggers = phase === 'playing' ? preview?.relicTriggers ?? [] : [];

  return (
    <div
      className="game-viewport"
      style={{ '--game-speed': speedScale } as React.CSSProperties}
    >
      <main className="felt-table is-proportional">
        <button
          type="button"
          className="table-options-btn"
          onClick={() => setOptionsOpen(true)}
          aria-label="Options"
          title="Options"
        >
          <Settings size={18} />
        </button>

        {phase === 'menu' && (
          <RunSetup
            profile={profile}
            initialDeck={deckId}
            initialOmen={Math.min(omen, profile.omen)}
            onBegin={startNewRun}
            onOpenCabinet={() => setCabinetOpen(true)}
          />
        )}

        {phase === 'playing' && (
          <PokerTable
            hand={hand}
            relics={relics}
            selectedIds={selectedIds}
            discardingIds={discardingIds}
            turnsLeft={turnsLeft}
            discardsLeft={discardsLeft}
            playsTotal={fight.plays}
            discardsTotal={fight.discards}
            enemy={enemy}
            enemyBanner={
              <EnemyStage
                enemy={enemy}
                currentHp={enemyHp}
                casting={Boolean(casting)}
                impactDamage={impactDamage}
                damageFlashKey={damageFlashKey}
                screenShake={screenShake}
                speedScale={speedScale}
                vanquished={vanquished}
                introKey={introKey}
                heal={heal}
                onInspect={() => setEnemyInspectOpen(true)}
              />
            }
            relicFlare={relicFlare}
            scoreDisplay={scoreDisplay}
            preview={preview}
            casting={casting}
            sortMode={sortMode}
            speedScale={speedScale}
            onClear={() => setSelectedIds([])}
            onToggleCard={handleToggleCard}
            onPlayHand={handlePlayHand}
            onDiscard={handleDiscard}
            onSetSortMode={handleSetSortMode}
            deckId={deckId}
            satchel={satchel}
            applying={applying}
            cardFx={cardFx}
            onPickReagent={handlePickReagent}
            onCancelReagent={() => setApplying(null)}
            onApplyReagent={handleApplyReagent}
          />
        )}

        {phase === 'shop' && (
          <ShopPanel
            gold={gold}
            relics={relics}
            shopRelics={shopRelics}
            shrineOffers={shrineOffers}
            apothecary={apothecary}
            satchel={satchel}
            onBuyReagent={handleBuyReagent}
            rerollCost={rerollCost}
            maxCurios={rules.maxCurios}
            nextIsBoss={encounters[encounterIndex + 1]?.isBoss ?? false}
            bounty={bounty}
            onBuyRelic={handleBuyRelic}
            onBuyShrine={handleBuyShrine}
            onRerollShop={handleRerollShop}
            onOpenRelics={() => setRelicsOpen(true)}
            onNextEncounter={() => startEncounter(encounterIndex + 1)}
          />
        )}

        {(phase === 'victory' || phase === 'defeat') && (
          <section className={`end-overlay ${phase === 'victory' ? 'is-victory' : 'is-defeat'}`}>
            <div className="end-crest">
              {phase === 'victory' ? <Trophy size={44} /> : <Skull size={44} />}
            </div>
            <h2 className="end-title">
              {phase === 'victory' ? 'Victory' : 'Defeated'}
            </h2>
            {phase === 'defeat' ? (
              <div className="end-survivor">
                <div className="end-survivor-card" aria-hidden="true">
                  <img className="monster-full-art" src={enemy.art} alt="" />
                  <div className="end-survivor-hp">
                    <div className="hud-hp-fill" style={{ width: `${Math.max(2, (enemyHp / enemy.maxHp) * 100)}%` }} />
                  </div>
                </div>
                <span className="end-stat-row">
                  {ACT_NAMES[enemy.act]} · {enemy.name} held on with {Math.max(1, Math.round((enemyHp / enemy.maxHp) * 100))}% vitality
                </span>
              </div>
            ) : (
              <div className="end-stat-row">
                <span>{DECK_BY_ID[deckId].name}</span>
                <span>·</span>
                {omen > 0 && <><span>Omen {ROMAN[omen]}</span><span>·</span></>}
                <span>{relics.length} Curios</span>
                <span>·</span>
                <span>${gold}</span>
              </div>
            )}
            {runUnlocks.length > 0 && (
              <div className="end-unlocks">
                <span className="end-unlocks-label">Added to your cabinet</span>
                <ul className="end-unlocks-list">
                  {runUnlocks.map((u) => (
                    <li key={`${u.kind}-${u.id}`} className={`end-unlock is-${u.kind}`}>{u.name}</li>
                  ))}
                </ul>
              </div>
            )}
            <button type="button" className="arcade-btn is-next" onClick={returnToMenu}>
              New Run
            </button>
          </section>
        )}
      </main>

      <GuideDialog
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        pokerLevels={pokerLevels}
        multScale={phase === 'playing' || phase === 'shop' ? rules.multScale : 1}
      />

      <OptionsDialog
        open={optionsOpen}
        onClose={() => setOptionsOpen(false)}
        animSpeed={animSpeed}
        onAnimSpeedChange={setAnimSpeed}
        screenShake={screenShake}
        onScreenShakeChange={setScreenShake}
        deckCount={phase === 'shop' ? template.length : deck.length}
        deckSize={phase === 'shop' ? template.length : deckSize}
        inRun={phase === 'playing' || phase === 'shop'}
        onOpenHands={() => setGuideOpen(true)}
        onOpenDeck={() => setDeckOpen(true)}
        onEndRun={returnToMenu}
      />

      <DeckDialog
        open={deckOpen}
        onClose={() => setDeckOpen(false)}
        deck={phase === 'shop' ? template : deck}
        whole={phase === 'shop'}
      />

      <RelicsDialog
        open={relicsOpen}
        onClose={() => setRelicsOpen(false)}
        relics={relics}
        maxCurios={rules.maxCurios}
        activeTriggers={activeTriggers}
        canSell={phase === 'shop'}
        onSellRelic={handleSellRelic}
      />

      <EnemyInspectDialog
        open={enemyInspectOpen}
        onClose={() => setEnemyInspectOpen(false)}
        enemy={enemy}
        currentHp={enemyHp}
        plays={fight.plays}
        discards={fight.discards}
      />

      <CabinetDialog
        open={cabinetOpen}
        onClose={() => setCabinetOpen(false)}
        profile={profile}
      />
    </div>
  );
}

export default App;
