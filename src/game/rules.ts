import { MAX_RELICS } from './data.ts';
import { SATCHEL_SIZE } from './reagents.ts';
import { hasTrait } from './traits.ts';
import type { ChallengeId, CharterId, DeckId, Enemy, Relic } from './types.ts';

export interface OmenDef {
  level: number;
  name: string;
  rule: string;
}

/** Difficulty levels. Each adds its rule to all those below it. Most spare act I, where a run has no build to answer with. */
export const OMENS: OmenDef[] = [
  { level: 1, name: 'Guttering Candle', rule: 'From act II, bosses allow one fewer discard.' },
  { level: 2, name: 'Doubled Shadow', rule: 'From act II, elites and bosses gain a second trait.' },
  { level: 3, name: 'Tarnished Coin', rule: 'Curios cost $1 more.' },
  { level: 4, name: 'Blood Moon', rule: 'From act II, elites and bosses have 25% more health.' },
  { level: 5, name: 'Bitter Tide', rule: 'From act II, a resisted card subtracts twice as much from the elemental multiplier.' },
  { level: 6, name: 'Iron Binding', rule: 'From act II, some Curios in the shop are Bound and cannot be sold.' },
];

export const MAX_OMEN = OMENS.length;

/** Whether an Omen that spares act I applies in this act (0-indexed). */
export const omenFalls = (level: number, omen: number, act: number) => omen >= level && act >= 1;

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
  handSizeMod?: number;
  discardPenalty?: number;
}

export function fightRules(
  enemy: Enemy,
  deck: DeckId,
  omen: number,
  charters: CharterId[] = [],
  challenge?: ChallengeId,
  mods: FightRuleModifiers = {}
): FightRules {
  const hasKey = Boolean(mods.relics?.some((r) => r.id === 'clockwork-key'));
  const hasPlummet = Boolean(mods.relics?.some((r) => r.id === 'lead-plummet'));
  const plays =
    4 -
    (deck === 'iron' || challenge === 'minimalist' ? 1 : 0) -
    (hasTrait(enemy, 'fleeting') ? 1 : 0) +
    (hasKey ? 2 : 0);
  const rawDiscards =
    (enemy.isBoss ? 2 : 3) -
    (enemy.isBoss && omenFalls(1, omen, enemy.act) ? 1 : 0) -
    (hasTrait(enemy, 'relentless') ? 1 : 0) +
    (charters.includes('extra-discard') ? 1 : 0) -
    (mods.discardPenalty ?? 0);
  const discards = hasKey ? 0 : Math.max(0, rawDiscards);
  const handSize = Math.max(
    3,
    8 -
      (hasTrait(enemy, 'crowding') ? 1 : 0) +
      (charters.includes('extra-hand') ? 1 : 0) -
      (hasPlummet ? 1 : 0) +
      (mods.handSizeMod ?? 0)
  );
  return { plays: Math.max(1, plays), discards, handSize, bitterResistance: omenFalls(5, omen, enemy.act) };
}

export interface RunRules {
  startingGold: number;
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
  pinnedSpecimens: boolean;
  interestCap: number;
  firstRerollFree: boolean;
  multScale: number;
}

export function runRules(
  deck: DeckId,
  omen: number,
  charters: CharterId[] = [],
  challenge?: ChallengeId,
  extraCurioSlots = 0
): RunRules {
  return {
    startingGold:
      challenge === 'gilded-cage' ? 20
      : challenge === 'high-roller' ? 15
      : challenge === 'alchemists-gambit' ? 8
      : deck === 'reliquary' ? 0 : 4,
    maxCurios:
      (challenge === 'glass-menagerie' || challenge === 'alchemists-gambit'
        ? 3
        : MAX_RELICS - (deck === 'reliquary' ? 1 : 0)) + extraCurioSlots,
    curioOffers:
      (deck === 'reliquary' || challenge === 'high-roller' ? 2 : 3) +
      (charters.includes('extra-curio-offer') ? 1 : 0),
    priceBump:
      (deck === 'marginalia' || deck === 'porcelain' ? 1 : 0) +
      (challenge === 'hall-of-mirrors' ? 2 : 0) +
      (omen >= 3 ? 1 : 0),
    tomeCost: Math.max(1, 4 - (deck === 'marginalia' ? 2 : 0) + (deck === 'porcelain' ? 1 : 0) - (charters.includes('deep-tomes') ? 1 : 0)),
    tomeOffers: (deck === 'marginalia' ? 3 : 2) + (charters.includes('deep-tomes') ? 1 : 0),
    rerollCost: 2,
    satchelSize: SATCHEL_SIZE + (deck === 'porcelain' ? 1 : 0) + (charters.includes('extra-satchel') ? 1 : 0),
    reagentDiscount: deck === 'porcelain' ? 1 : 0,
    guaranteedSpecimen: deck === 'porcelain',
    pinnedSpecimens: charters.includes('pinned-specimens'),
    interestCap:
      challenge === 'high-roller' ? 8
      : charters.includes('high-interest') ? 6 : 4,
    firstRerollFree: charters.includes('free-reroll'),
    multScale: deck === 'iron' ? 1.5 : 1,
  };
}

const ACT_NAMES = ['Act I', 'Act II', 'Act III'];
export const TIER_NAMES = { normal: 'Normal', elite: 'Elite', boss: 'Boss' } as const;

/** Formats any 0-indexed act number (including Endless Act IV+) as "Act I", "Act IV", etc. */
export function actName(act: number): string {
  if (act >= 0 && act < ACT_NAMES.length) return ACT_NAMES[act];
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
