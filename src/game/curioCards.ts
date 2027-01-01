import type { CardSpec, ElementType, Enemy, Relic } from './types.ts';
import { isFaceCard } from './traits.ts';
import { hasElement, isEveryElement } from './treatments.ts';

/** What a Curio wants may depend on who is being fought. */
type Foe = Pick<Enemy, 'weakness' | 'resistance'>;
type Wants = (card: CardSpec, foe: Foe) => boolean;

const ranked = (card: CardSpec) => card.treatment !== 'fossil';
const of = (...elements: ElementType[]): Wants => (card) => isEveryElement(card) || (hasElement(card) && elements.includes(card.element));
const weak: Wants = (card, foe) => of(foe.weakness)(card, foe);
/** A Chimera is never Resisted. */
const resisted: Wants = (card, foe) => !isEveryElement(card) && of(foe.resistance)(card, foe);
const treated: Wants = (card) => Boolean(card.treatment);

/**
 * The cards a Curio's rule names, for those that name a kind of card. One that asks for a whole hand, a Discard or a moment
 * is left out, since pointing at cards would play the hand for the player.
 */
const WANTS: Record<string, Wants> = {
  'ember-signet': of('fire'),
  'glacial-prism': of('frost'),
  'thornwood-idol': of('nature'),
  'astral-astrolabe': of('arcane'),
  'twin-prism': of('fire', 'frost'),
  'dragonscale-brooch': (c) => ranked(c) && c.rank === 14,
  'sovereign-crown': isFaceCard,
  'harlequin-mask': isFaceCard,
  'court-mirror': isFaceCard,
  'mourning-locket': isFaceCard,
  'collectors-loupe': (c) => ranked(c) && c.rank <= 5,
  'humble-pie': (c) => ranked(c) && c.rank <= 5,
  usurper: (c) => ranked(c) && c.rank === 2,
  'lead-plummet': (c) => ranked(c) && c.rank >= 10,
  'bloodstone-ring': weak,
  'hunters-ledger': weak,
  'ward-breaker': resisted,
  'null-prism': resisted,
  'curators-seal': treated,
  'siphon-vial': treated,
  pincushion: (c) => Boolean(c.pin),
  'assayers-scale': (c) => c.treatment === 'gilded',
  'amber-matrix': (c) => c.treatment === 'fossil',
  'prism-shard': (c) => c.treatment === 'crystal',
};

/** The cards in hand a Curio is about, by id. An Enchanted Mirror is about what the Curio to its right is. */
export function wantedBy<T extends CardSpec & { id: string }>(relics: Relic[], id: string, hand: T[], foe: Foe): string[] {
  const at = relics.findIndex((r) => r.id === id);
  const target = at < 0 ? undefined : id === 'mirror-frame' ? relics[at + 1] : relics[at];
  const shown = id === 'mirror-frame' ? (target && (target.evaluate || target.retrigger) ? target.id : undefined) : target?.id;
  const wants = shown !== undefined ? WANTS[shown] : undefined;
  return wants ? hand.filter((c) => !c.rubble && wants(c, foe)).map((c) => c.id) : [];
}
