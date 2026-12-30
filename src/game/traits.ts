import { ELEMENTS } from './data.ts';
import { FOSSIL_POWER } from './treatments.ts';
import type { ArcanaCard, CardSpec, Enemy, EnemyTier, HandKind, TraitId } from './types.ts';

interface TraitDef {
  id: TraitId;
  name: string;
  /** Tiers that can draw this trait. */
  tiers: EnemyTier[];
  /** The rule in plain words, for this enemy or, without one, for any that has it. */
  rule: (enemy?: Enemy) => string;
}

export const TRAITS: Record<TraitId, TraitDef> = {
  warded: {
    id: 'warded',
    name: 'Warded',
    tiers: ['normal', 'boss'],
    rule: (e) => (e ? `${ELEMENTS[e.resistance].name} cards give no {b:Power} or Treatments` : 'Resisted cards give no {b:Power} or Treatments'),
  },
  mending: {
    id: 'mending',
    name: 'Absorbing',
    tiers: ['normal', 'boss'],
    rule: (e) => `Heals 10% HP when ${e ? ELEMENTS[e.resistance].name : 'a Resisted card'} scores`,
  },
  crowding: {
    id: 'crowding',
    name: 'Crowding',
    tiers: ['normal', 'boss'],
    rule: () => 'Hold 1 fewer card in hand',
  },
  relentless: {
    id: 'relentless',
    name: 'Relentless',
    tiers: ['normal', 'boss'],
    rule: () => '1 fewer Discard this fight',
  },
  elusive: {
    id: 'elusive',
    name: 'Elusive',
    tiers: ['normal', 'boss'],
    rule: (e) => `Half your plain ${e ? `${ELEMENTS[e.weakness].name} cards` : 'Weakness cards'} sit out this fight`,
  },
  'thick-hide': {
    id: 'thick-hide',
    name: 'Thick Hide',
    tiers: ['normal', 'boss'],
    rule: () => 'High Card and Pair lose card {b:Power} and Treatments',
  },
  armored: {
    id: 'armored',
    name: 'Armored',
    tiers: ['boss'],
    rule: (e) => `Single hits cap at ${armorCapOf(e) * 100}% max HP`,
  },
  fleeting: {
    id: 'fleeting',
    name: 'Fleeting',
    tiers: ['boss'],
    rule: () => '1 fewer Play this fight',
  },
  dull: {
    id: 'dull',
    name: 'Crownless',
    tiers: ['boss'],
    rule: () => 'Face cards give no {b:Power} or Treatments',
  },
  austere: {
    id: 'austere',
    name: 'Dampening',
    tiers: ['boss'],
    rule: () => 'Hands start with {r:−1 Mult}, minimum 1',
  },
  shifting: {
    id: 'shifting',
    name: 'Shifting',
    tiers: ['normal', 'boss'],
    rule: () => 'Swaps Weakness and Resistance after each Play',
  },
  fickle: {
    id: 'fickle',
    name: 'Fickle',
    tiers: ['boss'],
    rule: () => 'Repeating a hand type this fight deals half damage',
  },
  exacting: {
    id: 'exacting',
    name: 'Exacting',
    tiers: ['normal', 'boss'],
    rule: () => 'Plays of fewer than 5 cards deal half damage',
  },
  volatile: {
    id: 'volatile',
    name: 'Volatile',
    tiers: ['normal', 'boss'],
    rule: (e) =>
      e
        ? `${ELEMENTS[e.weakness].name} gives +0.5× and ${ELEMENTS[e.resistance].name} takes −0.5× per card`
        : 'Weakness gives +0.5× and Resistance takes −0.5× per card',
  },
  crescendo: {
    id: 'crescendo',
    name: 'Crescendo',
    tiers: ['normal', 'boss'],
    rule: () => 'First Play deals half damage\nLater Plays deal ×1.25',
  },
};

export const TRAIT_LIST = Object.values(TRAITS);

export function hasTrait(enemy: Enemy, trait: TraitId) {
  return enemy.traits.includes(trait);
}

/** What each card of its weakness adds and of its resistance takes, as an opponent's details say it. */
export function affinityRates(enemy: Enemy, bitterResistance = false) {
  const volatile = hasTrait(enemy, 'volatile');
  return { weak: volatile ? '+50%' : '+25%', resist: volatile || bitterResistance ? '−50%' : '−25%' };
}

/** The Power a card adds for its rank alone. */
export const rankPower = (rank: number) => (rank === 14 ? 11 : rank >= 10 ? 10 : rank);

/** J, Q and K, as at any card table. A Fossil has no rank. */
export const isFaceCard = (card: Pick<CardSpec, 'rank' | 'treatment'>) => card.treatment !== 'fossil' && card.rank >= 11 && card.rank <= 13;

/** Whether a trait silences this card's own power and treatment effects. Omit the hand kind for held cards. */
export function isCardSuppressed(card: ArcanaCard, enemy: Enemy, kind?: HandKind): boolean {
  if (card.treatment === 'fossil') return false;
  if (hasTrait(enemy, 'warded') && card.treatment !== 'chimera' && card.element === enemy.resistance) return true;
  if (hasTrait(enemy, 'thick-hide') && (kind === 'high_card' || kind === 'pair')) return true;
  if (hasTrait(enemy, 'dull') && isFaceCard(card)) return true;
  return false;
}

/** Power a scoring card adds against this enemy. */
export function scoringCardPower(card: ArcanaCard, enemy: Enemy, kind: HandKind): number {
  // A Fossil's power is its treatment, so traits that take a card's own power leave it alone.
  if (card.treatment === 'fossil') return FOSSIL_POWER + (card.bonusPower ?? 0);
  if (isCardSuppressed(card, enemy, kind)) return 0;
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
