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
    rule: 'Start with $20 and Bottomless Purse. Fights pay no base bounty.',
  },
  {
    id: 'shifting-table',
    name: 'Shifting Table',
    deck: 'nacre',
    rule: 'Every element is redrawn each fight. Every opponent swaps its weakness and resistance after each play.',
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
    rule: "Opponents before a Boss have a third more health and another trait, but pay more. Start with Gambler's Mark.",
  },
  {
    id: 'alchemists-gambit',
    name: "Alchemist's Gambit",
    deck: 'porcelain',
    rule: "Start with Alchemist's Mortar, 2 reagents and $8. Hold at most 3 Curios.",
  },
  {
    id: 'steady-hand',
    name: 'Steady Hand',
    deck: 'vellum',
    rule: 'Start with Winding Key and Sundial. Every 3 discards in a fight restore 1 play.',
  },
  {
    id: 'royal-court',
    name: 'Royal Court',
    deck: 'iron',
    rule: 'Start with 20 cards (10 through Ace), Royal Summons and Royal Decree.',
  },
  {
    id: 'hall-of-mirrors',
    name: 'Hall of Mirrors',
    deck: 'vellum',
    rule: 'Start with Enchanted Mirror and Wax Seal. Curios cost $2 more.',
  },
  {
    id: 'high-roller',
    name: 'High Roller',
    deck: 'vellum',
    rule: 'Start with $15 and Minting Die. Interest pays up to $8, and the shop offers one fewer Curio.',
  },
];

export const CHALLENGE_BY_ID = Object.fromEntries(CHALLENGES.map((c) => [c.id, c])) as Record<ChallengeId, ChallengeDef>;
