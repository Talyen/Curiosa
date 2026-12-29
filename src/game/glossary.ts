import { POKER_HAND_DEFS } from './pokerEngine.ts';
import { TREATMENTS } from './treatments.ts';

/** Every poker hand by name, one or several of them. Longer names come first, so a Straight Flush is one hand and not two. */
const HAND_NAME = new RegExp(`\\b((?:${Object.values(POKER_HAND_DEFS).map((d) => d.name).sort((a, b) => b.length - a.length).join('|')})(?:e?s)?)\\b`);

/** Copy cut at its poker hands. Every second piece is a hand's name, so rules never have to mark one. */
export const splitAtHands = (text: string): string[] => text.split(HAND_NAME);

/** Words a rule uses that nothing on the table explains, defined under the rule. Each is one more thing to learn, so a new one takes another's place. */
export const KEYWORD_GLOSSARY: Record<string, string> = {
  Solo: 'A Play of exactly 1 card.',
  Court: 'A Play of 2+ Face cards (J, Q, K), no others.',
  Kindred: '3+ scoring cards of one rank.',
  Pure: 'Every card shares one element.',
  Held: 'Cards kept in your hand when you Play.',
  Streak: 'Consecutive Plays meeting the condition.',
};

/** What a marked word means: one of the six, or a treatment, which a rule can name before the player has met one. */
export function meaningOf(word: string): { term: string; note: string } | undefined {
  if (word in KEYWORD_GLOSSARY) return { term: word, note: KEYWORD_GLOSSARY[word]! };
  const treatment = Object.values(TREATMENTS).find((t) => word === t.name || word === `${t.name}s`);
  if (!treatment) return undefined;
  const note = treatment.id === 'talisman' ? `A card tied with red thread. ${treatment.rule}` : treatment.rule;
  return { term: treatment.name, note };
}
