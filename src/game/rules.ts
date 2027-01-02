import { MAX_RELICS } from './data.ts';
import { SATCHEL_SIZE } from './reagents.ts';
import type { ChallengeId, DeckId, Enemy, Relic } from './types.ts';

export interface OmenDef {
  level: number;
  name: string;
  rule: string;
}

/** Difficulty levels. Each adds its rule to all those below it. */
export const OMENS: OmenDef[] = [
  { level: 1, name: 'Guttering Candle', rule: 'From Act II, Bosses hold 1 {k:Discard} until your last Play' },
  { level: 2, name: 'Doubled Shadow', rule: 'A hand never Staggers a normal enemy more than once' },
  { level: 3, name: 'Turned Coin', rule: 'From Act II, a Staggered Boss {k:Resists} the element that broke it' },
  { level: 4, name: 'Blood Moon', rule: 'From Act II, Staggering a Boss delays no move' },
  { level: 5, name: 'Bitter Tide', rule: 'From Act II, each {k:Resisted} card takes 50% off, not 25%' },
  { level: 6, name: 'Iron Binding', rule: 'Some shop Curios are {k:Bound} and cannot be sold' },
];

export const MAX_OMEN = OMENS.length;

export const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI'];

export interface FightRules {
  plays: number;
  discards: number;
  handSize: number;
  /** Resisted cards subtract twice as much. */
  bitterResistance: boolean;
}

export interface FightRuleModifiers {
  relics?: Relic[];
  discardsLeft?: number;
  handSizeMod?: number;
  discardPenalty?: number;
}

/** Guttering Candle, the first: the boss holds a Discard, and gives it back for the last play. */
export const candleHolds = (enemy: Enemy, omen: number) => enemy.isBoss && enemy.act >= 1 && omen >= 1;
/** Discards a boss takes before its fight begins. */
const bossDiscardCost = (enemy: Enemy, omen: number) => (enemy.isBoss ? 1 + Number(candleHolds(enemy, omen)) : 0);

/** Why a boss's Discard coins start short. */
export const bossRule = (enemy: Enemy, omen = 0) => `You start with ${bossDiscardCost(enemy, omen)} fewer Discard${bossDiscardCost(enemy, omen) === 1 ? '' : 's'}`;

export function fightRules(
  enemy: Enemy,
  deck: DeckId,
  omen: number,
  challenge?: ChallengeId,
  mods: FightRuleModifiers = {}
): FightRules {
  const plays = challenge === 'minimalist' ? 2 : 4 - (deck === 'iron' ? 1 : 0);
  const rawDiscards =
    3 -
    bossDiscardCost(enemy, omen) -
    (mods.discardPenalty ?? 0);
  const discards = Math.max(0, rawDiscards);
  const handSize = Math.max(
    3,
    8 +
      (mods.relics?.some((r) => r.id === 'alchemist-flask') ? (mods.discardsLeft ?? discards) : 0) +
      (mods.handSizeMod ?? 0)
  );
  return { plays: Math.max(1, plays), discards, handSize, bitterResistance: enemy.act >= 1 && omen >= 5 };
}

export interface RunRules {
  maxCurios: number;
  curioOffers: number;
  /** Added to every Curio's price. */
  priceBump: number;
  tomeCost: number;
  tomeOffers: number;
  rerollCost: number;
  satchelSize: number;
  reagentDiscount: number;
  guaranteedSpecimen: boolean;
  multScale: number;
}

export function runRules(
  deck: DeckId,
  challenge?: ChallengeId,
  extraCurioSlots = 0
): RunRules {
  return {
    maxCurios:
      (challenge === 'alchemists-gambit'
        ? 1
        : MAX_RELICS - (deck === 'reliquary' ? 1 : 0)) + extraCurioSlots,
    curioOffers: deck === 'reliquary' ? 2 : 3,
    priceBump: deck === 'marginalia' || deck === 'porcelain' ? 1 : 0,
    tomeCost: 4 - (deck === 'marginalia' ? 2 : 0),
    tomeOffers: deck === 'marginalia' ? 2 : 1,
    rerollCost: 2,
    satchelSize: SATCHEL_SIZE + (deck === 'porcelain' ? 1 : 0),
    reagentDiscount: deck === 'porcelain' ? 1 : 0,
    guaranteedSpecimen: deck === 'porcelain',
    multScale: deck === 'iron' ? 1.5 : 1,
  };
}

const ACT_NAMES = ['Act I', 'Act II', 'Act III'];
export const TIER_NAMES = { normal: 'Normal', boss: 'Boss' } as const;

/** Formats any 0-indexed act number (including Endless Act IV+) as "Act I", "Act IV", etc. */
export function actName(act: number): string {
  const named = ACT_NAMES[act];
  if (named) return named;
  let n = act + 1;
  const numerals: [number, string][] = [
    [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I'],
  ];
  let out = '';
  for (const [val, sym] of numerals) {
    while (n >= val) {
      out += sym;
      n -= val;
    }
  }
  return `Act ${out || act + 1}`;
}
