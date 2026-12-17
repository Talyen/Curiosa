import { ELEMENT_LIST } from './data.ts';
import { hasTrait } from './traits.ts';
import type { ArcanaCard, CardRank, CardSpec, DeckId, ElementType, Enemy } from './types.ts';

export interface DeckDef {
  id: DeckId;
  name: string;
  /** What the card back looks like: art direction until the backs are painted. */
  back: string;
  /** The deck's one rule, in plain words. */
  rule: string;
}

export const DECKS: DeckDef[] = [
  {
    id: 'vellum',
    name: 'Vellum Deck',
    back: 'Plain cream vellum with a thin ink border',
    rule: 'The standard 52 cards. No rule.',
  },
  {
    id: 'lodestone',
    name: 'Lodestone Deck',
    back: 'Dark iron-grey stone veined with one element’s color',
    rule: '20 of its 52 cards are one element, drawn at random for each run. Flushes come easily, but an enemy that resists it is dangerous.',
  },
  {
    id: 'reliquary',
    name: 'Reliquary Deck',
    back: 'Carved wood with a small glass window',
    rule: 'Starts with a random common Curio and one extra Curio slot. The shop offers one fewer Curio.',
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
    rule: 'Every card’s element is redrawn at the start of each fight.',
  },
  {
    id: 'iron',
    name: 'Iron Deck',
    back: 'Riveted black iron',
    rule: '3 plays per fight instead of 4. Every hand starts with half again as much Mult.',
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

function standardCards(elements: ElementType[] = ELEMENT_LIST): CardSpec[] {
  return elements.flatMap((element) => RANKS.map((rank) => ({ rank, element })));
}

export function randomElement(random = Math.random): ElementType {
  return ELEMENT_LIST[Math.floor(random() * ELEMENT_LIST.length)];
}

/**
 * The cards a run starts with. It stays the same for the whole run.
 * The Lodestone Deck takes its element from the deck table, where the player saw it.
 */
export function createDeckTemplate(deck: DeckId, random = Math.random, attunement?: ElementType): CardSpec[] {
  if (deck !== 'lodestone') return standardCards();
  const attuned = attunement ?? randomElement(random);
  const extra = shuffle(standardCards([attuned]), random).slice(0, 7);
  const others = shuffle(standardCards(ELEMENT_LIST.filter((e) => e !== attuned)), random).slice(0, 32);
  return [...standardCards([attuned]), ...extra, ...others];
}

/** A shuffled deck for one fight, after the deck's rule and the enemy's traits. */
export function buildFightDeck(
  template: CardSpec[],
  deck: DeckId,
  enemy: Enemy,
  random = Math.random
): ArcanaCard[] {
  let cards = template.map((card) =>
    deck === 'nacre'
      ? { ...card, element: ELEMENT_LIST[Math.floor(random() * ELEMENT_LIST.length)] }
      : card
  );
  if (hasTrait(enemy, 'elusive')) {
    const weak = shuffle(cards.filter((c) => c.element === enemy.weakness), random);
    const removed = new Set(weak.slice(0, Math.floor(weak.length / 2)));
    cards = cards.filter((c) => !removed.has(c));
  }
  return shuffle(
    cards.map((c, i) => ({ ...c, id: `${c.element}-${c.rank}-${i}-${random().toString(36).slice(2, 7)}` })),
    random
  );
}
