import type { ChallengeId, DeckId } from './types.ts';

export interface ChallengeDef {
  id: ChallengeId;
  name: string;
  deck: DeckId;
  rule: string;
}

/** Curated rule-twisting runs, available after a first win. */
export const CHALLENGES: ChallengeDef[] = [
  {
    id: 'glass-menagerie',
    name: 'Glass Menagerie',
    deck: 'vellum',
    rule: "Start with 8 Crystal cards and Glazier's Kiln. Hold at most 3 Curios.",
  },
  {
    id: 'gilded-cage',
    name: 'Gilded Cage',
    deck: 'vellum',
    rule: 'Start with $20 and Gilded Purse. Fights pay no base gold bounty.',
  },
  {
    id: 'shifting-table',
    name: 'Shifting Table',
    deck: 'nacre',
    rule: 'Elements redraw each fight as on Nacre, and every opponent has the Shifting trait.',
  },
  {
    id: 'minimalist',
    name: 'Minimalist',
    deck: 'vellum',
    rule: 'Start with 28 cards (8 through Ace) and 3 plays per fight.',
  },
  {
    id: 'all-in',
    name: 'All In',
    deck: 'vellum',
    rule: "Every Normal and Elite fight has Raised Stakes locked on. Start with Gambler's Mark.",
  },
];

export const CHALLENGE_BY_ID = Object.fromEntries(CHALLENGES.map((c) => [c.id, c])) as Record<ChallengeId, ChallengeDef>;
