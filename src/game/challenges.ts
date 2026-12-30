import type { ChallengeId, DeckId } from './types.ts';

export interface ChallengeDef {
  id: ChallengeId;
  name: string;
  deck: DeckId;
  rule: string;
  /** The Curio or deck its first win opens, which is also the only place it is offered. */
  opens: string;
}

/** Curated rule-twisting runs, available after a first win. Most lend what they open for the length of the run. */
export const CHALLENGES: ChallengeDef[] = [
  {
    id: 'shifting-table',
    name: 'Shifting Table',
    deck: 'nacre',
    rule: 'Every element is redrawn each fight. Every opponent swaps its weakness and resistance after each play.',
    opens: 'nacre',
  },
  {
    id: 'minimalist',
    name: 'Minimalist',
    deck: 'vellum',
    rule: 'Start with 28 cards (8 through Ace) and 2 plays per fight.',
    opens: 'carving-knife',
  },
  {
    id: 'all-in',
    name: 'All In',
    deck: 'vellum',
    rule: "Opponents before a Boss have a third more health and another trait, but pay more. Start with Gambler's Mark.",
    opens: 'wager-coin',
  },
  {
    id: 'alchemists-gambit',
    name: "Alchemist's Gambit",
    deck: 'porcelain',
    rule: "Start with Alchemist's Mortar. Hold at most 1 Curio.",
    opens: 'alchemists-mortar',
  },
];

export const CHALLENGE_BY_ID = Object.fromEntries(CHALLENGES.map((c) => [c.id, c])) as Record<ChallengeId, ChallengeDef>;
