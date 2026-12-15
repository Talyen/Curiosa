import { computeElementalMultiplier, ELEMENT_LIST } from './data';
import {
  ArcanaCard,
  CardRank,
  Enemy,
  HandKind,
  Relic,
  RelicTriggerLog,
  ScoreBreakdown,
  ScoringContext,
} from './types';

export interface PokerHandDef {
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
      return 'Justicar';
    case 12:
      return 'Queen';
    case 13:
      return 'King';
    case 14:
      return 'Archmage';
    default:
      return String(rank);
  }
}

export function getCardBasePower(rank: CardRank, enemy?: Enemy, element?: string): number {
  let p = rank === 14 ? 6 : rank >= 10 ? 5 : Math.floor(rank / 2);
  if (enemy?.isBoss && element === 'fire') {
    p = Math.max(1, Math.floor(p / 2));
  }
  return p;
}

export function createFantasyDeck(): ArcanaCard[] {
  const ranks: CardRank[] = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];
  const deck: ArcanaCard[] = [];
  for (const element of ELEMENT_LIST) {
    for (const rank of ranks) {
      deck.push({
        id: `${element}-${rank}-${Math.random().toString(36).slice(2, 7)}`,
        rank,
        element,
      });
    }
  }
  return shuffleCards(deck);
}

export function shuffleCards<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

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

export function detectPokerHand(cards: ArcanaCard[]): {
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
    cards.length === 5 && cards.every((c) => c.element === cards[0].element);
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

export function evaluatePokerScore(params: {
  selectedCards: ArcanaCard[];
  relics: Relic[];
  patternLevels: Partial<Record<HandKind, number>>;
  enemy: Enemy;
  discardsLeft: number;
  turnsLeft: number;
  gold: number;
}): ScoreBreakdown | null {
  const { selectedCards, relics, patternLevels, enemy, discardsLeft, turnsLeft, gold } =
    params;
  if (selectedCards.length === 0) return null;

  const { kind, scoringCards } = detectPokerHand(selectedCards);
  const def = POKER_HAND_DEFS[kind];
  const level = patternLevels[kind] ?? 1;

  const basePower = def.basePower + (level - 1) * def.levelPower;
  const baseMult = def.baseMult + (level - 1) * def.levelMult;

  const cardPower = scoringCards.reduce(
    (sum, c) => sum + getCardBasePower(c.rank, enemy, c.element),
    0
  );

  const scoringElements = scoringCards.map((c) => c.element);
  const { mult: elementalMult, hitWeakness, hitResistance } =
    computeElementalMultiplier(scoringElements, enemy);

  const ctx: ScoringContext = {
    patternKey: kind,
    patternName: def.name,
    scoringElements,
    scoringRanks: scoringCards.map((c) => c.rank),
    scoringCount: scoringCards.length,
    discardsLeft,
    turnsLeft,
    gold,
    enemy,
    hitWeakness,
  };

  let totalPower = basePower + cardPower;
  let totalMult = baseMult;
  const relicTriggers: RelicTriggerLog[] = [];

  for (const relic of relics) {
    const res = relic.evaluate(ctx);
    if (!res.triggered) continue;
    if (res.addPower) totalPower += res.addPower;
    if (res.addMult) totalMult += res.addMult;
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
    relicTriggers,
  };
}
