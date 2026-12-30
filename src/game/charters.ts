import { oneOf } from './list.ts';
import { REAGENTS } from './reagents.ts';
import type { ChallengeId, CharterId } from './types.ts';

export interface CharterDef {
  id: CharterId;
  name: string;
  cost: number;
  rule: string;
}

/** Permanent run-wide upgrades, offered one per Act in the shop. */
export const CHARTERS: Record<CharterId, CharterDef> = {
  'extra-hand': {
    id: 'extra-hand',
    name: 'Broad Table',
    cost: 7,
    rule: 'Hold 1 extra card in hand',
  },
  'extra-satchel': {
    id: 'extra-satchel',
    name: 'Field Satchel',
    cost: 6,
    rule: 'Carry 1 extra Reagent in your {k:Satchel}',
  },
  'extra-curio-offer': {
    id: 'extra-curio-offer',
    name: 'Merchant Ledger',
    cost: 6,
    rule: 'Shops offer 1 extra {k:Curio}',
  },
  'high-interest': {
    id: 'high-interest',
    name: 'Gilded Vault',
    cost: 7,
    rule: 'Interest pays up to {g:$6}',
  },
  'free-reroll': {
    id: 'free-reroll',
    name: 'House Favor',
    cost: 6,
    rule: 'Your first Reroll in each shop is free',
  },
  'extra-discard': {
    id: 'extra-discard',
    name: 'Quick Fingers',
    cost: 7,
    rule: 'Gain 1 extra {k:Discard} each fight',
  },
  'pinned-specimens': {
    id: 'pinned-specimens',
    name: 'Master Mount',
    cost: 6,
    rule: 'Specimens arrive {k:Pinned}\nTrophies always offer a {k:Pin}',
  },
  'deep-tomes': {
    id: 'deep-tomes',
    name: 'Illuminated Margin',
    cost: 7,
    rule: '{k:Tomes} cost {g:$1} less\nShops offer an extra favored {k:Tome}',
  },
};

export const CHARTER_LIST = Object.values(CHARTERS);

export function pickActCharter(
  owned: CharterId[],
  random = Math.random,
  unlocked?: { mechanics: string[]; reagents: string[] },
  challenge?: ChallengeId
): CharterId | null {
  const hasTomes = !unlocked || unlocked.mechanics.includes('tomes');
  const hasPins = !unlocked || unlocked.reagents.some((id) => REAGENTS[id as keyof typeof REAGENTS]?.effect.kind === 'pin');
  const pool = CHARTER_LIST.filter((c) =>
    !owned.includes(c.id) &&
    // High Roller already earns more interest than the Vault allows.
    (c.id !== 'high-interest' || challenge !== 'high-roller') &&
    (c.id !== 'deep-tomes' || hasTomes) &&
    (c.id !== 'pinned-specimens' || hasPins)
  );
  if (!pool.length) return null;
  return oneOf(pool, random).id;
}
