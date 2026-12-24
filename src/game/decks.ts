import { ELEMENT_LIST } from './data.ts';
import { hasTrait } from './traits.ts';
import { isChanged } from './treatments.ts';
import type { ArcanaCard, CardRank, CardSpec, DeckId, ElementType, Enemy } from './types.ts';

export interface DeckDef {
  id: DeckId;
  name: string;
  /** The material and design of the painted card back. */
  back: string;
  /** The deck's one rule, in plain words. */
  rule: string;
}

export const DECKS: DeckDef[] = [
  {
    id: 'vellum',
    name: 'Vellum Deck',
    back: 'Plain cream vellum with a thin ink border',
    rule: 'The standard 52 cards.',
  },
  {
    id: 'lodestone',
    name: 'Lodestone Deck',
    back: 'Twin ravens circling a star veined with one element’s color',
    rule: '18 of its 52 cards are one element, drawn at random for each run. Flushes come easily, but an enemy that resists it is dangerous.',
  },
  {
    id: 'reliquary',
    name: 'Reliquary Deck',
    back: 'Carved wood with a small glass window',
    rule: 'Starts with a random common Curio and no gold. Holds 4 Curios instead of 5, and the shop offers one fewer.',
  },
  {
    id: 'marginalia',
    name: 'Marginalia Deck',
    back: 'Pages of handwritten notes and diagrams',
    rule: 'Tomes cost $2 less, and every shop offers a third. Curios cost $1 more.',
  },
  {
    id: 'nacre',
    name: 'Nacre Deck',
    back: 'Iridescent mother-of-pearl',
    rule: 'Every card’s element is redrawn at the start of each fight, unless Salts have fixed it.',
  },
  {
    id: 'iron',
    name: 'Iron Deck',
    back: 'Riveted black iron',
    rule: '3 plays per fight instead of 4. Every hand starts with half again as much Mult.',
  },
  {
    id: 'porcelain',
    name: 'Porcelain Deck',
    back: 'Glazed white porcelain with cobalt apothecary scrollwork',
    rule: 'Holds 3 reagents instead of 2, reagents cost $1 less, and every shop offers a specimen. Curios and Tomes cost $1 more.',
  },
];

export const DECK_BY_ID = Object.fromEntries(DECKS.map((d) => [d.id, d])) as Record<DeckId, DeckDef>;

const RANKS: CardRank[] = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];

export function shuffle<T>(items: T[], random = Math.random): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

type Face = Omit<CardSpec, 'uid'>;

function standardCards(elements: ElementType[] = ELEMENT_LIST): Face[] {
  return elements.flatMap((element) => RANKS.map((rank) => ({ rank, element })));
}

const withUids = (cards: Face[]): CardSpec[] => cards.map((c, i) => ({ ...c, uid: `c${i}` }));

/** A uid no card in the deck has used. */
export function nextUid(template: CardSpec[]): string {
  const used = template.map((c) => Number(c.uid.slice(1))).filter(Number.isFinite);
  return `c${used.length ? Math.max(...used) + 1 : 0}`;
}

export function randomElement(random = Math.random): ElementType {
  return ELEMENT_LIST[Math.floor(random() * ELEMENT_LIST.length)];
}

/**
 * The cards a run starts with. It stays the same for the whole run.
 * The Lodestone Deck takes its element from the deck table, where the player saw it.
 */
export function createDeckTemplate(deck: DeckId, random = Math.random, attunement?: ElementType): CardSpec[] {
  if (deck !== 'lodestone') return withUids(standardCards());
  const attuned = attunement ?? randomElement(random);
  const extra = shuffle(standardCards([attuned]), random).slice(0, 5);
  const others = shuffle(standardCards(ELEMENT_LIST.filter((e) => e !== attuned)), random).slice(0, 34);
  return withUids([...standardCards([attuned]), ...extra, ...others]);
}

/** A fresh draw of a deck card, with an id unique to this fight. */
export function drawnCopy(card: CardSpec, random = Math.random): ArcanaCard {
  return { ...card, id: `${card.uid}-${random().toString(36).slice(2, 8)}` };
}

/**
 * A shuffled deck for one fight, after the deck's rule and the enemy's traits.
 * Cards with an Anchor Pin (id `iron`) are on top, so they are in the opening hand.
 */
export function buildFightDeck(
  template: CardSpec[],
  deck: DeckId,
  enemy?: Enemy,
  random = Math.random
): ArcanaCard[] {
  let cards = template.map((card) =>
    deck === 'nacre' && !card.infused
      ? { ...card, element: ELEMENT_LIST[Math.floor(random() * ELEMENT_LIST.length)] }
      : card
  );
  if (enemy && hasTrait(enemy, 'elusive')) {
    // Changed cards are the player's investment; a coin flip doesn't take them.
    const weak = shuffle(cards.filter((c) => c.element === enemy.weakness && !isChanged(c)), random);
    const removed = new Set(weak.slice(0, Math.floor(weak.length / 2)));
    cards = cards.filter((c) => !removed.has(c));
  }
  return shuffle(cards.map((c) => drawnCopy(c, random)), random)
    .sort((a, b) => Number(b.pin === 'iron') - Number(a.pin === 'iron'));
}
