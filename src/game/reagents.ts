import { oneOf } from './list.ts';
import { ELEMENT_LIST, ELEMENTS } from './data.ts';
import { drawnCopy, nextUid, shuffle } from './decks.ts';
import { COPPER_GOLD, CRYSTAL_X, ETCHED_POWER, FOSSIL_POWER, GILDED_GOLD, PINS, RUNED_MULT, TALISMAN_X, treatmentLabel } from './treatments.ts';
import type { ArcanaCard, CardRank, CardSpec, DeckId, ElementType, Pin, Treatment } from './types.ts';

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
  | 'molten-glass'
  | 'alembic'
  | 'petrifying-draught'
  | 'chimera-blood'
  | 'warding-thread'
  | 'brass-pin'
  | 'copper-pin'
  | 'iron-pin'
  | 'silver-pin';

export type ReagentEffect =
  | { kind: 'infuse'; element: ElementType }
  | { kind: 'whet' }
  | { kind: 'burn' }
  | { kind: 'copy' }
  /** The first card chosen becomes a copy of the second. */
  | { kind: 'distil' }
  | { kind: 'treat'; treatment: Treatment }
  | { kind: 'pin'; pin: Pin };

/** How the reagent is drawn until it has art: a vial of liquid, a stone, a booklet of leaf… */
type ReagentForm = 'vial' | 'stone' | 'leaf' | 'alembic' | 'spool' | 'pin';

export interface ReagentDef {
  id: ReagentId;
  name: string;
  cost: number;
  /** Most cards it can be applied to at once. */
  targets: number;
  /** Fewest cards it needs, if more than one. */
  needs?: number;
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
const APOTHECARY_OFFERS = 2;

const upTo = (targets: number) => (targets === 1 ? 'a card' : `up to ${targets} cards`);

const start = (cards: string) => (cards === upTo(1) ? 'A card gives' : `Up${cards.slice(2)} give`);
/** What a treatment does, in one sentence. It names those that Curios ask for by name, and only those. */
const TREATS: Record<Treatment, (cards: string) => string> = {
  gilded: (cards) => `Gild ${cards} to earn {g:$${GILDED_GOLD}} when scored`,
  etched: (cards) => `${start(cards)} {b:+${ETCHED_POWER} Power} when scored`,
  runed: (cards) => `${start(cards)} {r:+${RUNED_MULT} Mult} when scored`,
  crystal: (cards) => `Turn ${cards} to Crystal\nGives {r:×${CRYSTAL_X} Mult} twice, then {k:Shatters}`,
  fossil: (cards) => `Turn ${cards} to Fossil for {b:+${FOSSIL_POWER} Power}\nAlways scores, but has no rank or element`,
  chimera: (cards) => `${cards === upTo(1) ? 'A card becomes' : `Up${cards.slice(2)} become`} every element at once`,
  talisman: (cards) => `Make ${cards} ${cards === upTo(1) ? 'a Talisman' : 'Talismans'} for {r:×${TALISMAN_X} Mult} while {k:Held}`,
};
const PINNED: Record<Pin, (cards: string) => string> = {
  brass: (cards) => `Pin ${cards} to score again, but Curios count it once`,
  copper: (cards) => `Pin ${cards} to earn {g:$${COPPER_GOLD}} when discarded`,
  iron: (cards) => `Pin ${cards} to always start in your opening hand`,
  silver: (cards) => `Pin ${cards} to level up your winning hand if {k:Held}`,
};

/** What a reagent does to this many cards. A trophy reaches more of them than the same reagent from a jar. */
function ruleFor(effect: ReagentEffect, targets: number): string {
  switch (effect.kind) {
    case 'infuse': return `Infuse ${upTo(targets)} with {e:${effect.element}}`;
    case 'whet': return `Raise ${upTo(targets)} by 1 rank`;
    case 'burn': return `{k:Burn} ${upTo(targets)} from your deck`;
    case 'copy': return targets === 1
      ? 'Split 1 card into two {k:Copies}'
      : `Split ${upTo(targets)} into two {k:Copies} each`;
    case 'distil': return 'Turn the first card into a {k:Copy} of the second';
    case 'treat': return TREATS[effect.treatment](upTo(targets));
    case 'pin': return PINNED[effect.pin](upTo(targets));
  }
}

const salts = (id: ReagentId, element: ElementType, name: string): ReagentDef => ({
  id,
  name,
  cost: 3,
  targets: 3,
  verb: 'Infuse',
  rule: ruleFor({ kind: 'infuse', element }, 3),
  effect: { kind: 'infuse', element },
  form: 'vial',
  color: ELEMENTS[element].color,
  weight: 0.5,
});

const treat = (id: ReagentId, name: string, treatment: Treatment, targets: number, cost: number, color: string, form: ReagentForm = 'vial', weight = 2): ReagentDef => ({
  id,
  name,
  cost,
  targets,
  verb: 'Apply',
  rule: ruleFor({ kind: 'treat', treatment }, targets),
  effect: { kind: 'treat', treatment },
  form,
  color,
  weight,
});

const pin = (id: ReagentId, pin: Pin, cost: number, color: string): ReagentDef => ({
  id,
  name: PINS[pin].name,
  cost,
  targets: 1,
  verb: 'Pin',
  rule: ruleFor({ kind: 'pin', pin }, 1),
  effect: { kind: 'pin', pin },
  form: 'pin',
  color,
  weight: 1,
});

export const REAGENTS: Record<ReagentId, ReagentDef> = {
  'ember-salts': salts('ember-salts', 'fire', 'Ember Salts'),
  'rime-salts': salts('rime-salts', 'frost', 'Rime Salts'),
  'verdant-salts': salts('verdant-salts', 'nature', 'Verdant Salts'),
  'aether-salts': salts('aether-salts', 'arcane', 'Aether Salts'),
  whetstone: {
    id: 'whetstone', name: 'Whetstone', cost: 3, targets: 2, verb: 'Sharpen',
    rule: ruleFor({ kind: 'whet' }, 2),
    effect: { kind: 'whet' }, form: 'stone', color: '#8d9399', weight: 2,
  },
  brimstone: {
    id: 'brimstone', name: 'Brimstone', cost: 3, targets: 2, verb: 'Burn',
    rule: ruleFor({ kind: 'burn' }, 2),
    effect: { kind: 'burn' }, form: 'stone', color: '#d9a426', weight: 2,
  },
  quicksilver: {
    id: 'quicksilver', name: 'Quicksilver', cost: 5, targets: 1, verb: 'Split',
    rule: ruleFor({ kind: 'copy' }, 1),
    effect: { kind: 'copy' }, form: 'vial', color: '#c9d2da', weight: 1.5,
  },
  'gold-leaf': treat('gold-leaf', 'Gold Leaf', 'gilded', 2, 3, '#e8b931', 'leaf'),
  'etching-acid': treat('etching-acid', 'Etching Acid', 'etched', 2, 3, '#58b4e8'),
  'rune-ink': treat('rune-ink', 'Rune Ink', 'runed', 2, 3, '#b3283a'),
  'molten-glass': treat('molten-glass', 'Molten Glass', 'crystal', 1, 4, '#9fe3f0'),
  'petrifying-draught': treat('petrifying-draught', 'Petrifying Draught', 'fossil', 1, 4, '#9a958a', 'vial', 1),
  'chimera-blood': treat('chimera-blood', 'Chimera Blood', 'chimera', 1, 6, '#a04bd1', 'vial', 1),
  'warding-thread': treat('warding-thread', 'Warding Thread', 'talisman', 1, 4, '#c63a4a', 'spool', 1),
  alembic: {
    id: 'alembic', name: 'Alembic', cost: 4, targets: 2, needs: 2, verb: 'Distill',
    rule: ruleFor({ kind: 'distil' }, 2),
    effect: { kind: 'distil' }, form: 'alembic', color: '#e59a5c', weight: 1.5,
  },
  'brass-pin': pin('brass-pin', 'brass', 5, '#dcae4a'),
  'copper-pin': pin('copper-pin', 'copper', 3, '#d0764a'),
  'iron-pin': pin('iron-pin', 'iron', 4, '#7d8790'),
  'silver-pin': pin('silver-pin', 'silver', 5, '#a8b9d0'),
};

/** The Salts that turn a card to each element. */
export const SALTS_OF: Record<ElementType, ReagentId> = {
  fire: 'ember-salts', frost: 'rime-salts', nature: 'verdant-salts', arcane: 'aether-salts',
};

export const REAGENT_LIST = Object.values(REAGENTS);

/** Sold from the day the Apothecary opens. The rest are unlocked one by one. */
export const STARTING_REAGENTS: ReagentId[] = [
  'ember-salts', 'rime-salts', 'verdant-salts', 'aether-salts', 'whetstone', 'brimstone', 'quicksilver',
  'gold-leaf', 'etching-acid', 'rune-ink', 'molten-glass',
];

/**
 * Whether applying the reagent would change this card. On the Nacre Deck, Salts of a card's
 * current element still matter: they fix it in place.
 */
export function canApply(reagent: ReagentDef, card: CardSpec, deck: DeckId = 'vellum'): boolean {
  const e = reagent.effect;
  switch (e.kind) {
    case 'infuse':
      // Stone takes no dye, and a Chimera is every element already.
      if (card.treatment === 'fossil' || card.treatment === 'chimera') return false;
      return card.element !== e.element || Boolean(card.pale) || (deck === 'nacre' && !card.infused);
    case 'whet':
      return card.rank < 14 && card.treatment !== 'fossil';
    case 'treat':
      // Petrifying can't be undone by painting over it.
      return card.treatment !== 'fossil' && (card.treatment !== e.treatment || Boolean(card.cracked));
    case 'pin':
      return card.pin !== e.pin;
    default:
      return true;
  }
}

/** One rank higher. A card that has rotted in hand may be an Ace in the deck, which goes no higher. */
const raisedRank = (rank: CardRank) => Math.min(14, rank + 1) as CardRank;

export type DeckChange =
  /**
   * With `from`, it became a copy of that card. `dyed` is what Salts did, the one change that sets the element in a fight,
   * and `raised` is what a Whetstone did, the one change that moves the rank.
   */
  | { kind: 'revise'; uid: string; card: CardSpec; from?: string; dyed?: boolean; raised?: boolean }
  | { kind: 'remove'; uid: string }
  | { kind: 'add'; card: CardSpec; from: string };

/**
 * Applies a reagent to deck cards by uid. Returns the new deck and what changed.
 * `suits` says which cards it can change. In a fight that depends on the card in hand, which an enemy may have dyed.
 */
export function applyReagent(
  template: CardSpec[],
  reagent: ReagentDef,
  uids: string[],
  deck: DeckId = 'vellum',
  suits = (card: CardSpec) => canApply(reagent, card, deck)
): { template: CardSpec[]; changes: DeckChange[] } {
  const e = reagent.effect;
  const changes: DeckChange[] = [];
  let next = [...template];
  if (uids.length < (reagent.needs ?? 1)) return { template, changes };
  if (e.kind === 'distil') {
    const [to, from] = uids.map((uid) => template.find((c) => c.uid === uid));
    if (!to || !from || to === from) return { template, changes };
    const card = { ...from, uid: to.uid };
    return {
      template: template.map((c) => (c === to ? card : c)),
      changes: [{ kind: 'revise', uid: to.uid, card, from: from.uid }],
    };
  }
  for (const uid of Array.from(new Set(uids)).slice(0, reagent.targets)) {
    const card = next.find((c) => c.uid === uid);
    if (!card || !suits(card)) continue;
    if (e.kind === 'burn') {
      if (next.length <= 1) continue;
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
      : e.kind === 'whet' ? { ...card, rank: raisedRank(card.rank) }
      : e.kind === 'pin' ? { ...card, pin: e.pin }
      : { ...card, treatment: e.treatment, cracked: undefined };
    next = next.map((c) => (c.uid === uid ? revised : c));
    changes.push({ kind: 'revise', uid, card: revised, ...(e.kind === 'infuse' && { dyed: true }), ...(e.kind === 'whet' && { raised: true }) });
  }
  return { template: next, changes };
}

/** What these cards would lose to the reagent, said before it is used, since a card holds one treatment and one pin. */
export function replacedBy(reagent: ReagentDef, cards: CardSpec[]): string {
  const lost = cards.flatMap((c) => (reagent.effect.kind === 'treat' ? treatmentLabel(c) : reagent.effect.kind === 'pin' && c.pin ? PINS[c.pin].name : null) ?? []);
  return lost.length ? `Replaces ${[...new Set(lost)].join(' and ')}` : '';
}

/** How a chosen card will look, before the reagent is used. Nothing changes until it is. `second` is the one an Alembic copies. */
export function previewOn<T extends CardSpec>(reagent: ReagentDef, card: T, second?: CardSpec): T {
  const e = reagent.effect;
  switch (e.kind) {
    case 'infuse': return { ...card, element: e.element, pale: undefined };
    case 'whet': return { ...card, rank: raisedRank(card.rank) };
    case 'treat': return { ...card, treatment: e.treatment, cracked: undefined };
    case 'pin': return { ...card, pin: e.pin };
    case 'distil': return second ? { ...card, rank: second.rank, element: second.element, treatment: second.treatment, cracked: second.cracked, pin: second.pin, bonusPower: second.bonusPower } : card;
    default: return card;
  }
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
      if (next.length <= 1) continue;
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
 * Carries deck changes into the fight in progress across hand, draw pile and discard pile.
 * New cards are shuffled into the draw pile. The Nacre Deck redraws elements each fight and
 * some enemies dye or rot cards, so a card keeps this fight's element unless Salts change it, and its rank unless
 * a Whetstone does.
 */
export function reviseFight(
  cards: { hand: ArcanaCard[]; deck: ArcanaCard[]; discard?: ArcanaCard[] },
  changes: DeckChange[],
  random = Math.random
): { hand: ArcanaCard[]; deck: ArcanaCard[]; discard: ArcanaCard[] } {
  let { hand, deck } = cards;
  let discard = cards.discard ?? [];
  for (const change of changes) {
    if (change.kind === 'remove') {
      hand = hand.filter((c) => c.uid !== change.uid);
      deck = deck.filter((c) => c.uid !== change.uid);
      discard = discard.filter((c) => c.uid !== change.uid);
    } else if (change.kind === 'revise') {
      const source = change.from && [...hand, ...deck, ...discard].find((c) => c.uid === change.from);
      const revise = (c: ArcanaCard): ArcanaCard => {
        if (c.uid !== change.uid) return c;
        const { element, rank, pale } = source || c;
        return {
          ...change.card,
          id: c.id,
          rank: change.raised ? raisedRank(rank) : rank,
          element: change.dyed ? change.card.element : element,
          ...(pale && !change.dyed && { pale }),
        };
      };
      hand = hand.map(revise);
      deck = deck.map(revise);
      discard = discard.map(revise);
    } else {
      const at = Math.floor(random() * (deck.length + 1));
      const original = [...hand, ...deck, ...discard].find((c) => c.uid === change.from);
      const { element, rank, pale } = original ?? change.card;
      const copy = drawnCopy({ ...change.card, element, rank, ...(pale && { pale }) }, random);
      deck = [...deck.slice(0, at), copy, ...deck.slice(at)];
    }
  }
  return { hand, deck, discard };
}

const TROPHY_TARGETS: Partial<Record<ReagentEffect['kind'], number>> = { infuse: 4, whet: 3, copy: 2, pin: 2 };
const TROPHY_OFFERS = 3;

/** What an act's second enemy leaves behind works as the reagent does, on more cards at once. */
export function trophyOf(id: ReagentId): ReagentDef {
  const base = REAGENTS[id];
  const targets = TROPHY_TARGETS[base.effect.kind] ?? base.targets + 1;
  return { ...base, targets, rule: ruleFor(base.effect, targets) };
}

/** Three changes to choose from, of three kinds: no two Salts together, and no two Pins. */
export function stockTrophy(unlocked: string[], random = Math.random): ReagentId[] {
  // Burning and distilling take cards away, and a trophy only adds.
  const pool = REAGENT_LIST.filter((r) => unlocked.includes(r.id) && r.effect.kind !== 'burn' && r.effect.kind !== 'distil');
  const picked: ReagentDef[] = [];
  const take = (from: ReagentDef[]) => {
    const total = from.reduce((sum, r) => sum + r.weight, 0);
    let roll = random() * total;
    const next = from.find((r) => (roll -= r.weight) < 0) ?? from.at(-1);
    if (next) picked.push(next);
    return Boolean(next);
  };
  while (picked.length < TROPHY_OFFERS) {
    const left = pool.filter((r) => !picked.includes(r) &&
      (r.effect.kind === 'treat' || !picked.some((p) => p.effect.kind === r.effect.kind)));
    if (!take(left)) break;
  }
  return picked.map((r) => r.id);
}

export interface ApothecaryOffer {
  id: string;
  reagent: ReagentId;
  cost: number;
  purchased: boolean;
}

/** A card already treated or pinned, ready to join the deck. It is won, and only the Porcelain Deck finds them for sale. */
export interface Specimen {
  id: string;
  card: Omit<CardSpec, 'uid'>;
  cost: number;
  purchased: boolean;
}

/** Some hold a pin as well as a treatment, once pins are unlocked. */
const SPECIMEN_PIN_CHANCE = 0.3;

/** A prepared card, in ways the player has unlocked. Any rank is as likely as another. */
export function stockSpecimen(
  unlocked: string[],
  random = Math.random,
  guaranteedPin = false
): Specimen {
  const pick = <T>(items: T[]) => items[Math.floor(random() * items.length)];
  const known = REAGENT_LIST.filter((r) => unlocked.includes(r.id));
  const treatment = pick(known.flatMap((r) => (r.effect.kind === 'treat' ? [r.effect.treatment] : [])));
  const pins = known.flatMap((r) => (r.effect.kind === 'pin' ? [r.effect.pin] : []));
  const pin = pins.length && (guaranteedPin || random() < SPECIMEN_PIN_CHANCE) ? pick(pins) : undefined;
  const rare = treatment === 'fossil' || treatment === 'chimera' || treatment === 'talisman';
  return {
    id: `specimen-${random().toString(36).slice(2, 7)}`,
    card: {
      rank: (2 + Math.floor(random() * 13)) as CardRank,
      element: oneOf(ELEMENT_LIST, random),
      treatment,
      ...(pin && { pin }),
    },
    cost: 3 + (rare ? 1 : 0) + (pin ? 2 : 0),
    purchased: false,
  };
}

/** Two different reagents, weighted so the four Salts together appear about as often as one treatment. */
export function stockApothecary(
  unlocked: string[],
  random = Math.random,
  count = APOTHECARY_OFFERS,
  discount = 0
): ApothecaryOffer[] {
  const pool = REAGENT_LIST.filter((r) => unlocked.includes(r.id));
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
    cost: Math.max(1, r.cost - discount),
    purchased: false,
  }));
}
