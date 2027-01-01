import { POKER_HAND_DEFS } from './pokerEngine.ts';
import { TALISMAN_X, TREATMENTS } from './treatments.ts';

/** Every poker hand by name, one or several of them. Longer names come first, so a Straight Flush is one hand and not two. */
const HAND_NAME = new RegExp(`\\b((?:${Object.values(POKER_HAND_DEFS).map((d) => d.name).sort((a, b) => b.length - a.length).join('|')})(?:e?s)?)\\b`);

/** Copy cut at its poker hands. Every second piece is a hand's name, so rules never have to mark one. */
export const splitAtHands = (text: string): string[] => text.split(HAND_NAME);

/** The illustrated terms in How to Play. Each is one more thing to learn, so six is the most, and after that a new one takes another's place. */
export const KEYWORD_GLOSSARY = {
  Solo: 'A Play of exactly 1 card.',
  Face: 'A Jack, Queen or King.',
  Pure: 'All cards played or discarded together share an element.',
  Held: 'Cards kept in your hand when you Play.',
};

export type Keyword = keyof typeof KEYWORD_GLOSSARY;

/** Only remind players of unfamiliar conditions and treatments worth explaining at the choice. */
export function meaningOf(word: string): { term: string; note: string } | undefined {
  if (Object.hasOwn(KEYWORD_GLOSSARY, word)) {
    return { term: word, note: KEYWORD_GLOSSARY[word as Keyword] };
  }
  if (word === 'Talisman' || word === 'Talismans') {
    return { term: 'Talisman', note: `Keep a card tied with red thread in hand for {r:×${TALISMAN_X} Mult} on that play, before Curios add theirs.` };
  }
  if (word === 'Fossil' || word === 'Fossils') return { term: 'Fossil', note: TREATMENTS.fossil.rule };
  if (word === 'Crystal') return { term: word, note: TREATMENTS.crystal.rule };
  return undefined;
}
