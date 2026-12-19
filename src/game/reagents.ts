import { ELEMENTS } from './data.ts';
import { drawnCopy, nextUid, shuffle } from './decks.ts';
import { TREATMENTS } from './treatments.ts';
import type { ArcanaCard, CardRank, CardSpec, DeckId, ElementType, Treatment } from './types.ts';

/**
 * Reagents are single-use preparations, bought in the Apothecary and carried in the satchel.
 * During a fight the player applies one to cards in their hand; the change lasts the run.
 */
export type ReagentId =
  | 'ember-salts'
  | 'rime-salts'
  | 'verdant-salts'
  | 'aether-salts'
  | 'whetstone'
  | 'brimstone'
  | 'quicksilver'
  | 'gold-leaf'
  | 'etching-acid'
  | 'rune-ink'
  | 'molten-glass';

export type ReagentEffect =
  | { kind: 'infuse'; element: ElementType }
  | { kind: 'whet' }
  | { kind: 'burn' }
  | { kind: 'copy' }
  | { kind: 'treat'; treatment: Treatment };

/** How the reagent is drawn until it has art: a vial of liquid, a stone, or a booklet of leaf. */
export type ReagentForm = 'vial' | 'stone' | 'leaf';

export interface ReagentDef {
  id: ReagentId;
  name: string;
  cost: number;
  /** Most cards it can be applied to at once. */
  targets: number;
  /** The confirm button’s verb. */
  verb: string;
  rule: string;
  effect: ReagentEffect;
  form: ReagentForm;
  /** Liquid or material color for the drawn reagent. Art, not UI. */
  color: string;
  /** Relative chance of appearing in the Apothecary. */
  weight: number;
}

export const SATCHEL_SIZE = 2;
export const APOTHECARY_OFFERS = 2;

const salts = (id: ReagentId, element: ElementType, name: string): ReagentDef => ({
  id,
  name,
  cost: 3,
  targets: 3,
  verb: 'Infuse',
  rule: `Turns up to 3 cards to ${ELEMENTS[element].name}.`,
  effect: { kind: 'infuse', element },
  form: 'vial',
  color: ELEMENTS[element].color,
  weight: 0.5,
});

const treat = (id: ReagentId, name: string, treatment: Treatment, targets: number, cost: number, color: string, form: ReagentForm = 'vial'): ReagentDef => ({
  id,
  name,
  cost,
  targets,
  verb: 'Apply',
  rule: `Makes ${targets === 1 ? 'a card' : `up to ${targets} cards`} ${TREATMENTS[treatment].name}: ${TREATMENTS[treatment].rule}`,
  effect: { kind: 'treat', treatment },
  form,
  color,
  weight: 2,
});

export const REAGENTS: Record<ReagentId, ReagentDef> = {
  'ember-salts': salts('ember-salts', 'fire', 'Ember Salts'),
  'rime-salts': salts('rime-salts', 'frost', 'Rime Salts'),
  'verdant-salts': salts('verdant-salts', 'nature', 'Verdant Salts'),
  'aether-salts': salts('aether-salts', 'arcane', 'Aether Salts'),
  whetstone: {
    id: 'whetstone', name: 'Whetstone', cost: 3, targets: 2, verb: 'Sharpen',
    rule: 'Raises up to 2 cards by one rank. An Archmage can go no higher.',
    effect: { kind: 'whet' }, form: 'stone', color: '#8d9399', weight: 2,
  },
  brimstone: {
    id: 'brimstone', name: 'Brimstone', cost: 3, targets: 2, verb: 'Burn',
    rule: 'Burns up to 2 cards out of your deck for the rest of the run.',
    effect: { kind: 'burn' }, form: 'stone', color: '#d9a426', weight: 2,
  },
  quicksilver: {
    id: 'quicksilver', name: 'Quicksilver', cost: 5, targets: 1, verb: 'Split',
    rule: 'Splits a card into two identical copies. The new one is shuffled into your deck.',
    effect: { kind: 'copy' }, form: 'vial', color: '#c9d2da', weight: 1.5,
  },
  'gold-leaf': treat('gold-leaf', 'Gold Leaf', 'gilded', 2, 3, '#e8b931', 'leaf'),
  'etching-acid': treat('etching-acid', 'Etching Acid', 'etched', 2, 3, '#8fd14f'),
  'rune-ink': treat('rune-ink', 'Rune Ink', 'runed', 2, 3, '#b3283a'),
  'molten-glass': treat('molten-glass', 'Molten Glass', 'crystal', 1, 4, '#9fe3f0'),
};

export const REAGENT_LIST = Object.values(REAGENTS);

/**
 * Whether applying the reagent would change this card. On the Nacre Deck, Salts of a card's
 * current element still matter: they fix it in place.
 */
export function canApply(reagent: ReagentDef, card: CardSpec, deck: DeckId = 'vellum'): boolean {
  const e = reagent.effect;
  switch (e.kind) {
    case 'infuse':
      return card.element !== e.element || (deck === 'nacre' && !card.infused);
    case 'whet':
      return card.rank < 14;
    case 'treat':
      return card.treatment !== e.treatment || Boolean(card.cracked);
    default:
      return true;
  }
}

export type DeckChange =
  | { kind: 'revise'; uid: string; card: CardSpec }
  | { kind: 'remove'; uid: string }
  | { kind: 'add'; card: CardSpec; from: string };

/** Applies a reagent to deck cards by uid. Returns the new deck and what changed. */
export function applyReagent(
  template: CardSpec[],
  reagent: ReagentDef,
  uids: string[],
  deck: DeckId = 'vellum'
): { template: CardSpec[]; changes: DeckChange[] } {
  const e = reagent.effect;
  const changes: DeckChange[] = [];
  let next = [...template];
  for (const uid of uids.slice(0, reagent.targets)) {
    const card = next.find((c) => c.uid === uid);
    // The Nacre Deck's base element isn't the one on the table, so Salts always take there.
    const fixesNacre = deck === 'nacre' && e.kind === 'infuse';
    if (!card || (!fixesNacre && !canApply(reagent, card))) continue;
    if (e.kind === 'burn') {
      next = next.filter((c) => c.uid !== uid);
      changes.push({ kind: 'remove', uid });
      continue;
    }
    if (e.kind === 'copy') {
      const copy = { ...card, uid: nextUid(next) };
      next.push(copy);
      changes.push({ kind: 'add', card: copy, from: uid });
      continue;
    }
    const revised: CardSpec =
      e.kind === 'infuse' ? { ...card, element: e.element, infused: true }
      : e.kind === 'whet' ? { ...card, rank: (card.rank + 1) as CardRank }
      : { ...card, treatment: e.treatment, cracked: undefined };
    next = next.map((c) => (c.uid === uid ? revised : c));
    changes.push({ kind: 'revise', uid, card: revised });
  }
  return { template: next, changes };
}

/** What a scored Crystal does to the deck: a fresh one cracks, a cracked one shatters. */
export function crystalChanges(template: CardSpec[], crystals: { uid: string; crystal: 'crack' | 'shatter' }[]): {
  template: CardSpec[];
  changes: DeckChange[];
} {
  let next = template;
  const changes: DeckChange[] = [];
  for (const { uid, crystal } of crystals) {
    const card = next.find((c) => c.uid === uid);
    if (!card) continue;
    if (crystal === 'shatter') {
      next = next.filter((c) => c.uid !== uid);
      changes.push({ kind: 'remove', uid });
    } else {
      const revised = { ...card, cracked: true };
      next = next.map((c) => (c.uid === uid ? revised : c));
      changes.push({ kind: 'revise', uid, card: revised });
    }
  }
  return { template: next, changes };
}

/**
 * Carries deck changes into the fight in progress. A deck card can be drawn more than once
 * after a reshuffle, so every copy of it changes. New cards are shuffled into the draw pile.
 * The Nacre Deck redraws elements each fight, so a card keeps this fight's element unless infused.
 */
export function reviseFight(
  cards: { hand: ArcanaCard[]; deck: ArcanaCard[] },
  changes: DeckChange[],
  random = Math.random
): { hand: ArcanaCard[]; deck: ArcanaCard[] } {
  let { hand, deck } = cards;
  for (const change of changes) {
    if (change.kind === 'remove') {
      hand = hand.filter((c) => c.uid !== change.uid);
      deck = deck.filter((c) => c.uid !== change.uid);
    } else if (change.kind === 'revise') {
      const revise = (c: ArcanaCard) => 
        c.uid === change.uid
          ? { ...change.card, id: c.id, element: change.card.infused ? change.card.element : c.element }
          : c;
      hand = hand.map(revise);
      deck = deck.map(revise);
    } else {
      const at = Math.floor(random() * (deck.length + 1));
      const original = [...hand, ...deck].find((c) => c.uid === change.from);
      const copy = drawnCopy({ ...change.card, element: original?.element ?? change.card.element }, random);
      deck = [...deck.slice(0, at), copy, ...deck.slice(at)];
    }
  }
  return { hand, deck };
}

export interface ApothecaryOffer {
  id: string;
  reagent: ReagentId;
  cost: number;
  purchased: boolean;
}

/** Two different reagents, weighted so the four Salts together appear about as often as one treatment. */
export function stockApothecary(random = Math.random, count = APOTHECARY_OFFERS): ApothecaryOffer[] {
  const pool = [...REAGENT_LIST];
  const picked: ReagentDef[] = [];
  while (picked.length < count && pool.length) {
    const total = pool.reduce((sum, r) => sum + r.weight, 0);
    let roll = random() * total;
    const index = pool.findIndex((r) => (roll -= r.weight) < 0);
    picked.push(...pool.splice(index < 0 ? pool.length - 1 : index, 1));
  }
  return shuffle(picked, random).map((r) => ({
    id: `${r.id}-${random().toString(36).slice(2, 7)}`,
    reagent: r.id,
    cost: r.cost,
    purchased: false,
  }));
}
