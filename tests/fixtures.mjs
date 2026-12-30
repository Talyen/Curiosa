import { RELIC_POOL } from '../src/game/data.ts';

/** A plain opponent, weak to Frost and resisting Arcane. */
export const enemy = (over = {}) => ({
  id: 'spore-cap', name: 'Spore Cap', tier: 'normal', act: 0, traits: [], isBoss: false,
  maxHp: 100, weakness: 'frost', resistance: 'arcane', rewardGold: 5, art: '', ...over,
});

export function curio(id) {
  const relic = RELIC_POOL.find(r => r.id === id);
  if (!relic) throw new Error(`Unknown Curio: ${id}`);
  return relic;
}

export const cards = list => list.map(([rank, element, treatment], i) => ({
  id: `c${i}`, uid: `u${i}`, rank, element, treatment,
}));
