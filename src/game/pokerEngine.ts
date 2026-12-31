import { at, names } from './list.ts';
import { FINISHES } from './finishes.ts';
import { BRACED } from './threats.ts';
import { CRYSTAL_X, elementsOf, ETCHED_POWER, GILDED_GOLD, hasElement, isEveryElement, RUNED_MULT, TALISMAN_X, treatmentEffects } from './treatments.ts';
import { HEATED_X, hasTrait, isCardSuppressed, isFaceCard, scoringCardPower } from './traits.ts';
import type {
  ArcanaCard,
  CardRank,
  CardStep,
  ElementType,
  Enemy,
  HandKind,
  Relic,
  RelicEffectResult,
  RelicTriggerLog,
  ScoreBreakdown,
  ScoringContext,
} from './types.ts';

interface PokerHandDef {
  key: HandKind;
  name: string;
  basePower: number;
  baseMult: number;
  levelPower: number;
  levelMult: number;
}

export const POKER_HAND_DEFS: Record<HandKind, PokerHandDef> = {
  flush_five: {
    key: 'flush_five',
    name: 'Flush Five',
    basePower: 110,
    baseMult: 18,
    levelPower: 32,
    levelMult: 5,
  },
  flush_house: {
    key: 'flush_house',
    name: 'Flush House',
    basePower: 95,
    baseMult: 16,
    levelPower: 28,
    levelMult: 4,
  },
  five_of_a_kind: {
    key: 'five_of_a_kind',
    name: 'Five of a Kind',
    basePower: 80,
    baseMult: 14,
    levelPower: 24,
    levelMult: 4,
  },
  straight_flush: {
    key: 'straight_flush',
    name: 'Straight Flush',
    basePower: 70,
    baseMult: 11,
    levelPower: 24,
    levelMult: 4,
  },
  four_of_a_kind: {
    key: 'four_of_a_kind',
    name: 'Four of a Kind',
    basePower: 45,
    baseMult: 9,
    levelPower: 20,
    levelMult: 3,
  },
  full_house: {
    key: 'full_house',
    name: 'Full House',
    basePower: 32,
    baseMult: 6,
    levelPower: 16,
    levelMult: 3,
  },
  flush: {
    key: 'flush',
    name: 'Flush',
    basePower: 28,
    baseMult: 5,
    levelPower: 14,
    levelMult: 3,
  },
  straight: {
    key: 'straight',
    name: 'Straight',
    basePower: 26,
    baseMult: 5,
    levelPower: 16,
    levelMult: 3,
  },
  three_of_a_kind: {
    key: 'three_of_a_kind',
    name: 'Three of a Kind',
    basePower: 20,
    baseMult: 4,
    levelPower: 13,
    levelMult: 2,
  },
  two_pair: {
    key: 'two_pair',
    name: 'Two Pair',
    basePower: 10,
    baseMult: 2,
    levelPower: 10,
    levelMult: 1,
  },
  pair: {
    key: 'pair',
    name: 'Pair',
    basePower: 5,
    baseMult: 2,
    levelPower: 7,
    levelMult: 1,
  },
  high_card: {
    key: 'high_card',
    name: 'High Card',
    basePower: 3,
    baseMult: 1,
    levelPower: 5,
    levelMult: 1,
  },
};

export const POKER_HAND_ORDER: HandKind[] = [
  'straight_flush',
  'four_of_a_kind',
  'full_house',
  'flush',
  'straight',
  'three_of_a_kind',
  'two_pair',
  'pair',
  'high_card',
];

/** Secret hands, which join the Guide once played in a run. */
export const SECRET_HAND_ORDER: HandKind[] = ['flush_five', 'flush_house'];
/** What such a hand is called until it has been played once. */
export const UNNAMED_HAND = 'Secret hand';

type HandCounts = Partial<Record<HandKind, number>>;

/** The hand whose level this one uses. A secret hand is an ordinary one in a single element, so what was studied carries over. */
export const levelHand = (kind: HandKind): HandKind =>
  kind === 'flush_five' ? 'five_of_a_kind' : kind === 'flush_house' ? 'full_house' : kind;

export const levelOf = (levels: HandCounts, kind: HandKind) => levels[levelHand(kind)] ?? 1;

/** Plays counted by the hand whose level they used. */
export function playsByLevel(hands: HandCounts = {}): HandCounts {
  const counts: HandCounts = {};
  for (const [kind, n] of Object.entries(hands) as [HandKind, number][]) counts[levelHand(kind)] = (counts[levelHand(kind)] ?? 0) + n;
  return counts;
}

/** Levels from a run saved while secret hands had their own. The higher of the two is kept. */
export function sharedLevels(levels: HandCounts): HandCounts {
  const shared: HandCounts = {};
  for (const [kind, level] of Object.entries(levels) as [HandKind, number][]) shared[levelHand(kind)] = Math.max(shared[levelHand(kind)] ?? 1, level);
  return shared;
}

/** The hands a level raises, by name. A secret one is named only once it has been played. */
export const raisedNames = (kind: HandKind, hands: HandCounts = {}): string[] =>
  [kind, ...SECRET_HAND_ORDER.filter((k) => k !== kind && levelHand(k) === kind && (hands[k] ?? 0) > 0)].map((k) => POKER_HAND_DEFS[k].name);

/** All standard playable hands in ranking order, including Five of a Kind (made via deck shaping). */
export const GUIDE_HAND_ORDER: HandKind[] = ['five_of_a_kind', ...POKER_HAND_ORDER];

export function getRankShort(rank: CardRank): string {
  switch (rank) {
    case 11:
      return 'J';
    case 12:
      return 'Q';
    case 13:
      return 'K';
    case 14:
      return 'A';
    default:
      return String(rank);
  }
}

export function getRankFull(rank: CardRank): string {
  switch (rank) {
    case 11:
      return 'Jack';
    case 12:
      return 'Queen';
    case 13:
      return 'King';
    case 14:
      return 'Ace';
    default:
      return String(rank);
  }
}

/** What a hand starts from at a level, before its cards and the opponent's traits. */
export function handAtLevel(kind: HandKind, level: number, multScale = 1): { power: number; mult: number } {
  const def = POKER_HAND_DEFS[kind];
  return {
    power: def.basePower + (level - 1) * def.levelPower,
    mult: Math.ceil((def.baseMult + (level - 1) * def.levelMult) * multScale),
  };
}

interface HandOptions {
  /** Four-Pointed Star: Flushes and Straights need only 4 cards. */
  shortHands?: boolean;
  pairedSuits?: boolean;
  wildArcane?: boolean;
  /** Archmage's Portal: an Ace stands in for any rank. */
  wildAces?: boolean;
  skip?: boolean;
  tray?: boolean;
  decree?: boolean;
}

function findFlushGroups(cards: ArcanaCard[], minLen: number, opts: HandOptions): ArcanaCard[][] {
  if (cards.length < minLen) return [];
  const wild = (c: ArcanaCard) => isEveryElement(c) || (opts.wildArcane && hasElement(c) && c.element === 'arcane');
  const chimeras = cards.filter(wild);
  const buckets = new Map<string, ArcanaCard[]>();
  for (const c of cards) {
    if (wild(c) || c.pale) continue;
    const key = opts.pairedSuits && c.element === 'frost' ? 'fire' : c.element;
    const list = buckets.get(key) ?? [];
    list.push(c);
    buckets.set(key, list);
  }
  if (buckets.size === 0) return chimeras.length >= minLen ? [chimeras] : [];
  const groups: ArcanaCard[][] = [];
  for (const list of buckets.values()) {
    if (list.length + chimeras.length >= minLen) {
      groups.push([...list, ...chimeras]);
    }
  }
  return groups.sort((a, b) => b.length - a.length);
}

/** Prefer the highest natural straight, then Ace-low, before applying Curios. */
function straightRanks(length: number) {
  const lines: number[][] = [];
  for (let high = 14; high > length; high--) {
    lines.push(Array.from({ length }, (_, i) => high - i));
  }
  lines.push([14, ...Array.from({ length: length - 1 }, (_, i) => i + 2)]);
  return lines;
}

const longStraights = straightRanks(5);
const shortStraights = straightRanks(4);

function groupByRank(cards: ArcanaCard[]) {
  const byRank = new Map<number, ArcanaCard[]>();
  for (const card of cards) {
    const group = byRank.get(card.rank);
    if (group) group.push(card);
    else byRank.set(card.rank, [card]);
  }
  return byRank;
}

/** Most cards a Straight could take from these: one of each rank, and every Ace while they stand in for others. */
const straightSize = (byRank: Map<number, ArcanaCard[]>, opts: HandOptions) =>
  byRank.size + (opts.wildAces ? Math.max(0, (byRank.get(14)?.length ?? 0) - 1) : 0);

function findStraightCards(byRank: Map<number, ArcanaCard[]>, minLen: number, opts: HandOptions): ArcanaCard[] | null {
  for (let len = Math.min(5, straightSize(byRank, opts)); len >= minLen; len--) {
    for (const ranks of len === 5 ? longStraights : shortStraights) {
      if (ranks.every(rank => byRank.has(rank))) return ranks.map(rank => byRank.get(rank)![0]!);
    }
    if (!opts.skip && !opts.wildAces) continue;
    // Walk down from an actual card, highest first. An Ace may end a low Straight, and through the Portal fill any gap.
    const aces = byRank.get(14) ?? [];
    for (const high of [...byRank.keys()].sort((a, b) => b - a)) {
      if (opts.wildAces && high === 14) continue;
      const line: ArcanaCard[] = [];
      const wild = opts.wildAces ? [...aces] : [];
      let skipped = false;
      for (let rank = high; rank >= 1; rank--) {
        const card = (rank === 1 ? (opts.wildAces ? undefined : byRank.get(14)) : byRank.get(rank))?.[0] ?? wild.pop();
        if (!card) {
          if (!opts.skip || skipped || rank === 1) break;
          skipped = true;
        } else {
          line.push(card);
          if (line.length === len) return line;
        }
      }
      // Aces left over go above the highest card.
      if (wild.length && line.length + Math.min(wild.length, 14 - high) >= len) return [...wild.slice(0, len - line.length), ...line];
    }
  }
  return null;
}

function detectPokerHand(played: ArcanaCard[], opts: HandOptions = {}): {
  kind: HandKind;
  scoringCards: ArcanaCard[];
  /** Royal Decree brought in a Face card the hand itself left out. */
  decreed: boolean;
} {
  // Fossils have no rank or element, so they never help form a hand, but they score with any.
  const fossils = played.filter((c) => c.treatment === 'fossil');
  const { kind, scoringCards } = detectHand(played.filter((c) => c.treatment !== 'fossil'), opts);
  if (opts.tray && kind === 'pair') return { kind, scoringCards: played, decreed: false };
  const extra = opts.decree ? played.filter((c) => isFaceCard(c) && !scoringCards.includes(c)) : [];
  return { kind, scoringCards: [...scoringCards, ...fossils, ...extra], decreed: extra.length > 0 };
}

function detectHand(cards: ArcanaCard[], opts: HandOptions = {}): {
  kind: HandKind;
  scoringCards: ArcanaCard[];
} {
  if (cards.length === 0) {
    return { kind: 'high_card', scoringCards: [] };
  }

  const byRank = groupByRank(cards);
  const groups = Array.from(byRank.values()).sort(
    (a, b) => b.length - a.length || at(b, 0).rank - at(a, 0).rank
  );

  const minLen = opts.shortHands ? 4 : 5;
  const flushGroups = findFlushGroups(cards, minLen, opts);
  const flushCards = flushGroups[0] ?? null;
  let straightFlushCards: ArcanaCard[] | null = null;
  if (straightSize(byRank, opts) >= minLen) {
    for (const group of flushGroups) {
      const hit = findStraightCards(groupByRank(group), minLen, opts);
      if (hit && (!straightFlushCards || hit.length > straightFlushCards.length)) {
        straightFlushCards = hit;
      }
    }
  }

  const largest = at(groups, 0);
  const second = groups[1];
  if (largest.length >= 5) {
    const isFlush = flushGroups.some((g) => largest.every((c) => g.includes(c)));
    return { kind: isFlush ? 'flush_five' : 'five_of_a_kind', scoringCards: largest };
  }
  if (straightFlushCards) return { kind: 'straight_flush', scoringCards: straightFlushCards };
  if (largest.length === 4) return { kind: 'four_of_a_kind', scoringCards: largest };
  if (largest.length === 3 && second?.length === 2) {
    const house = [...largest, ...second];
    const isFlush = flushGroups.some((g) => house.every((c) => g.includes(c)));
    return { kind: isFlush ? 'flush_house' : 'full_house', scoringCards: house };
  }
  if (flushCards) return { kind: 'flush', scoringCards: flushCards };
  const straightCards = straightSize(byRank, opts) >= minLen ? findStraightCards(byRank, minLen, opts) : null;
  if (straightCards) return { kind: 'straight', scoringCards: straightCards };
  if (largest.length === 3) return { kind: 'three_of_a_kind', scoringCards: largest };
  if (largest.length === 2 && second?.length === 2) {
    return { kind: 'two_pair', scoringCards: [...largest, ...second] };
  }
  if (largest.length === 2) return { kind: 'pair', scoringCards: largest };

  // With no pairs, the first group holds just the highest card.
  return { kind: 'high_card', scoringCards: largest };
}

export function scoringTarget(relics: Relic[], index: number, hushed?: string | readonly string[]) {
  const source = at(relics, index);
  const target = source.id === 'mirror-frame' ? relics[index + 1] : source;
  if (names(hushed, source.id) || !target || names(hushed, target.id)) return;
  return target.evaluate || target.retrigger ? target : undefined;
}

/** The leftmost card of a play, seen through a Prismatic Lens. Stone has no element to split. */
export function throughLens(cards: ArcanaCard[], relics: Relic[], hushed?: string | readonly string[]): ArcanaCard[] {
  if (names(hushed, 'prismatic-lens') || !relics.some((r) => r.id === 'prismatic-lens')) return cards;
  return cards.map((c, i) => (i === 0 && hasLight(c) ? { ...c, lensed: true } : c));
}
const hasLight = (c: ArcanaCard) => c.treatment !== 'fossil' && c.treatment !== 'chimera';

export function evaluatePokerScore(params: {
  selectedCards: ArcanaCard[];
  /** Cards staying in hand, for Talismans. */
  heldCards?: ArcanaCard[];
  relics: Relic[];
  patternLevels: Partial<Record<HandKind, number>>;
  enemy: Enemy;
  discardsLeft: number;
  turnsLeft: number;
  gold: number;
  /** Iron Deck: base Mult ×1.5, rounded up. */
  multScale?: number;
  /** Fifth Omen: resisted cards subtract twice as much. */
  bitterResistance?: boolean;
  playsTotal?: number;
  deckSize?: number;
  lastHand?: HandKind;
  handStreak?: number;
  fightHands?: HandKind[];
  previousHand?: HandKind;
  discardedFaces?: number;
  weakHits?: number;
  natureScored?: number;
  resistedScored?: number;
  shatters?: number;
  lingering?: ElementType;
  reagentsUsed?: number;
  finalPlayWins?: number;
  treatmentsAbsorbed?: number;
  runHands?: Partial<Record<HandKind, number>>;
  /** The opponent braced itself against this hand. */
  braced?: boolean;
  /** A Curio the opponent silenced for this hand. */
  hushed?: string | readonly string[];
  /** A Curio the opponent heated. Setting it off strengthens this hand. */
  heated?: string;
}): ScoreBreakdown | null {
  const { relics, patternLevels, enemy, discardsLeft, turnsLeft, gold } = params;
  const selectedCards = throughLens(params.selectedCards, relics, params.hushed);
  const multScale = params.multScale ?? 1;
  if (selectedCards.length === 0) return null;

  let activeRelics: Set<string> | null = null;
  if (relics.length > 0) {
    activeRelics = new Set();
    for (const r of relics) {
      if (!names(params.hushed, r.id)) activeRelics.add(r.id);
    }
  }
  const owns = (id: string) => activeRelics !== null && activeRelics.has(id);
  const { kind, scoringCards: detected, decreed } = detectPokerHand(selectedCards, {
    shortHands: owns('four-pointed-star'),
    pairedSuits: owns('twin-prism'),
    tray: owns('gilded-tray'),
    decree: owns('sovereign-crown'),
    wildArcane: owns('astral-astrolabe'),
    skip: owns('unbroken-seal'),
    wildAces: owns('dragonscale-brooch'),
  });
  const def = POKER_HAND_DEFS[kind];
  const level = levelOf(patternLevels, kind);

  const { power: basePower, mult: rawBaseMult } = handAtLevel(kind, level, multScale);
  const baseMult = Math.max(1, rawBaseMult - (hasTrait(enemy, 'austere') ? 1 : 0));

  // Cards score left to right in the player's hand order, so dragging cards controls sequencing.
  let cardMult = baseMult;
  const scoring = new Set(detected.map((c) => c.id));
  const sleeve = owns('gamblers-sleeve') && selectedCards.length === 1 && selectedCards[0]?.treatment !== 'fossil';
  const inOrder = selectedCards.filter((c) => scoring.has(c.id));
  const scoringCards = sleeve ? inOrder.map((c) => ({ ...c, rank: 14 as const })) : inOrder;
  const { gildedGold } = treatmentEffects(relics, params.hushed);
  const scoringCurios = new Set<string>();
  if (sleeve) scoringCurios.add('gamblers-sleeve');
  if (owns('gilded-tray') && kind === 'pair' && selectedCards.filter(c => c.treatment !== 'fossil').length > 2) scoringCurios.add('gilded-tray');
  if (decreed) scoringCurios.add('sovereign-crown');
  if (scoringCards.some((c) => c.lensed)) scoringCurios.add('prismatic-lens');
  const targets = relics.map((_, i) => scoringTarget(relics, i, params.hushed));
  const retriggers = relics.flatMap(({ id }, i) => {
    const effect = targets[i]?.retrigger;
    return effect ? [{ id, effect }] : [];
  });
  let remaining = params.deckSize ?? Infinity;
  let shattered = 0;
  let goldEarned = 0;
  const basePowers = scoringCards.map((c) => {
    const suppressed = isCardSuppressed(c, enemy);
    return scoringCardPower(c, enemy) + (!suppressed && c.treatment === 'etched' ? ETCHED_POWER : 0);
  });
  const mimicMax = owns('mimics-tooth') && basePowers.length > 1 ? Math.max(...basePowers) : null;
  const cardSteps: CardStep[] = scoringCards.flatMap((c, cardIdx) => {
    const suppressed = isCardSuppressed(c, enemy);
    const ownPower = at(basePowers, cardIdx);
    const power = !suppressed && mimicMax !== null ? mimicMax : ownPower;
    if (power > ownPower) scoringCurios.add('mimics-tooth');
    const step: CardStep = {
      id: c.id,
      power,
      addMult: !suppressed && c.treatment === 'runed' ? RUNED_MULT : 0,
      xMult: !suppressed && c.treatment === 'crystal' ? CRYSTAL_X : 1,
      gold: !suppressed && c.treatment === 'gilded' ? gildedGold : 0,
      treatment: suppressed ? undefined : c.treatment,
    };
    if (step.gold > GILDED_GOLD) scoringCurios.add('assayers-scale');
    const isFace = isFaceCard(c);
    const echoes = retriggers.filter(({ effect }) =>
      (effect === 'even' && cardIdx % 2 === 1) || (effect === 'face' && isFace) ||
      (effect === 'fossil' && c.treatment === 'fossil') ||
      (effect === 'matching' && cardIdx > 0 && c.treatment !== 'fossil' &&
        scoringCards[0]?.treatment !== 'fossil' && c.rank === scoringCards[0]?.rank)
    );
    // Resolve the card and its pin first. A shattered card can't be retriggered.
    const intrinsic = c.pin === 'brass' ? 2 : 1;
    const steps: CardStep[] = [];
    let cracked = c.cracked;
    for (let i = 0; i < intrinsic + echoes.length; i++) {
      if (i >= intrinsic) scoringCurios.add(at(echoes, i - intrinsic).id);
      let crystal: CardStep['crystal'];
      if (step.treatment === 'crystal') {
        if (!cracked) crystal = 'crack';
        else if (remaining > 1) {
          crystal = 'shatter';
          remaining--;
          shattered++;
        }
        cracked = true;
      }
      steps.push({ ...step, crystal });
      goldEarned += step.gold;
      cardMult = Math.round((cardMult + step.addMult) * step.xMult * 100) / 100;
      if (crystal === 'shatter') break;
    }
    return steps;
  });
  // Stripping a treatment triggers Heat even before the first multiplier is earned.
  const absorbedUids = owns('siphon-vial') ? scoringCards
    .filter(c => c.treatment && !cardSteps.some(s => s.id === c.id && s.crystal === 'shatter'))
    .map(c => c.uid) : undefined;
  if (absorbedUids?.length) scoringCurios.add('siphon-vial');
  const cardPower = cardSteps.reduce((sum, s) => sum + s.power, 0);

  const heldTalismanCards = (params.heldCards ?? []).filter((c) => c.treatment === 'talisman');
  const heldSteps: CardStep[] = heldTalismanCards.flatMap((c) => {
    if (isCardSuppressed(c, enemy)) return [];
    cardMult = Math.round(cardMult * TALISMAN_X * 100) / 100;
    return [{ id: c.id, power: 0, addMult: 0, xMult: TALISMAN_X, gold: 0, treatment: c.treatment, held: true }];
  });

  // A Chimera strikes whatever the enemy is weak to, and nothing it resists.
  const { elements: scoringElements, chimeras } = elementsOf(scoringCards);
  const invertResistance = owns('ward-breaker');
  let plainWeak = 0;
  let plainResist = 0;
  let plainNature = 0;
  for (const e of scoringElements) {
    if (e === enemy.weakness) plainWeak++;
    if (e === enemy.resistance) plainResist++;
    if (e === 'nature') plainNature++;
  }
  const effectiveWeak = (invertResistance ? plainWeak + plainResist : plainWeak) + chimeras;
  const effectiveResist = invertResistance ? 0 : plainResist;
  const resistStep = params.bitterResistance ? 0.5 : 0.25;
  const elementalMult = Math.max(
    params.bitterResistance ? 0.25 : 0.5,
    Math.round((1 + effectiveWeak * 0.25 - effectiveResist * resistStep) * 100) / 100
  );
  const hitWeakness = effectiveWeak > 0;
  const hitResistance = effectiveResist > 0;
  if (invertResistance && plainResist > 0) scoringCurios.add('ward-breaker');

  const isWeakCard = (card: ArcanaCard) =>
    isEveryElement(card) || (hasElement(card) && (card.element === enemy.weakness || (invertResistance && card.element === enemy.resistance)));
  const weakHits = effectiveWeak;
  const natureHits = plainNature + chimeras;
  if (weakHits && owns('hunters-ledger')) {
    scoringCurios.add('hunters-ledger');
    goldEarned += weakHits;
    for (const card of scoringCards) {
      if (!isWeakCard(card)) continue;
      const step = cardSteps.find((s) => s.id === card.id);
      if (step) step.gold++;
    }
  }
  if (owns('minting-die')) {
    const seen = new Set<number>();
    for (const card of scoringCards) {
      if (card.treatment === 'fossil') continue;
      if (seen.has(card.rank)) {
        scoringCurios.add('minting-die');
        goldEarned++;
        const step = cardSteps.find((s) => s.id === card.id);
        if (step) step.gold++;
      } else {
        seen.add(card.rank);
      }
    }
  }

  const scoringRanks = scoringCards.filter((c) => c.treatment !== 'fossil').map((c) => c.rank);
  const firstPlay = params.fightHands ? !params.fightHands.length : turnsLeft === (params.playsTotal ?? 4);
  const ctx: ScoringContext = {
    patternKey: kind,
    scoringElements,
    chimeras,
    scoringRanks,
    firstPlay,
    previousHand: params.previousHand ?? params.fightHands?.at(-1),
    heldMatches: (params.heldCards ?? []).filter((c) => c.treatment !== 'fossil' && scoringRanks.includes(c.rank)).length,
    heldFrost: (params.heldCards ?? []).filter((c) => c.treatment === 'chimera' || (hasElement(c) && c.element === 'frost')).length,
    discardedFaces: params.discardedFaces ?? 0,
    natureScored: (params.natureScored ?? 0) + natureHits,
    resistedScored: (params.resistedScored ?? 0) + effectiveResist,
    lowestHeld: Math.min(...(params.heldCards ?? []).filter((c) => c.treatment !== 'fossil').map((c) => c.rank)),
    weakHits: (params.weakHits ?? 0) + weakHits,
    shattered,
    shatters: (params.shatters ?? 0) + shattered,
    cardsPlayed: selectedCards.length,
    cardsScored: scoringCards.length,
    discardsLeft,
    turnsLeft,
    gold: gold + goldEarned,
    scoringTreated: scoringCards.filter((c) => c.treatment).length,
    scoringPins: scoringCards.filter((c) => c.pin).length,
    lastHand: params.lastHand,
    handStreak: params.handStreak ?? 0,
    lingering: params.lingering,
    reagentsUsed: params.reagentsUsed ?? 0,
    finalPlayWins: params.finalPlayWins ?? 0,
    treatmentsAbsorbed: params.treatmentsAbsorbed ?? 0,
    runHands: params.runHands,
  };

  let totalPower = basePower + cardPower;
  let totalMult = cardMult;
  const relicTriggers: RelicTriggerLog[] = [];

  for (const [i, relic] of relics.entries()) {
    if (names(params.hushed, relic.id)) continue;
    const acted: RelicEffectResult = targets[i]?.evaluate?.(ctx) ?? { triggered: false };
    // A finish is the Curio's own, so a mirror shines even with nothing to copy, and never as the next one does.
    const { addPower = 0, addMult = 0 } = relic.finish ? FINISHES[relic.finish] : {};
    if (!acted.triggered && !addPower && !addMult) continue;
    const power = (acted.addPower ?? 0) + addPower || undefined;
    const mult = (acted.addMult ?? 0) + addMult || undefined;
    const res: RelicEffectResult = {
      ...acted,
      addPower: power,
      addMult: mult,
      badge: acted.xMult ? acted.badge : `+${mult ?? power}`,
    };
    if (res.addPower) totalPower += res.addPower;
    if (res.addMult) totalMult = Math.round((totalMult + res.addMult) * 100) / 100;
    if (res.xMult) totalMult = Math.round(totalMult * res.xMult * 100) / 100;
    scoringCurios.add(relic.id);
    relicTriggers.push({
      relicId: relic.id,
      relicName: relic.name,
      badge: res.badge ?? '',
      kind: res.xMult ? 'xmult' : res.addMult ? 'mult' : 'power',
      addPower: res.addPower,
      addMult: res.addMult,
      xMult: res.xMult,
    });
  }

  // Heat goes on last, whatever the Curio did and wherever it lies.
  const hot = relics.find((r) => r.id === params.heated && scoringCurios.has(r.id));
  if (hot) {
    totalMult = Math.round(totalMult * HEATED_X * 100) / 100;
    relicTriggers.push({ relicId: hot.id, relicName: hot.name, badge: `×${HEATED_X}`, kind: 'xmult', xMult: HEATED_X });
  }

  const ficklePenalty = hasTrait(enemy, 'fickle') && (params.fightHands ?? []).includes(kind) ? 0.5 : 1;
  const exactingPenalty = hasTrait(enemy, 'exacting') && selectedCards.length < 5 ? 0.5 : 1;
  const finalDamage = Math.max(
    1,
    Math.round(totalPower * totalMult * elementalMult * ficklePenalty * exactingPenalty * (params.braced ? BRACED : 1))
  );

  return {
    patternKey: kind,
    patternName: def.name,
    patternLevel: level,
    basePower,
    cardPower,
    totalPower,
    baseMult,
    totalMult,
    elementalMult,
    hitWeakness,
    hitResistance,
    finalDamage,
    scoringIds: scoringCards.map((c) => c.id),
    cardSteps,
    heldSteps,
    cardMult,
    goldEarned,
    scoringCurios: [...scoringCurios],
    absorbedUids,
    relicTriggers,
    heated: Boolean(hot),
    weakHits,
    natureHits,
    resistHits: effectiveResist,
  };
}
