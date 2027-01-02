import { type MutableRefObject, startTransition, useMemo, useRef, useState } from 'react';
import { DISCARD_STEP_MS, sfx } from './audio';
import { climbOf, FOLD_LEAD_MS, hushOf, isFelt, noteOf, reachOf, STILL_MS, tempoOf } from './climb';
import type { RelicFlare } from './components/CurioShelf';
import { overkill, STRIKE_FLIGHT_MS } from './components/EnemyStage';
import { type CardFx, DEALT_MS, DEED_MS, faceKey, FX_MS, GIVEN, LAND_MS } from './components/PlayingCard';
import type { CardOriginRect, CastingState, LiveScoreDisplay } from './components/PokerTable';
import { UNMASK_MS } from './components/ScoreEquation';
import { ELEMENTS } from './game/data';
import type { Profile } from './game/progress';
import { SECRET_HAND_ORDER, UNNAMED_HAND } from './game/pokerEngine';
import { REAGENTS } from './game/reagents';
import { at } from './game/list';
import { COPPER_GOLD, hasElement } from './game/treatments';
import { abilityOf } from './game/threats';
import {
  boundIds,
  applyFromSatchel,
  type Bounty,
  CARP_GOLD,
  curioStanding,
  discardCards,
  enemyOf,
  fightRulesOf,
  type Move,
  openShop,
  playCards,
  type RunState,
} from './game/run';
import type { ArcanaCard, ElementType, NewShelf, ScoreBreakdown, ThreatId } from './game/types';
import { tipOver } from './flight';
import { hopCards } from './handRise';
import { haptic } from './haptics';
import { payday, PAYDAY_MS } from './coins';
import { markPaid } from './components/Purse';
import { prefersReducedMotion } from './motion';
import { breaksAt } from './cracks';
import { DISCARD_MS, LEAD_MS, sendDiscard, sendToCount } from './streak';
import { ensureImages, runAssets } from './preload';
import { useTimeline } from './useTimeline';

/** How long a played card takes to come down on the felt. Matches cardLaid in card-motion.css. */
const LAID_MS = 340;

/** How long a screen takes to clear, at normal speed. Matches `.is-leaving` in table.css. */
export const LEAVE_MS = 220;

/** The element most of these cards share. A mixed hand leaves no mark of its own. */
function leadingElement(cards: ArcanaCard[]): ElementType | null {
  const counts = new Map<ElementType, number>();
  for (const c of cards) if (hasElement(c)) counts.set(c.element, (counts.get(c.element) ?? 0) + 1);
  const [lead] = [...counts].sort((a, b) => b[1] - a[1]);
  return lead && lead[1] * 2 > cards.length ? lead[0] : null;
}

/** Moves that take cards still in hand, which are seen to go before the hand closes over the gap. */
const LOSES: readonly ThreatId[] = ['snatch', 'duel', 'gulp', 'hunt', 'bite', 'ferry', 'saw', 'aim', 'net', 'tithe', 'blades', 'offer', 'maul', 'web', 'wed'];
/** What a normal enemy turns cards into. */
const TURNS = { tithe: 'gilded', sting: 'crystal' } as const;
/** The card the Templar has just turned to gold, or the Scorpion to crystal. The deck still has it as it was. */
const turnedBy = (run: RunState, before: ArcanaCard[] = []) => {
  const deed = abilityOf(enemyOf(run).id)?.id;
  const to = deed === 'tithe' || deed === 'sting' ? TURNS[deed] : undefined;
  const card = to && run.hand.find((c) => c.treatment === to &&
    !before.some((b) => b.id === c.id && b.treatment === to) &&
    run.template.some((t) => t.uid === c.uid && t.treatment !== to));
  return card && { card, deed: deed! };
};

export interface CombatAnswer {
  healed: number;
  deed: ThreatId | null;
  /** The hand put a stop to it. */
  undone?: boolean;
  /** A burning card was still Held, and is ash now. */
  burned?: boolean;
  key: number;
}

/** How long after a record hit lands it is said to be one, and how much longer the table then waits. */
const RECORD_MS = 380;
const HONOR_MS = 1020;

interface CombatPresentationOptions {
  run: RunState | null;
  baseHand: ArcanaCard[];
  /** Lays cards out in the order the player keeps them. */
  arrange: (cards: ArcanaCard[]) => ArcanaCard[];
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
  /** New cards have come for those discarded. */
  onRefilled: (settled: RunState) => void;
  onClearApplying: () => void;
  onFightSettled: (result: {
    settled: RunState;
    payout: Bounty | null;
    newShelf: NewShelf | null;
  }) => void;
}

/** A card was destroyed, and Bone Garden kept it. */
const buriedBy = (before: RunState, after: RunState) =>
  before.relics.some((r) => r.id === 'bone-garden') &&
  (after.runStats.cardsLost ?? 0) > (before.runStats.cardsLost ?? 0) && after.template.length >= before.template.length;

/**
 * Owns transient combat presentation state (casting sequence, score ticks, Curio flares,
 * enemy impact/answer, discard/reagent animations) and plays out committed moves on the table.
 */
export function useCombatPresentation({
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
  onClearTableControls,
  onClearSelection,
  onRefilled,
  onClearApplying,
  onFightSettled,
}: CombatPresentationOptions) {
  const [casting, setCasting] = useState<CastingState | null>(null);
  const [animScore, setAnimScore] = useState<LiveScoreDisplay | null>(null);
  const [relicFlare, setRelicFlare] = useState<RelicFlare | null>(null);
  const [discardingIds, setDiscardingIds] = useState<string[]>([]);
  /** Cards a reagent is acting on, and the hand as it lies until that finishes. */
  const [reagentAct, setReagentAct] = useState<{ hand: ArcanaCard[]; fx: Record<string, CardFx> } | null>(null);
  /** What an iron has just done to cards, shown while play goes on. */
  const [landing, setLanding] = useState<Record<string, CardFx> | null>(null);
  /** Enemy health while a hit lands, before the run catches up. */
  const [shownHp, setShownHp] = useState<number | null>(null);
  const [impactDamage, setImpactDamage] = useState<number | null>(null);
  /** The share of its usual time the hit's number is shown for. */
  const [impactRest, setImpactRest] = useState(1);
  /** The hit that just landed is the player's best ever, which is said a moment after it. */
  const [impactRecord, setImpactRecord] = useState(false);
  const [impactTag, setImpactTag] = useState<'Armored' | 'Broken' | 'Stands firm' | null>(null);
  /** The element most of the scoring cards shared, which the hit leaves on the opponent. */
  const [impactElement, setImpactElement] = useState<ElementType | null>(null);
  const [damageFlashKey, setDamageFlashKey] = useState(0);
  const [vanquished, setVanquished] = useState(false);
  const [answer, setAnswer] = useState<CombatAnswer | null>(null);
  /** Dollars the cards on the table have just earned, before the run catches up. */
  const [earned, setEarned] = useState(0);

  const { after, clearTimers: rawClearTimers, hurry, hurried, setHurried, pace } = useTimeline(speedScale);
  const runGenRef = useRef(0);
  const showJarRef = useRef<(() => void) | null>(null);
  const showJarTimerRef = useRef(0);
  const restoreJar = () => {
    window.clearTimeout(showJarTimerRef.current);
    showJarTimerRef.current = 0;
    showJarRef.current?.();
    showJarRef.current = null;
  };
  const clearTimers = () => {
    runGenRef.current += 1;
    restoreJar();
    rawClearTimers();
  };
  const hand = useMemo(() => reagentAct?.hand ?? baseHand, [reagentAct, baseHand]);
  const selectedCards = useMemo(() => hand.filter((c) => selectedIds.includes(c.id)), [hand, selectedIds]);
  const isAnimating = Boolean(casting || reagentAct || discardingIds.length);
  const isBusy = Boolean(leaving || isAnimating);
  /** Only a discard is on its way out, so the cards that stay can already be chosen for the next hand. */
  const isClearing = Boolean(discardingIds.length && !leaving && !casting && !Object.keys(reagentAct?.fx ?? {}).length);

  const settle = () => {
    clearTimers();
    setHurried(false);
    setCasting(null);
    setAnimScore(null);
    setRelicFlare(null);
    setDiscardingIds([]);
    setReagentAct(null);
    setLanding(null);
    setShownHp(null);
    setImpactDamage(null);
    setImpactTag(null);
    setImpactRecord(false);
    setImpactElement(null);
    setVanquished(false);
    setAnswer(null);
    setEarned(0);
  };

  const clearFeedback = () => {
    clearTimers();
    setLanding(null);
    setRelicFlare(null);
    setImpactDamage(null);
    setImpactTag(null);
    setImpactRecord(false);
    setImpactElement(null);
    setAnswer(null);
  };

  /** What a Curio or an opponent does to an opening hand, once it has been dealt. */
  const openFight = (dealt: RunState) => {
    const card = dealt.hand.find((c) => c.id === dealt.glazed);
    const turned = turnedBy(dealt);
    const changed = [card, turned?.card].flatMap((c) => c ?? []);
    if (!changed.length) return;
    setLanding(Object.fromEntries(changed.map((c) => [c.id, { kind: 'treat' as const, before: { ...c, treatment: undefined }, lands: 'dealt' as const }])));
    after(DEALT_MS, () => {
      if (turned) sfx.enemyDeed(turned.deed);
      if (!card) return;
      sfx.glass();
      setRelicFlare({ relicId: 'cinder-urn', badge: 'Crystal', kind: 'deed', key: 0 });
    });
    after(DEALT_MS + FX_MS, () => {
      setLanding(null);
      setRelicFlare(null);
    });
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
    const best = profileRef.current.stats.bestHand?.damage;
    const { cards, score, dealt, hpAfter, healed, broke, held, acted, bore, foiled, isLethal } = play;
    const stopped = broke ? 'Broken' : held ? 'Stands firm' : dealt < score.finalDamage ? 'Armored' : null;
    let settled = commit(play);
    let payout: Bounty | null = null;
    if (isLethal && settled.phase === 'playing') {
      const shop = openShop(settled, profileRef.current);
      payout = shop.bounty;
      settled = commit(shop);
    }
    // Start decoding the destination phase (shop, event, ending, or next hand) during the animation.
    const nextArtReady = ensureImages(runAssets(settled));
    const gen = runGenRef.current;
    // The first hand of a run to beat the player's best ever. A new player beats theirs too often for it to mean much.
    const record = !beginner && best !== undefined && dealt > best && (run.runStats.bestDamage ?? 0) <= best && profileRef.current.stats.bestHand?.damage === dealt;

    onClearSelection();
    haptic.press();
    sfx.cardBookendFold(Math.max(0, hand.length - cards.length), speedScale);
    // Each card is heard and felt as it is laid down.
    cards.forEach((_, i) => after(LAID_MS + i * (window.matchMedia('(min-width: 651px)').matches ? 36 : 45), () => {
      sfx.cardLaid(i);
      haptic.tick(false);
    }));
    setCasting({
      playedCards: cards,
      origins,
      scoringIds: score.scoringIds,
      lensedId: score.scoringCurios.includes('prismatic-lens') ? cards[0]?.id : undefined,
      crownedAs: score.crownedAs,
      held: hand.filter((c) => score.heldSteps.some((s) => s.id === c.id)),
      stuck: cards.filter((c) => settled.hand.some((h) => h.id === c.id)).map((c) => c.id),
      active: null,
      broken: {},
      phase: 'enter',
      burstDamage: null,
    });

    // The first time a secret hand is played, its name comes to light before anything is counted.
    const secret = SECRET_HAND_ORDER.includes(score.patternKey) && !run.runStats.hands?.[score.patternKey];
    let power = score.basePower;
    let mult = score.baseMult;
    let pulseKey = 0;
    const showScore = (shown: { power: number; mult: number; times?: number }, totalDamage: number | null = null) =>
      setAnimScore({
        handName: score.patternName,
        unmasks: secret ? UNNAMED_HAND : undefined,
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
    let delay = 380 + (cards.length - 1) * 45 + linger + (secret ? UNMASK_MS : 0);

    let previous: string | null = null;
    let stepIndex = 0;
    const cardSteps = [...score.cardSteps, ...score.heldSteps];
    const triggers = score.relicTriggers.filter((t) => run.relics.some((r) => r.id === t.relicId));
    const steps = [...cardSteps.map((s) => s.xMult > 1), ...triggers.map((t) => (t.xMult ?? 1) > 1)];
    const climax = steps.lastIndexOf(true);
    const note = (i: number) => noteOf(i, steps.length, climax);
    /** Everything holds its breath before the last multiplier, once there has been something to build on. */
    const hush = (i: number) => (i === climax && i > 1 ? hushOf(score.finalDamage) : 0);
    const feel = (i: number) => { if (isFelt(i, steps.length, steps[i]!)) haptic.tick(steps[i]!); };
    for (const step of cardSteps) {
      const echo = step.id === previous;
      if (echo) {
        after(delay, () => changeCasting(() => ({ active: null })));
        delay += 110;
      }
      previous = step.id;
      power += step.power;
      mult = Math.round((mult + step.addMult) * step.xMult * 100) / 100;
      const shown = { power, mult, times: step.xMult };
      const idx = stepIndex++;
      delay += hush(idx);
      after(delay, () => {
        sfx.cardScore(note(idx), step, echo);
        feel(idx);
        changeCasting((prev) => ({
          phase: 'scoring',
          active: step,
          broken: step.crystal ? { ...prev.broken, [step.id]: step.crystal } : prev.broken,
        }));
        showScore(shown);
        if (step.gold) setEarned((sum) => sum + step.gold);
      });
      // Long retrigger chains accelerate slightly so runaway engines feel snappy and electric.
      // A Crystal or a held Talisman multiplies what the count has come to by then, so it gets longer to read.
      const [beat, least] = step.xMult > 1 ? [440, 260] : [310, 185];
      delay += Math.max(least, beat - Math.max(0, idx - 3) * 24);
    }

    let flareIndex = 0;
    const lead = prefersReducedMotion() ? 0 : LEAD_MS;
    for (const trigger of triggers) {
      power += trigger.addPower ?? 0;
      mult = Math.round((mult + (trigger.addMult ?? 0)) * (trigger.xMult ?? 1) * 100) / 100;
      const shown = { power, mult, times: trigger.xMult };
      const idx = flareIndex++;
      const comboStep = stepIndex + idx;
      const isXMult = Boolean(trigger.xMult);
      delay += hush(comboStep);
      after(delay, () => {
        changeCasting(() => ({ active: null }));
        setRelicFlare({ relicId: trigger.relicId, badge: trigger.badge, kind: trigger.kind, times: trigger.xMult, key: pulseKey });
        sendToCount(trigger.relicId, trigger.kind, pace(), trigger.badge);
      });
      // The number, its sound and its touch all come as what the Curio sent arrives.
      after(delay + lead, () => {
        sfx.curioFlare(note(comboStep), trigger.kind, trigger.xMult);
        feel(comboStep);
        showScore(shown);
      });
      // A multiplier is the leap in the count, so it gets longer to read; additive chains tighten.
      const beat = isXMult ? 510 : Math.max(265, 370 - Math.max(0, idx - 2) * 26);
      delay += idx === 0 ? Math.max(beat, 180 / speedScale) : beat;
    }

    if (triggers.length) delay += lead;

    const tempo = tempoOf(score.finalDamage);
    const currentEnemy = enemyOf(run);
    if (score.elementalMult !== 1) {
      after(delay, () => {
        sfx.elementalBoost(score.elementalMult, score.elementalMult > 1 ? currentEnemy.weakness : currentEnemy.resistance);
        setRelicFlare(null);
        changeCasting(() => ({ phase: 'elemental', active: null }));
      });
      delay += Math.max(310, 440 * tempo);
    }

    delay += linger;
    const reach = reachOf(score.finalDamage);
    // What the count comes to is said once it has closed, and not before. Power climbs to it, a hit at a time.
    after(delay, () => {
      setRelicFlare(null);
      changeCasting(() => ({ phase: 'total', active: null, burstDamage: score.finalDamage }));
      showScore({ power: score.totalPower, mult: score.totalMult }, score.finalDamage);
    });
    if (prefersReducedMotion()) {
      after(delay, () => sfx.scoreHit(0, 250, reach));
      delay += STILL_MS;
    } else {
      const { hits, surge, end } = climbOf(score.elementalMult, score.finalDamage);
      const falls = score.finalDamage < score.totalPower * score.totalMult;
      hits.forEach(({ at, count }, i) => after(delay + at * tempo, () => sfx.scoreHit(i, count * tempo * pace(), reach, i > 0 && falls)));
      if (surge) after(delay + surge, () => sfx.surge());
      delay += end * tempo;
    }
    // What was on fire and still Held is gone from the hand once the enemy has moved.
    const burned = (acted === 'ignite' || acted === 'accuse' || acted === 'stoke') && hand.some((c) => !cards.includes(c) && !settled.hand.some((h) => h.id === c.id));
    const reply = healed > 0 || acted || foiled ? { healed, deed: acted ?? foiled, undone: Boolean(foiled), burned, key: run.turnsLeft } : null;
    // A plain hit gives the table back as quickly as it was counted. Its answer floats on over the next hand.
    const rest = settled.phase !== 'playing' || isLethal || broke || held || acted === 'rise' ? 1 : tempo;
    // After a record the cards stay out to share in it.
    const honor = record ? HONOR_MS : 0;
    if (record) changeCasting(() => ({ honored: true }));
    else after(delay - FOLD_LEAD_MS, () => changeCasting(() => ({ folding: true })));
    // The total leaves the felt and lands on the opponent, and everything it does happens as it lands.
    after(delay, () => {
      sfx.strike();
      changeCasting(() => ({ phase: 'strike' }));
      setImpactDamage(dealt);
      setImpactRest(record ? 2.2 : rest);
      setImpactElement(leadingElement(cards.filter((c) => score.scoringIds.includes(c.id))));
    });
    delay += STRIKE_FLIGHT_MS;
    after(delay, () => {
      haptic.hit(dealt / currentEnemy.maxHp, isLethal);
      sfx.enemyHit({
        weight: dealt / currentEnemy.maxHp,
        lethal: isLethal,
        over: overkill(dealt, currentEnemy),
        armored: stopped === 'Armored' || held,
        broke,
        weakness: score.elementalMult > 1,
        resisted: score.elementalMult < 1,
      });
      // What the hit did is said as it lands, never on the way.
      setImpactTag(stopped);
      setShownHp(hpAfter);
      setDamageFlashKey((k) => k + 1);
      setVanquished(isLethal);
    });
    if (record) {
      after(delay + RECORD_MS, () => {
        sfx.record();
        haptic.hit(0.4, false);
        setImpactRecord(true);
        hopCards(score.scoringIds);
      });
      after(delay + RECORD_MS + 320, () => changeCasting(() => ({ honored: false, folding: true })));
    }
    if (isLethal && !prefersReducedMotion()) {
      const { isBoss } = currentEnemy;
      after(delay + breaksAt(isBoss), () => sfx.crumble(isBoss));
    }
    // Swallow Tattoo only ever grows as a fight ends, so it says so then, as the opponent falls.
    const mark = run.relics.find((r) => r.id === 'wager-coin');
    if (mark && settled.phase !== 'victory' && (play.run.runStats.finalPlayWins ?? 0) > (run.runStats.finalPlayWins ?? 0)) {
      const badge = curioStanding(play.run, mark)?.match(/×[\d.]+/)?.[0] ?? '';
      after(delay + 260, () => {
        sfx.curioFlare(0);
        setRelicFlare({ relicId: mark.id, badge, kind: 'xmult', key: performance.now() });
      });
    }
    if (settled.phase !== 'victory' && buriedBy(run, play.run)) {
      after(delay + 420, () => {
        sfx.curioFlare(0);
        setRelicFlare({ relicId: 'bone-garden', badge: 'Fossil', kind: 'deed', key: performance.now() });
      });
    }
    // A beaten boss closes an act, and a boss phase break flips the card over before the hand returns.
    const hold =
      isLethal && currentEnemy.isBoss
        ? 700
        : broke && currentEnemy.isBoss
          ? 560
        // He lies there long enough to look beaten.
        : acted === 'rise'
          ? 800
          : broke
            ? Math.max(0, 430 / speedScale - 860)
            : 0;
    after(delay + 480 * rest + hold + honor, () => {
      changeCasting(() => ({ phase: 'sweep' }));
      if (reply) {
        if (acted) sfx.enemyDeed(acted);
        else if (foiled) sfx.undone(foiled);
        if (healed > 0) sfx.enemyHeal();
        setShownHp(hpAfter + healed);
        setAnswer(reply);
      }
    });
    // Once the opponent has fallen, or the last play has failed, the table clears for what comes next.
    const paysHere = isLethal && payout !== null && settled.phase !== 'victory' && !prefersReducedMotion();
    // The gold falls out of what is left of it, so its going is seen first.
    const payAfter = breaksAt(currentEnemy.isBoss) + (currentEnemy.isBoss ? 560 : 360);
    if (paysHere) after(delay + payAfter, () => { payday(payout!, pace); markPaid(payout!); });
    const settleAt = Math.max(delay + (isLethal ? 1150 : 860 * rest) + hold + honor, paysHere ? delay + payAfter + PAYDAY_MS : 0);
    if (broke && !isLethal && settled.discardsLeft > run.discardsLeft) after(settleAt - DISCARD_MS, () => sendDiscard(pace()));
    if (settled.phase !== 'playing') after(settleAt - LEAVE_MS, () => setLeaving(true));
    after(settleAt, () => {
      void nextArtReady.then(() => {
        if (runGenRef.current !== gen) return;
        const show = () => {
          const impactLeft = isLethal ? null : dealt;
          const tagLeft = isLethal ? null : stopped;
          settle();
          setLeaving(false);
          onClearTableControls();
          // An ending makes its own sounds, as its word lands.
          if (settled.phase === 'victory' || settled.phase === 'defeat') sfx.endHush();
          else if (!isLethal) {
            sfx.cardBookendUnfold(speedScale);
            if (!prefersReducedMotion()) sfx.approach(settled.turnsLeft === 1);
          } else if (settled.event) sfx.pageTurn();
          const opened = settled.unlocks
            .slice(run.unlocks.length)
            .find((u) => u.kind === 'mechanic' && (u.id === 'apothecary' || u.id === 'tomes'));
          const newShelf = (opened?.id as NewShelf | undefined) ?? null;
          onFightSettled({ settled, payout, newShelf });
          setImpactDamage(impactLeft);
          setImpactTag(tagLeft);
          setAnswer(reply);
          const now = (c: ArcanaCard) => settled.hand.find((h) => h.id === c.id) ?? c;
          if (bore) after(acted ? 260 : 0, () => sfx.bossTrait(currentEnemy.traits[0]));
          if (burned) {
            // What burned is seen to burn, in its place in the hand, before the hand closes over the gap.
            const ash = hand.filter((c) => !cards.includes(c) && !settled.hand.some((h) => h.id === c.id));
            if (ash.length) {
              const kept = hand.filter((c) => ash.includes(c) || settled.hand.some((h) => h.id === c.id));
              setReagentAct({
                hand: arrange([...kept, ...settled.hand.filter((c) => !kept.some((k) => k.id === c.id))]),
                fx: Object.fromEntries(ash.map((c) => [c.id, { kind: 'burn' as const, before: c }])),
              });
              after(FX_MS, () => setReagentAct(null));
            }
          }
          if (acted && LOSES.includes(acted)) {
            // The blade, the stone or the shadow is seen to reach its card before it goes.
            const gone = hand.filter((c) => !cards.includes(c) && !settled.hand.some((h) => h.id === c.id));
            const kept = hand.filter((c) => !cards.includes(c));
            const kind = acted === 'saw' ? 'saw' as const : acted === 'offer' ? 'stoned' as const : 'taken' as const;
            if (gone.length) {
              setReagentAct({
                hand: arrange([...kept.map(now), ...settled.hand.filter((c) => !kept.some((k) => k.id === c.id || ((kind === 'saw' || kind === 'stoned') && k.uid === c.uid)))]),
                fx: Object.fromEntries(gone.map((c) => [c.id, { kind, before: c }])),
              });
              after(DEED_MS, () => setReagentAct(null));
            }
          }
          const nextLanding: Record<string, CardFx> = {};
          const gilt = turnedBy(settled, [...hand, ...run.drawPile, ...(run.discardPile ?? [])]);
          if (gilt) {
            nextLanding[gilt.card.id] = { kind: 'treat', before: { ...gilt.card, treatment: undefined }, lands: true };
          }
          // Overgrowth Idol's Nature is seen to reach its card once the hand is back.
          const wild = settled.hand.find((c) => c.id === score.overgrown);
          const tame = wild && hand.find((c) => c.id === wild.id);
          if (tame && faceKey(tame) !== faceKey(wild)) {
            const caught: RelicFlare = { relicId: 'thornwood-idol', badge: ELEMENTS.nature.name, kind: 'deed', key: performance.now() };
            nextLanding[wild.id] = { kind: 'infuse', before: tame, lands: true };
            after(LAND_MS, () => {
              sfx.reagentApply({ kind: 'infuse', element: 'nature' });
              setRelicFlare(caught);
            });
            after(LAND_MS + FX_MS, () => {
              setRelicFlare((now) => (now === caught ? null : now));
            });
          }
          if (bore || acted === 'brand' || acted === 'spores' || acted === 'gnaw' || acted === 'stain' || acted === 'bloom') {
            const before = [...hand, ...run.drawPile, ...(run.discardPile ?? [])];
            for (const c of settled.hand) {
              const was = before.find((b) => b.id === c.id);
              if (was && faceKey(was) !== faceKey(c)) nextLanding[c.id] = { kind: 'infuse', before: was, lands: true };
            }
          }
          if (Object.keys(nextLanding).length) {
            setLanding(nextLanding);
            after(LAND_MS + FX_MS, () => setLanding(null));
          }
          after(40, () => {
            setImpactDamage(null);
            setImpactTag(null);
            setImpactRecord(false);
            setImpactElement(null);
          });
          after(520, () => setAnswer(null));
        };
        // Another screen can take more than one frame to build. The table has cleared by then, and its cloth keeps moving.
        if (settled.phase === 'playing') show();
        else startTransition(show);
      });
    });
  };

  const discard = () => {
    if (!run || isBusy || applying !== null) return;
    const stuck = boundIds(run);
    const move = discardCards(run, selectedIds);
    if (move.run === run) return;
    clearFeedback();
    const settled = commit(move);
    const nextArtReady = ensureImages(runAssets(settled));
    const gen = runGenRef.current;
    haptic.press();
    // Glazier's Kiln fires its card before the discard leaves, so the player sees which one and what it became.
    const wasPlain = (uid: string) => run.template.some((c) => c.uid === uid && !c.treatment);
    const fired = settled.template.find((c) => c.treatment === 'crystal' && wasPlain(c.uid));
    const before = fired && hand.find((c) => c.uid === fired.uid);
    if (before) {
      const glass = hand.map((c) => (c === before ? { ...c, treatment: 'crystal' as const } : c));
      setReagentAct({ hand: glass, fx: { [before.id]: { kind: 'treat', before } } });
      sfx.glass();
      setRelicFlare({ relicId: 'glaziers-kiln', badge: 'Crystal', kind: 'deed', key: performance.now() });
      after(FX_MS, () => {
        setRelicFlare(null);
        setReagentAct({ hand: glass, fx: {} });
        leave();
      });
    } else leave();

    function leave() {
      if (!run) return;
      const gone = selectedIds.length;
      sfx.discard(gone, speedScale);
      for (let i = 1; i < gone; i++) after(i * DISCARD_STEP_MS, () => haptic.tick(false));
      if (settled.gold > run.gold) sfx.coin();
      const signal = settled.turnsLeft > run.turnsLeft ? ['clockwork-key', '+1 Play']
        : settled.pressed && !run.pressed ? ['herbarium', REAGENTS[at(settled.satchel, settled.satchel.length - 1)].name]
        : buriedBy(run, settled) ? ['bone-garden', 'Fossil']
        : settled.template.length < run.template.length ? ['carving-knife', 'Cut']
        : settled.lingering && run.hushed !== 'lingering-censer' && run.relics.some(r => r.id === 'lingering-censer')
          ? ['lingering-censer', ELEMENTS[settled.lingering].name]
          : settled.discarded - run.discarded === 5 && run.hushed !== 'winnowing-fan' && run.relics.some(r => r.id === 'winnowing-fan') &&
              settled.hand.length > Math.max(run.hand.length, fightRulesOf(settled).handSize)
            ? ['winnowing-fan', '+1']
            : settled.gold - run.gold > run.hand.filter((c) => selectedIds.includes(c.id) && c.pin === 'copper').length * COPPER_GOLD ? ['minting-die', `+$${CARP_GOLD}`] : null;
      if (signal) {
        const caught: RelicFlare = { relicId: signal[0]!, badge: signal[1]!, kind: signal[0] === 'minting-die' ? 'gold' : 'deed', key: performance.now() };
        sfx.curioFlare(0);
        setRelicFlare(caught);
        after(900, () => setRelicFlare((now) => (now === caught ? null : now)));
      }
      setEarned(settled.gold - run.gold);
      // Whatever the opponent takes over a discard leaves along with the rest.
      const taken = run.hand.filter((c) => !selectedIds.includes(c.id) && !settled.hand.some((h) => h.id === c.id)).map((c) => c.id);
      if (run.threat && taken.length) {
        const strike = { healed: 0, deed: run.threat, key: performance.now() };
        sfx.enemyDeed(run.threat);
        setAnswer(strike);
        after(1300, () => setAnswer((now) => (now === strike ? null : now)));
      } else if (settled.steps !== run.steps) sfx.enemyDeed('creep');
      else if (run.under) after(340, () => sfx.enemyDeed('burrow'));
      else if (settled.fed && !run.fed && run.threat === 'offer') after(300, () => sfx.undone('offer'));
      else if (run.threat === 'fetch' || (settled.fed && !run.fed && run.threat) || (run.threat === 'stoke' && (settled.doused || settled.ailing !== run.ailing))) {
        const deed = run.threat;
        const out = Boolean(settled.doused || settled.fed);
        const reply = { healed: settled.enemyHp - run.enemyHp, deed, undone: out, key: performance.now() };
        // It answers once the cards have reached it.
        after(300, () => {
          if (out) sfx.undone(deed);
          else sfx.enemyDeed(deed);
          setAnswer(reply);
        });
        after(1500, () => setAnswer((now) => (now === reply ? null : now)));
      }
      setDiscardingIds([...selectedIds.filter((id) => !run.rooted?.includes(id) && !stuck.includes(id)), ...taken]);
      onClearSelection();
      after(340 + (gone - 1) * DISCARD_STEP_MS, () => {
        void nextArtReady.then(() => {
          if (runGenRef.current !== gen) return;
          sfx.refill(settled.hand.filter((c) => !run.hand.some((h) => h.id === c.id)).length, speedScale);
          setDiscardingIds([]);
          setReagentAct(null);
          setEarned(0);
          onRefilled(settled);
          showRun(settled);
        });
      });
    }
  };

  const applyReagent = () => {
    const ids = selectedIds;
    if (!run || applying === null || isBusy) return;
    const reagentId = run.satchel[applying];
    if (!reagentId) return;
    const { effect } = REAGENTS[reagentId];
    const { kind } = effect;
    const move = applyFromSatchel(run, applying, ids);
    if (move.run === run) return;
    const settled = commit(move);
    const nextArtReady = ensureImages(runAssets(settled));
    const gen = runGenRef.current;
    haptic.press();
    const changed = new Map(settled.hand.map((c) => [c.id, c]));
    const chosen = hand.filter((c) => ids.includes(c.id));
    const affected = kind === 'burn' ? chosen.filter((c) => !changed.has(c.id)) : chosen;
    if (buriedBy(run, settled)) {
      const caught: RelicFlare = { relicId: 'bone-garden', badge: 'Fossil', kind: 'deed', key: performance.now() };
      setRelicFlare(caught);
      after(900, () => setRelicFlare((now) => (now === caught ? null : now)));
    }
    // A burned card goes and a copied one splits, each in its own way. Any other already looks as it will, so the reagent
    // is carried to it and it comes down as that, with the sound.
    const given = kind === 'burn' || kind === 'copy' ? [] : kind === 'distil' ? affected.filter((c) => c.id === ids[0]) : affected;
    const reaches = given.map((_, i) => (prefersReducedMotion() ? 0 : GIVEN.first + i * GIVEN.apart));
    restoreJar();
    const showJar = tipOver(
      document.querySelector<HTMLElement>('.satchel-slot.is-active .reagent-art'),
      given.flatMap((c) => document.querySelector(`.card-fan [data-card="${c.id}"]`) ?? []),
      reaches.map((ms) => ms * speedScale),
    );
    showJarRef.current = showJar;
    if (given.length) sfx.goods(true);
    setReagentAct({
      hand: hand.map((c) => changed.get(c.id) ?? c),
      fx: Object.fromEntries(
        affected.map((c) => [
          c.id,
          { kind: kind === 'distil' && c.id !== ids[0] ? 'source' : kind, before: c, given: given.includes(c) ? 'waits' : undefined },
        ])
      ),
    });
    onClearApplying();
    onClearSelection();
    given.forEach((c, i) => after(reaches[i]!, () => {
      sfx.reagentLands(effect, i);
      if (i) haptic.tick(true);
      else haptic.hit(0.2, false);
      setReagentAct((act) => act && { ...act, fx: { ...act.fx, [c.id]: { ...act.fx[c.id]!, given: 'lands' } } });
    }));
    if (!given.length) sfx.reagentApply(effect);
    after(given.length ? reaches.at(-1)! + GIVEN.settle : FX_MS, () => {
      void nextArtReady.then(() => {
        // The slot is shown again once the used one has left it, in case another of the same kind takes its place.
        showJarTimerRef.current = window.setTimeout(restoreJar, 100);
        if (runGenRef.current !== gen) return;
        setReagentAct(null);
        showRun(settled);
      });
    });
  };

  return {
    openFight,
    hand,
    landing,
    selectedCards,
    casting,
    animScore,
    relicFlare,
    discardingIds,
    reagentAct,
    shownHp,
    impactDamage,
    impactRest,
    impactTag,
    impactRecord,
    impactElement,
    damageFlashKey,
    vanquished,
    answer,
    earned,
    hurried,
    isBusy,
    isClearing,
    affinitiesOf,
    settle,
    clearTimers,
    hurry,
    playHand,
    discard,
    applyReagent,
  };
}
