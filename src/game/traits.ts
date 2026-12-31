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
    rule: (e) => `Heals 10% HP when ${e ? ELEMENTS[e.resistance].name : 'a Resisted card'} scores`,
  },
  armored: {
    id: 'armored',
    name: 'Armored',
    rule: (e) => `Single hits cap at ${armorCapOf(e) * 100}% max HP`,
  },
  dull: {
    id: 'dull',
    name: 'Crownless',
    rule: () => 'Face cards give no {b:Power} or Treatments',
  },
  austere: {
    id: 'austere',
    name: 'Dampening',
    rule: () => 'Hands start with {r:−1 Mult}, minimum 1',
  },
  shifting: {
    id: 'shifting',
    name: 'Shifting',
    rule: () => 'Swaps Weakness and Resistance after each Play',
  },
  fickle: {
    id: 'fickle',
    name: 'Fickle',
    rule: () => 'Repeating a hand type this fight deals half damage',
  },
  exacting: {
    id: 'exacting',
    name: 'Exacting',
    rule: () => 'Plays of fewer than 5 cards deal half damage',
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

/** Whether a trait silences this card's own power and treatment effects. */
export function isCardSuppressed(card: ArcanaCard, enemy: Enemy): boolean {
  return hasTrait(enemy, 'dull') && isFaceCard(card);
}

/** Power a scoring card adds against this enemy. */
export function scoringCardPower(card: ArcanaCard, enemy: Enemy): number {
  // A Fossil's power is its treatment, so traits that take a card's own power leave it alone.
  if (card.treatment === 'fossil') return FOSSIL_POWER + (card.bonusPower ?? 0);
  if (isCardSuppressed(card, enemy)) return 0;
  return rankPower(card.rank) + (card.bonusPower ?? 0);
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
