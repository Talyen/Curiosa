import { MAX_RELICS } from './data.ts';
import { SATCHEL_SIZE } from './reagents.ts';
import { hasTrait } from './traits.ts';
import type { DeckId, Enemy } from './types.ts';

export interface OmenDef {
  level: number;
  name: string;
  rule: string;
}

/** Difficulty levels. Each adds its rule to all those below it. */
export const OMENS: OmenDef[] = [
  { level: 1, name: 'Doubled Shadow', rule: 'Elites in acts II and III gain a second trait.' },
  { level: 2, name: 'Tarnished Coin', rule: 'Tomes and rerolls cost $1 more.' },
  { level: 3, name: 'Guttering Candle', rule: 'Bosses have one fewer discard.' },
  { level: 4, name: 'Blood Moon', rule: 'Elite and boss health +25%.' },
  { level: 5, name: 'Bitter Tide', rule: 'A resisted card subtracts twice as much from the elemental multiplier.' },
];

export const MAX_OMEN = OMENS.length;

export const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V'];

export interface FightRules {
  plays: number;
  discards: number;
  handSize: number;
}

export function fightRules(enemy: Enemy, deck: DeckId, omen: number): FightRules {
  const plays = 4 - (deck === 'iron' ? 1 : 0) - (hasTrait(enemy, 'fleeting') ? 1 : 0);
  const discards =
    (enemy.isBoss ? 2 : 3) -
    (enemy.isBoss && omen >= 3 ? 1 : 0) -
    (hasTrait(enemy, 'relentless') ? 1 : 0);
  const handSize = 8 - (hasTrait(enemy, 'crowding') ? 1 : 0);
  return { plays: Math.max(1, plays), discards: Math.max(0, discards), handSize };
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
  multScale: number;
  bitterResistance: boolean;
}

export function runRules(deck: DeckId, omen: number): RunRules {
  const omenBump = omen >= 2 ? 1 : 0;
  return {
    startingGold: deck === 'reliquary' ? 0 : 4,
    maxCurios: MAX_RELICS - (deck === 'reliquary' ? 1 : 0),
    curioOffers: deck === 'reliquary' ? 2 : 3,
    priceBump: deck === 'marginalia' || deck === 'porcelain' ? 1 : 0,
    tomeCost: 4 + omenBump - (deck === 'marginalia' ? 2 : 0) + (deck === 'porcelain' ? 1 : 0),
    tomeOffers: deck === 'marginalia' ? 3 : 2,
    rerollCost: 2 + omenBump,
    satchelSize: SATCHEL_SIZE + (deck === 'porcelain' ? 1 : 0),
    reagentDiscount: deck === 'porcelain' ? 1 : 0,
    guaranteedSpecimen: deck === 'porcelain',
    multScale: deck === 'iron' ? 1.5 : 1,
    bitterResistance: omen >= 5,
  };
}

export const ACT_NAMES = ['Act I', 'Act II', 'Act III'];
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
