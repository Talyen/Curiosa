import { computeElementalMultiplier } from './data.ts';
import { CRYSTAL_X, elementsOf, ETCHED_POWER, GILDED_GOLD, RUNED_MULT, TALISMAN_X } from './treatments.ts';
import { hasTrait, scoringCardPower } from './traits.ts';
import type {
  ArcanaCard,
  CardRank,
  CardStep,
  ElementType,
  Enemy,
  HandKind,
  Relic,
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
  five_of_a_kind: {
    key: 'five_of_a_kind',
    name: 'Five of a Kind',
    basePower: 60,
    baseMult: 12,
    levelPower: 18,
    levelMult: 3,
  },
  straight_flush: {
    key: 'straight_flush',
    name: 'Straight Flush',
    basePower: 50,
    baseMult: 8,
    levelPower: 20,
    levelMult: 4,
  },
  four_of_a_kind: {
    key: 'four_of_a_kind',
    name: 'Four of a Kind',
    basePower: 30,
    baseMult: 7,
    levelPower: 15,
    levelMult: 3,
  },
  full_house: {
    key: 'full_house',
    name: 'Full House',
    basePower: 20,
    baseMult: 4,
    levelPower: 12,
    levelMult: 2,
  },
  flush: {
    key: 'flush',
    name: 'Flush',
    basePower: 18,
    baseMult: 4,
    levelPower: 8,
    levelMult: 2,
  },
  straight: {
    key: 'straight',
    name: 'Straight',
    basePower: 15,
    baseMult: 4,
    levelPower: 15,
    levelMult: 3,
  },
  three_of_a_kind: {
    key: 'three_of_a_kind',
    name: 'Three of a Kind',
    basePower: 15,
    baseMult: 3,
    levelPower: 10,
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

/** All playable hands in ranking order, including Five of a Kind (made via deck shaping). */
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

/** What Assayer's Scale adds to each Gilded card's dollar. */
const ASSAYED_GOLD = 2;

function isFiveCardStraight(ranks: number[]): boolean {
  if (ranks.length !== 5) return false;
  const sorted = [...ranks].sort((a, b) => a - b);
  const unique = new Set(sorted);
  if (unique.size !== 5) return false;
  if (sorted[4] - sorted[0] === 4) return true;
  return (
    sorted[0] === 2 &&
    sorted[1] === 3 &&
    sorted[2] === 4 &&
    sorted[3] === 5 &&
    sorted[4] === 14
  );
}

function detectPokerHand(played: ArcanaCard[]): {
  kind: HandKind;
  scoringCards: ArcanaCard[];
} {
  // Fossils have no rank or element, so they never help form a hand, but they score with any.
  const fossils = played.filter((c) => c.treatment === 'fossil');
  const { kind, scoringCards } = detectHand(played.filter((c) => c.treatment !== 'fossil'));
  return { kind, scoringCards: [...scoringCards, ...fossils] };
}

function detectHand(cards: ArcanaCard[]): {
  kind: HandKind;
  scoringCards: ArcanaCard[];
} {
  if (cards.length === 0) {
    return { kind: 'high_card', scoringCards: [] };
  }

  const byRank = new Map<number, ArcanaCard[]>();
  for (const c of cards) {
    const group = byRank.get(c.rank) ?? [];
    group.push(c);
    byRank.set(c.rank, group);
  }

  const groups = Array.from(byRank.values()).sort(
    (a, b) => b.length - a.length || b[0].rank - a[0].rank
  );

  const isFlush =
    cards.length === 5 && new Set(elementsOf(cards).elements).size <= 1;
  const isStraight = isFiveCardStraight(cards.map((c) => c.rank));

  if (groups[0].length >= 5) return { kind: 'five_of_a_kind', scoringCards: groups[0] };
  if (isFlush && isStraight) return { kind: 'straight_flush', scoringCards: cards };
  if (groups[0].length === 4) return { kind: 'four_of_a_kind', scoringCards: groups[0] };
  if (groups[0].length === 3 && groups[1]?.length === 2) {
    return { kind: 'full_house', scoringCards: [...groups[0], ...groups[1]] };
  }
  if (isFlush) return { kind: 'flush', scoringCards: cards };
  if (isStraight) return { kind: 'straight', scoringCards: cards };
  if (groups[0].length === 3) return { kind: 'three_of_a_kind', scoringCards: groups[0] };
  if (groups[0].length === 2 && groups[1]?.length === 2) {
    return { kind: 'two_pair', scoringCards: [...groups[0], ...groups[1]] };
  }
  if (groups[0].length === 2) return { kind: 'pair', scoringCards: groups[0] };

  const highest = [...cards].sort((a, b) => b.rank - a.rank)[0];
  return { kind: 'high_card', scoringCards: [highest] };
}

/** Fossils have no rank, so they never count as high. */
const highestRank = (cards: ArcanaCard[]) =>
  Math.max(0, ...cards.filter((c) => c.treatment !== 'fossil').map((c) => c.rank));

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
  cardsDiscarded?: number;
  trophies?: number;
  changedCards?: number;
  previousHand?: HandKind;
  fightHands?: HandKind[];
  lingering?: ElementType;
}): ScoreBreakdown | null {
  const { selectedCards, relics, patternLevels, enemy, discardsLeft, turnsLeft, gold } =
    params;
  const multScale = params.multScale ?? 1;
  if (selectedCards.length === 0) return null;

  const { kind, scoringCards } = detectPokerHand(selectedCards);
  const def = POKER_HAND_DEFS[kind];
  const level = patternLevels[kind] ?? 1;

  const { power: basePower, mult: rawBaseMult } = handAtLevel(kind, level, multScale);
  const baseMult = Math.max(1, rawBaseMult - (hasTrait(enemy, 'austere') ? 1 : 0));

  // Cards score left to right, Crystals last, so sorting the hand never changes the damage.
  let cardMult = baseMult;
  const owns = (id: string) => relics.some((r) => r.id === id);
  const scoring = new Set(scoringCards.map((c) => c.id));
  const inOrder = selectedCards
    .filter((c) => scoring.has(c.id))
    .sort((a, b) => Number(a.treatment === 'crystal') - Number(b.treatment === 'crystal'));
  const cardSteps: CardStep[] = inOrder.flatMap((c) => {
    const step: CardStep = {
      id: c.id,
      power: scoringCardPower(c, enemy, kind) + (c.treatment === 'etched' ? ETCHED_POWER : 0),
      addMult: c.treatment === 'runed' ? RUNED_MULT : 0,
      xMult: c.treatment === 'crystal' ? CRYSTAL_X : 1,
      gold: c.treatment === 'gilded' ? GILDED_GOLD + (owns('assayers-scale') ? ASSAYED_GOLD : 0) : 0,
      treatment: c.treatment,
    };
    // An Echo Pin scores its card twice, which can crack a Crystal and then shatter it.
    const steps: CardStep[] = [];
    let cracked = c.cracked;
    for (let i = 0; i < (c.pin === 'brass' ? 2 : 1); i++) {
      const crystal = c.treatment !== 'crystal' ? undefined : !cracked ? 'crack' : owns('glaziers-kiln') ? undefined : 'shatter';
      steps.push({ ...step, crystal });
      cardMult = Math.round((cardMult + step.addMult) * step.xMult * 100) / 100;
      if (crystal === 'shatter') break;
      cracked = true;
    }
    return steps;
  });
  const cardPower = cardSteps.reduce((sum, s) => sum + s.power, 0);

  const heldSteps: CardStep[] = (params.heldCards ?? [])
    .filter((c) => c.treatment === 'talisman')
    .map((c) => {
      cardMult = Math.round(cardMult * TALISMAN_X * 100) / 100;
      return { id: c.id, power: 0, addMult: 0, xMult: TALISMAN_X, gold: 0, treatment: c.treatment, held: true };
    });

  // A Chimera strikes whatever the enemy is weak to, and nothing it resists.
  const { elements: scoringElements, chimeras } = elementsOf(scoringCards);
  const { mult: elementalMult, hitWeakness, hitResistance } =
    computeElementalMultiplier([...scoringElements, ...Array(chimeras).fill(enemy.weakness)], enemy, params.bitterResistance);

  const ctx: ScoringContext = {
    patternKey: kind,
    patternName: def.name,
    scoringElements,
    chimeras,
    scoringRanks: scoringCards.filter((c) => c.treatment !== 'fossil').map((c) => c.rank),
    scoringCount: scoringCards.length,
    cardsPlayed: selectedCards.length,
    discardsLeft,
    turnsLeft,
    gold,
    enemy,
    hitWeakness,
    playsTotal: params.playsTotal ?? 4,
    cardsDiscarded: params.cardsDiscarded ?? 0,
    trophies: params.trophies ?? 0,
    curioCount: relics.length,
    changedCards: params.changedCards ?? 0,
    scoringPins: scoringCards.filter((c) => c.pin).length,
    scoringFossils: scoringCards.filter((c) => c.treatment === 'fossil').length,
    heldTalismans: heldSteps.length,
    previousHand: params.previousHand,
    fightHands: params.fightHands ?? [],
    keptHigher: highestRank(params.heldCards ?? []) > highestRank(selectedCards),
    lingering: params.lingering,
  };

  let totalPower = basePower + cardPower;
  let totalMult = cardMult;
  const relicTriggers: RelicTriggerLog[] = [];

  for (const relic of relics) {
    const res = relic.evaluate(ctx);
    if (!res.triggered) continue;
    if (res.addPower) totalPower += res.addPower;
    if (res.addMult) totalMult = Math.round((totalMult + res.addMult) * 100) / 100;
    if (res.xMult) totalMult = Math.round(totalMult * res.xMult * 100) / 100;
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

  const finalDamage = Math.max(1, Math.round(totalPower * totalMult * elementalMult));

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
    goldEarned: cardSteps.reduce((sum, s) => sum + s.gold, 0),
    relicTriggers,
  };
}
