import { MAX_RELICS } from './data.ts';
import { hasTrait } from './traits.ts';
import type { DeckId, Enemy } from './types.ts';

export interface OmenDef {
  level: number;
  name: string;
  rule: string;
}

/** Difficulty levels. Each adds its rule to all those below it. */
export const OMENS: OmenDef[] = [
  { level: 1, name: 'Doubled Shadow', rule: 'Elites gain a second trait.' },
  { level: 2, name: 'Tarnished Coin', rule: 'Shop prices +$1.' },
  { level: 3, name: 'Guttering Candle', rule: 'Bosses have one fewer discard.' },
  { level: 4, name: 'Blood Moon', rule: 'Enemy health +25%.' },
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
  maxCurios: number;
  curioOffers: number;
  priceBump: number;
  tomeCost: number;
  rerollCost: number;
  payUnusedPlays: boolean;
  startingLevel: number;
  multScale: number;
  bitterResistance: boolean;
}

export function runRules(deck: DeckId, omen: number): RunRules {
  const priceBump = omen >= 2 ? 1 : 0;
  return {
    maxCurios: MAX_RELICS + (deck === 'reliquary' ? 1 : 0),
    curioOffers: deck === 'reliquary' ? 2 : 3,
    priceBump,
    tomeCost: 4 + priceBump,
    rerollCost: 2 + priceBump,
    payUnusedPlays: deck !== 'marginalia',
    startingLevel: deck === 'marginalia' ? 2 : 1,
    multScale: deck === 'iron' ? 1.5 : 1,
    bitterResistance: omen >= 5,
  };
}

export const ACT_NAMES = ['Act I', 'Act II', 'Act III'];
export const TIER_NAMES = { normal: 'Normal', elite: 'Elite', boss: 'Boss' } as const;
