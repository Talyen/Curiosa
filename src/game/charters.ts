import { REAGENTS } from './reagents.ts';
import type { CharterId } from './types.ts';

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
    rule: 'Hand size +1 for the rest of the run.',
  },
  'extra-satchel': {
    id: 'extra-satchel',
    name: 'Field Satchel',
    cost: 6,
    rule: 'Satchel holds 1 more reagent for the rest of the run.',
  },
  'extra-curio-offer': {
    id: 'extra-curio-offer',
    name: 'Merchant Ledger',
    cost: 6,
    rule: 'Shops offer 1 more Curio for the rest of the run.',
  },
  'high-interest': {
    id: 'high-interest',
    name: 'Gilded Vault',
    cost: 7,
    rule: 'Interest cap rises to {g:$6} ({g:$1} per {g:$5} held).',
  },
  'free-reroll': {
    id: 'free-reroll',
    name: 'House Favor',
    cost: 6,
    rule: 'Your first Reroll in each shop is free.',
  },
  'extra-discard': {
    id: 'extra-discard',
    name: 'Quick Fingers',
    cost: 7,
    rule: 'Start every fight with +1 Discard.',
  },
  'pinned-specimens': {
    id: 'pinned-specimens',
    name: 'Master Mount',
    cost: 6,
    rule: 'Specimens always carry a Pin, and an elite’s trophy always offers one.',
  },
  'deep-tomes': {
    id: 'deep-tomes',
    name: 'Illuminated Margin',
    cost: 7,
    rule: 'Tomes cost {g:$1} less, shops offer 1 more Tome, and one always matches your most-played hand.',
  },
};

export const CHARTER_LIST = Object.values(CHARTERS);

export function pickActCharter(
  owned: CharterId[],
  random = Math.random,
  unlocked?: { mechanics: string[]; reagents: string[] }
): CharterId | null {
  const hasTomes = !unlocked || unlocked.mechanics.includes('tomes');
  const hasPins = !unlocked || unlocked.reagents.some((id) => REAGENTS[id as keyof typeof REAGENTS]?.effect.kind === 'pin');
  const pool = CHARTER_LIST.filter((c) =>
    !owned.includes(c.id) &&
    (c.id !== 'deep-tomes' || hasTomes) &&
    (c.id !== 'pinned-specimens' || hasPins)
  );
  if (!pool.length) return null;
  return pool[Math.floor(random() * pool.length)].id;
}
