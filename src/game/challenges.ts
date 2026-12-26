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
  {
    id: 'alchemists-gambit',
    name: "Alchemist's Gambit",
    deck: 'porcelain',
    rule: "Start with Alchemist's Mortar, 2 Reagents, and $8. Hold at most 3 Curios.",
  },
  {
    id: 'steady-hand',
    name: 'Steady Hand',
    deck: 'vellum',
    rule: 'Start with Clockwork Key and Dawn Dial. 0 Discards, 6 Plays per fight.',
  },
  {
    id: 'royal-court',
    name: 'Royal Court',
    deck: 'iron',
    rule: 'Start with Courtly Bell and Royal Decree. Only 10 through Ace in your deck (20 cards).',
  },
  {
    id: 'hall-of-mirrors',
    name: 'Hall of Mirrors',
    deck: 'vellum',
    rule: 'Start with Mirror Frame and Wax Seal. Curios cost $2 more.',
  },
  {
    id: 'high-roller',
    name: 'High Roller',
    deck: 'vellum',
    rule: 'Start with $15 and Minting Die. Interest cap rises to $8, but shops offer 1 fewer Curio.',
  },
];

export const CHALLENGE_BY_ID = Object.fromEntries(CHALLENGES.map((c) => [c.id, c])) as Record<ChallengeId, ChallengeDef>;
