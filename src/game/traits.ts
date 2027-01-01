import { ELEMENTS } from './data.ts';
import { FOSSIL_POWER } from './treatments.ts';
import type { ArcanaCard, CardSpec, Enemy, TraitId } from './types.ts';

interface TraitDef {
  id: TraitId;
  name: string;
  /** The rule in plain words, for this enemy or, without one, for any that has it. */
  rule: (enemy?: Enemy) => string;
}

/** Each boss has one of its own, and nobody else has any. */
export const TRAITS: Record<TraitId, TraitDef> = {
  mending: {
    id: 'mending',
    name: 'Absorbing',
    rule: (e) => `Heals 10% of all its health when ${e ? ELEMENTS[e.resistance].name : 'a Resisted card'} scores`,
  },
  armored: {
    id: 'armored',
    name: 'Armored',
    rule: (e) => `One hit takes at most ${armorCapOf(e) * 100}% of its health, or ${HEATED_CAP * 100}% through a heated Curio`,
  },
  shifting: {
    id: 'shifting',
    name: 'Shifting',
    rule: () => 'Swaps Weakness and Resistance after each Play',
  },
  embrace: {
    id: 'embrace',
    name: 'Embrace',
    rule: () => 'Each Play, turns the lowest card you keep into a Queen',
  },
  snowfall: {
    id: 'snowfall',
    name: 'Snowfall',
    rule: () => 'Each Play, turns 2 cards you draw to Frost',
  },
  ravenous: {
    id: 'ravenous',
    name: 'Ravenous',
    rule: () => 'Mauls a card every Play unless you Discard a {k:Face} card',
  },
  rockslide: {
    id: 'rockslide',
    name: 'Rockslide',
    rule: () => 'Each Play, a boulder blocks a place in your hand\nStagger it to clear them',
  },
};

export const TRAIT_LIST = Object.values(TRAITS);

export function hasTrait(enemy: Enemy, trait: TraitId) {
  return enemy.traits.includes(trait);
}

/** What each card of an opponent's weakness adds and of its resistance takes, as its details say it. */
export const affinityRates = (bitterResistance = false) => ({ weak: '+25%', resist: bitterResistance ? '−50%' : '−25%' });

/** The Power a card adds for its rank alone. */
export const rankPower = (rank: number) => (rank === 14 ? 11 : rank >= 10 ? 10 : rank);

/** J, Q and K, as at any card table. A Fossil has no rank. */
export const isFaceCard = (card: Pick<CardSpec, 'rank' | 'treatment'>) => card.treatment !== 'fossil' && card.rank >= 11 && card.rank <= 13;

/** Power a scoring card adds. */
export function scoringCardPower(card: ArcanaCard): number {
  return (card.treatment === 'fossil' ? FOSSIL_POWER : rankPower(card.rank)) + (card.bonusPower ?? 0);
}

/** The most of its health one hit takes from an Armored opponent, plainly and through a Curio it heated. */
const ARMOR_CAP = 0.4;
/** With two plays, two hits at the usual cap would never be enough. */
export const TWO_PLAY_ARMOR_CAP = 0.5;
export const armorCapOf = (enemy?: Enemy) => enemy?.armorCap ?? ARMOR_CAP;
export const HEATED_CAP = 0.6;
/** What a heated Curio adds to the hand that sets it off. */
export const HEATED_X = 1.5;

/** Health actually removed by a hit, after Armored. */
export function damageDealt(enemy: Enemy, damage: number, heated = false) {
  if (!hasTrait(enemy, 'armored')) return damage;
  return Math.min(damage, Math.ceil(enemy.maxHp * (heated ? HEATED_CAP : armorCapOf(enemy))));
}

/** Health restored after a hit that the enemy survives, from Absorbing (id `mending`). */
export function mendingHeal(enemy: Enemy, scoringElements: string[]) {
  if (!hasTrait(enemy, 'mending') || !scoringElements.includes(enemy.resistance)) return 0;
  return Math.round(enemy.maxHp * 0.1);
}
