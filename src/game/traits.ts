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
    tiers: ['elite', 'boss'],
    rule: (e) => (e ? `${ELEMENTS[e.resistance].name} cards add no Power or treatment effects.` : 'Cards of its resistance add no Power or treatment effects.'),
  },
  mending: {
    id: 'mending',
    name: 'Absorbing',
    tiers: ['elite', 'boss'],
    rule: (e) => `Heals 10% of its health when ${e ? `${e.resistance === 'arcane' ? 'an' : 'a'} ${ELEMENTS[e.resistance].name} card` : 'a card of its resistance'} scores.`,
  },
  crowding: {
    id: 'crowding',
    name: 'Crowding',
    tiers: ['elite', 'boss'],
    rule: () => 'Hand size −1.',
  },
  relentless: {
    id: 'relentless',
    name: 'Relentless',
    tiers: ['elite', 'boss'],
    rule: () => 'One fewer discard.',
  },
  elusive: {
    id: 'elusive',
    name: 'Elusive',
    tiers: ['elite', 'boss'],
    rule: (e) => `Half your unchanged ${e ? `${ELEMENTS[e.weakness].name} cards` : 'cards of its weakness'} stay out of the deck this fight.`,
  },
  'thick-hide': {
    id: 'thick-hide',
    name: 'Thick Hide',
    tiers: ['elite', 'boss'],
    rule: () => 'Cards in a High Card or Pair add no Power or treatment effects.',
  },
  armored: {
    id: 'armored',
    name: 'Armored',
    tiers: ['boss'],
    rule: () => 'No single hit removes more than 40% of its health.',
  },
  fleeting: {
    id: 'fleeting',
    name: 'Fleeting',
    tiers: ['boss'],
    rule: () => 'One fewer play.',
  },
  dull: {
    id: 'dull',
    name: 'Crownless',
    tiers: ['boss'],
    rule: () => 'Face cards (J, Q, K) add no Power or treatment effects.',
  },
  austere: {
    id: 'austere',
    name: 'Dampening',
    tiers: ['boss'],
    rule: () => 'Every hand starts with −1 Mult (min 1).',
  },
  shifting: {
    id: 'shifting',
    name: 'Shifting',
    tiers: ['elite', 'boss'],
    rule: () => 'Swaps its weakness and resistance after every play.',
  },
  fickle: {
    id: 'fickle',
    name: 'Fickle',
    tiers: ['boss'],
    rule: () => 'Repeating a hand type played earlier this fight deals half damage.',
  },
  exacting: {
    id: 'exacting',
    name: 'Exacting',
    tiers: ['elite', 'boss'],
    rule: () => 'Plays with fewer than 5 cards deal half damage.',
  },
  volatile: {
    id: 'volatile',
    name: 'Volatile',
    tiers: ['elite', 'boss'],
    rule: (e) =>
      e
        ? `Each ${ELEMENTS[e.weakness].name} card adds +0.5× and each ${ELEMENTS[e.resistance].name} card takes 0.5×.`
        : 'Each weakness card adds +0.5× and each resisted card takes 0.5×.',
  },
  crescendo: {
    id: 'crescendo',
    name: 'Crescendo',
    tiers: ['elite', 'boss'],
    rule: () => 'Your first Play deals half damage; later Plays deal ×1.25 damage.',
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

/** Health actually removed by a hit, after Armored. */
export function damageDealt(enemy: Enemy, damage: number) {
  if (!hasTrait(enemy, 'armored')) return damage;
  return Math.min(damage, Math.ceil(enemy.maxHp * 0.4));
}

/** Health restored after a hit that the enemy survives, from Absorbing (id `mending`). */
export function mendingHeal(enemy: Enemy, scoringElements: string[]) {
  if (!hasTrait(enemy, 'mending') || !scoringElements.includes(enemy.resistance)) return 0;
  return Math.round(enemy.maxHp * 0.1);
}
