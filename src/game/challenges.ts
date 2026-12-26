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
    rule: "Start: 8 Crystal cards, Glazier's Kiln. Max 3 Curios.",
  },
  {
    id: 'gilded-cage',
    name: 'Gilded Cage',
    deck: 'vellum',
    rule: 'Start: $20, Gilded Purse. Fights pay no base bounty.',
  },
  {
    id: 'shifting-table',
    name: 'Shifting Table',
    deck: 'nacre',
    rule: 'Elements redraw each fight. Every opponent swaps weakness and resistance after each Play.',
  },
  {
    id: 'minimalist',
    name: 'Minimalist',
    deck: 'vellum',
    rule: '28 cards (8 to Ace). 3 Plays.',
  },
  {
    id: 'all-in',
    name: 'All In',
    deck: 'vellum',
    rule: "Every Normal and Elite fight has Raised Stakes. Start: Gambler's Mark.",
  },
  {
    id: 'alchemists-gambit',
    name: "Alchemist's Gambit",
    deck: 'porcelain',
    rule: "Start: Alchemist's Mortar, 2 Reagents, $8. Max 3 Curios.",
  },
  {
    id: 'steady-hand',
    name: 'Steady Hand',
    deck: 'vellum',
    rule: 'Start: Clockwork Key, Dawn Dial. 0 Discards, 6 Plays.',
  },
  {
    id: 'royal-court',
    name: 'Royal Court',
    deck: 'iron',
    rule: 'Start: Courtly Bell, Royal Decree. 20 cards (10 to Ace).',
  },
  {
    id: 'hall-of-mirrors',
    name: 'Hall of Mirrors',
    deck: 'vellum',
    rule: 'Start: Mirror Frame, Wax Seal. Curios +$2.',
  },
  {
    id: 'high-roller',
    name: 'High Roller',
    deck: 'vellum',
    rule: 'Start: $15, Minting Die. Interest cap $8, -1 Shop Curio.',
  },
];

export const CHALLENGE_BY_ID = Object.fromEntries(CHALLENGES.map((c) => [c.id, c])) as Record<ChallengeId, ChallengeDef>;
