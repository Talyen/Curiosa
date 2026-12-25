import type { PreparationId } from './types.ts';

export interface PreparationDef {
  id: PreparationId;
  name: string;
  cost: number;
  rule: string;
}

/**
 * Forbidden Preparations: high-risk, high-reward bargains offered in Boss Trophy Caches.
 * Each breaks a rule for free, at a steep structural cost.
 */
export const PREPARATIONS: Record<PreparationId, PreparationDef> = {
  'philosophers-salt': {
    id: 'philosophers-salt',
    name: "Philosopher's Salt",
    cost: 0,
    rule: 'Infuses every card in the shop sample to one random element. Lose 1 Discard per fight for the rest of the run.',
  },
  'aether-vellum': {
    id: 'aether-vellum',
    name: 'Aether Vellum',
    cost: 0,
    rule: '+1 Curio slot for the rest of the run, but Hand size −1.',
  },
  crucible: {
    id: 'crucible',
    name: 'Crucible',
    cost: 0,
    rule: 'Burns 3 random cards from the shop sample out of your deck. Gain $12.',
  },
  transmutation: {
    id: 'transmutation',
    name: 'Transmutation',
    cost: 0,
    rule: 'Turns every card in the shop sample to one random rank among them, and empties your purse.',
  },
};

export const PREPARATION_LIST = Object.values(PREPARATIONS);

export function pickPreparation(random = Math.random): PreparationId {
  return PREPARATION_LIST[Math.floor(random() * PREPARATION_LIST.length)].id;
}
