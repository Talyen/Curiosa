import { type MutableRefObject, useMemo, useState } from 'react';
import { sfx } from './audio';
import type { RelicFlare } from './components/CurioShelf';
import { STRIKE_FLIGHT_MS } from './components/EnemyStage';
import { type CardFx, FX_MS } from './components/PlayingCard';
import type { CardOriginRect, CastingState, LiveScoreDisplay } from './components/PokerTable';
import { ELEMENTS } from './game/data';
import { MECHANIC_CONDITIONS, type Profile } from './game/progress';
import { REAGENTS } from './game/reagents';
import {
  applyFromSatchel,
  type Bounty,
  discardCards,
  enemyOf,
  fightRulesOf,
  type Move,
  openShop,
  playCards,
  type RunState,
} from './game/run';
import type { ArcanaCard, ElementType, ScoreBreakdown, ThreatId } from './game/types';
import { haptic } from './haptics';
import { prefersReducedMotion } from './motion';
import { useTimeline } from './useTimeline';

/** How long a screen takes to clear, at normal speed. Matches `.is-leaving` in table.css. */
export const LEAVE_MS = 170;

export interface CombatAnswer {
  healed: number;
  deed: ThreatId | null;
  key: number;
}

interface CombatPresentationOptions {
  run: RunState | null;
  baseHand: ArcanaCard[];
  selectedIds: string[];
  applying: number | null;
  beginner: boolean;
  speedScale: number;
  leaving: boolean;
  profileRef: MutableRefObject<Profile>;
  commit: (move: Move) => RunState;
  showRun: (settled: RunState) => void;
  setLeaving: (leaving: boolean) => void;
  onClearTableControls: () => void;
  onClearSelection: () => void;
  onClearApplying: () => void;
  onFightSettled: (result: {
    settled: RunState;
    payout: Bounty | null;
    newShelf: string | null;
  }) => void;
}

/**
 * Owns transient combat presentation state (casting sequence, score ticks, Curio flares,
 * enemy impact/answer, discard/reagent animations) and plays out committed moves on the table.
 */
export function useCombatPresentation({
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
  onClearTableControls,
  onClearSelection,
  onClearApplying,
  onFightSettled,
}: CombatPresentationOptions) {
  const [casting, setCasting] = useState<CastingState | null>(null);
  const [animScore, setAnimScore] = useState<LiveScoreDisplay | null>(null);
  const [relicFlare, setRelicFlare] = useState<RelicFlare | null>(null);
  const [discardingIds, setDiscardingIds] = useState<string[]>([]);
  /** Cards a reagent is acting on, and the hand as it lies until that finishes. */
  const [reagentAct, setReagentAct] = useState<{ hand: ArcanaCard[]; fx: Record<string, CardFx> } | null>(null);
  /** Enemy health while a hit lands, before the run catches up. */
  const [shownHp, setShownHp] = useState<number | null>(null);
  const [impactDamage, setImpactDamage] = useState<number | null>(null);
  const [impactTag, setImpactTag] = useState<'Armored' | 'Broken' | null>(null);
  const [damageFlashKey, setDamageFlashKey] = useState(0);
  const [vanquished, setVanquished] = useState(false);
  const [answer, setAnswer] = useState<CombatAnswer | null>(null);
  /** Dollars the cards on the table have just earned, before the run catches up. */
  const [earned, setEarned] = useState(0);

  const { after, clearTimers, hurry, hurried, setHurried } = useTimeline(speedScale);
  const hand = useMemo(() => reagentAct?.hand ?? baseHand, [reagentAct, baseHand]);
  const selectedCards = useMemo(() => hand.filter((c) => selectedIds.includes(c.id)), [hand, selectedIds]);
  const isAnimating = Boolean(casting || reagentAct || discardingIds.length);
  const isBusy = Boolean(leaving || isAnimating);

  const settle = () => {
    clearTimers();
    setHurried(false);
    setCasting(null);
    setAnimScore(null);
    setRelicFlare(null);
    setDiscardingIds([]);
    setReagentAct(null);
    setShownHp(null);
    setImpactDamage(null);
    setImpactTag(null);
    setVanquished(false);
    setAnswer(null);
    setEarned(0);
  };

  const clearFeedback = () => {
    clearTimers();
    setRelicFlare(null);
    setImpactDamage(null);
    setImpactTag(null);
    setAnswer(null);
  };

  const affinitiesOf = (score: ScoreBreakdown): ElementType[] => {
    const enemy = run ? enemyOf(run) : null;
    return enemy
      ? [...(score.hitWeakness ? [enemy.weakness] : []), ...(score.hitResistance ? [enemy.resistance] : [])]
      : [];
  };

  const playHand = (origins: Record<string, CardOriginRect>) => {
    if (!run || isBusy || applying !== null) return;
    const play = playCards({ ...run, hand }, selectedCards.map((c) => c.id));
    if (!play) return;
    clearFeedback();
    const { cards, score, dealt, hpAfter, healed, broke, acted, isLethal } = play;
    const stopped = broke ? 'Broken' : dealt < score.finalDamage ? 'Armored' : null;
    let settled = commit(play);
    let payout: Bounty | null = null;
    if (isLethal && settled.phase === 'playing') {
      const shop = openShop(settled, profileRef.current);
      payout = shop.bounty;
      settled = commit(shop);
    }

    onClearSelection();
    haptic.press();
    sfx.cardBookendFold(Math.max(0, hand.length - cards.length), speedScale);
    setCasting({
      playedCards: cards,
      origins,
      scoringIds: score.scoringIds,
      held: hand.filter((c) => score.heldSteps.some((s) => s.id === c.id)),
      active: null,
      broken: {},
      phase: 'enter',
      burstDamage: null,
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
      // Long retrigger chains accelerate slightly so runaway engines feel snappy and electric.
      delay += Math.max(185, 310 - Math.max(0, idx - 3) * 24);
    }

    let flareIndex = 0;
    for (const trigger of score.relicTriggers) {
      power += trigger.addPower ?? 0;
      mult = Math.round((mult + (trigger.addMult ?? 0)) * (trigger.xMult ?? 1) * 100) / 100;
      const relic = run.relics.find((r) => r.id === trigger.relicId);
      if (!relic) continue;
      const shown = { power, mult };
      const idx = flareIndex++;
      const comboStep = stepIndex + idx;
      const isXMult = Boolean(trigger.xMult);
      after(delay, () => {
        sfx.curioFlare(comboStep, isXMult);
        changeCasting(() => ({ active: null }));
        setRelicFlare({ relicId: relic.id, badge: trigger.badge, kind: trigger.kind, key: pulseKey });
        showScore(shown);
      });
      // A multiplier is the leap in the count, so it gets longer to read; additive chains tighten.
      delay += isXMult ? 510 : Math.max(265, 370 - Math.max(0, idx - 2) * 26);
    }

    if (score.elementalMult !== 1) {
      after(delay, () => {
        sfx.elementalBoost(score.elementalMult);
        setRelicFlare(null);
        changeCasting(() => ({ phase: 'elemental', active: null }));
      });
      delay += 440;
    }

    delay += linger;
    const reach = Math.max(0, Math.min(1, (Math.log10(Math.max(1, score.finalDamage)) - 1.5) / 2.5));
    // What the count comes to is said once it has closed, and not before.
    after(delay, () => {
      sfx.scoreTotal(reach);
      setRelicFlare(null);
      changeCasting(() => ({ phase: 'total', active: null, burstDamage: score.finalDamage }));
      showScore({ power: score.totalPower, mult: score.totalMult }, score.finalDamage);
    });
    delay += 340;
    // The total leaves the felt and lands on the opponent, and everything it does happens as it lands.
    after(delay, () => {
      changeCasting(() => ({ phase: 'strike' }));
      setImpactDamage(dealt);
      setImpactTag(stopped);
    });
    delay += STRIKE_FLIGHT_MS;
    const currentEnemy = enemyOf(run);
    after(delay, () => {
      haptic.hit(dealt / currentEnemy.maxHp, isLethal);
      sfx.enemyHit({
        weight: dealt / currentEnemy.maxHp,
        lethal: isLethal,
        armored: stopped === 'Armored',
        broke,
        weakness: score.elementalMult > 1,
        resisted: score.elementalMult < 1,
      });
      setShownHp(hpAfter);
      setDamageFlashKey((k) => k + 1);
      setVanquished(isLethal);
    });
    // The fall ends just before the table clears. It matches enemyVanquish in responsive.css.
    if (isLethal && !prefersReducedMotion()) {
      const { isBoss } = currentEnemy;
      after(delay + (isBoss ? 520 + 1050 * 0.8 : 360 + 520 * 0.8), () => sfx.topple(isBoss));
    }
    const reply = healed > 0 || acted ? { healed, deed: acted, key: run.turnsLeft } : null;
    // A beaten boss closes an act, so the table holds on it before the shop opens.
    const hold = isLethal && currentEnemy.isBoss ? 700 : 0;
    after(delay + 480 + hold, () => {
      changeCasting(() => ({ phase: 'sweep' }));
      if (reply) {
        if (healed > 0) sfx.enemyHeal();
        else sfx.enemyDeed();
        setShownHp(hpAfter + healed);
        setAnswer(reply);
      }
    });
    // Once the opponent has fallen, or the last play has failed, the table clears for what comes next.
    const settleAt = delay + (isLethal ? 1150 : 860) + hold;
    if (settled.phase !== 'playing') after(settleAt - LEAVE_MS, () => setLeaving(true));
    after(settleAt, () => {
      const impactLeft = isLethal ? null : dealt;
      const tagLeft = isLethal ? null : stopped;
      settle();
      setLeaving(false);
      onClearTableControls();
      if (settled.phase === 'victory' || settled.phase === 'defeat') haptic.ending(settled.phase === 'victory');
      if (settled.phase === 'victory') sfx.victory();
      else if (settled.phase === 'defeat') sfx.defeat();
      else if (!isLethal) sfx.cardBookendUnfold(speedScale);
      const opened = settled.unlocks
        .slice(run.unlocks.length)
        .find((u) => u.kind === 'mechanic' && (u.id === 'apothecary' || u.id === 'tomes'));
      const newShelf = MECHANIC_CONDITIONS.find((c) => c.id === opened?.id)?.about ?? null;
      onFightSettled({ settled, payout, newShelf });
      setImpactDamage(impactLeft);
      setImpactTag(tagLeft);
      setAnswer(reply);
      after(40, () => {
        setImpactDamage(null);
        setImpactTag(null);
      });
      after(520, () => setAnswer(null));
    });
  };

  const discard = () => {
    if (!run || isBusy || applying !== null) return;
    const move = discardCards(run, selectedIds);
    if (move.run === run) return;
    clearFeedback();
    const settled = commit(move);
    sfx.cardDeal();
    haptic.press();
    if (settled.gold > run.gold) sfx.coin();
    // The Censer shows which element it caught, since it says nothing more until a card of it is chosen.
    if (settled.lingering && run.relics.some((r) => r.id === 'lingering-censer')) {
      const caught = {
        relicId: 'lingering-censer',
        badge: ELEMENTS[settled.lingering].name,
        kind: 'mult' as const,
        key: performance.now(),
      };
      sfx.curioFlare(0);
      setRelicFlare(caught);
      after(900, () => setRelicFlare((now) => (now === caught ? null : now)));
    }
    setEarned(settled.gold - run.gold);
    setDiscardingIds(selectedIds);
    onClearSelection();
    after(370, () => {
      setDiscardingIds([]);
      setEarned(0);
      showRun(settled);
    });
  };

  const applyReagent = () => {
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
      fx: Object.fromEntries(
        affected.map((c) => [
          c.id,
          { kind: kind === 'distil' && c.id !== selectedIds[0] ? 'source' : kind, before: c },
        ])
      ),
    });
    onClearApplying();
    onClearSelection();
    after(FX_MS, () => {
      setReagentAct(null);
      showRun(settled);
    });
  };

  return {
    hand,
    selectedCards,
    casting,
    animScore,
    relicFlare,
    discardingIds,
    reagentAct,
    shownHp,
    impactDamage,
    impactTag,
    damageFlashKey,
    vanquished,
    answer,
    earned,
    hurried,
    isBusy,
    affinitiesOf,
    settle,
    clearTimers,
    hurry,
    playHand,
    discard,
    applyReagent,
  };
}
