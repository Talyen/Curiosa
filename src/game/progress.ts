import { at } from './list.ts';
import { CHALLENGE_BY_ID, CHALLENGES } from './challenges.ts';
import { isFlushHand, RELIC_POOL } from './data.ts';
import { DECK_BY_ID, DECKS } from './decks.ts';
import { ROSTER } from './enemies.ts';
import { POKER_HAND_DEFS } from './pokerEngine.ts';
import { REAGENT_LIST, REAGENTS, type ReagentId, STARTING_REAGENTS } from './reagents.ts';
import { actName, MAX_OMEN, OMENS, ROMAN } from './rules.ts';
import type { ChallengeId, DeckId, EnemyTier, HandKind, TraitId } from './types.ts';

/**
 * Progress between runs. Unlocks only add options: nothing here may change a
 * number in the player's favor. See Docs/RunStructure.md.
 */

export type Mechanic = 'apothecary' | 'tomes' | 'traits' | 'omens';

const MECHANICS: Mechanic[] = ['apothecary', 'tomes', 'traits', 'omens'];
const ALL_ENEMY_IDS = ROSTER.map((e) => e.id);

export interface RunRecord {
  deck: DeckId;
  omen: number;
  won: boolean;
  /** 1-indexed act reached (3 for a standard win, 4+ for Endless). */
  act: number;
  bestDamage: number;
  finalHand?: HandKind;
  /** Whether opponents had traits, so a replay deals the same fights. */
  traits?: boolean;
  seed?: string;
  dailyDate?: string;
  /** The Curator Challenge it was, whose rules a replay needs. */
  challenge?: ChallengeId;
}

/** How a day's Daily Deal went on this device, over every try at it. */
export interface DailyRecord {
  date: string;
  tries: number;
  won: boolean;
  act: number;
  bestDamage: number;
}

export interface Profile {
  table?: string;
  version: 1;
  curios: string[];
  decks: DeckId[];
  reagents: ReagentId[];
  /** Highest difficulty level unlocked, 0–5. */
  omen: number;
  mechanics: Mechanic[];
  /** Enemy IDs defeated at least once, for the Cabinet Bestiary. */
  enemies: string[];
  /** Earned, but still under its cover in the Cabinet. It is only a surprise kept: everything here is already in play. */
  covered?: string[];
  stats: {
    runs: number;
    wins: number;
    deckWins: Partial<Record<DeckId, number>>;
    /** Highest Omen level cleared per deck (0 = No Omen, 1–5 = Omen I–V). */
    deckBestOmen?: Partial<Record<DeckId, number>>;
    /** Highest Omen each Curio has been carried to a win at (0 = No Omen). A record only: it changes nothing in play. */
    curioBestOmen?: Record<string, number>;
    bestHand?: { damage: number; kind: HandKind; deck: DeckId };
    bestAct?: number;
    streak?: number;
    bestStreak?: number;
    history?: RunRecord[];
    /** Local dates (YYYY-MM-DD) on which the Daily Deal was won. */
    dailyClears?: string[];
    /** The last days the Daily Deal was played, newest first. */
    dailies?: DailyRecord[];
    /** Curator Challenges won at least once. */
    challengeClears?: ChallengeId[];
  };
}

export type ProgressEvent =
  | { type: 'run-started'; deck: DeckId }
  | ({ type: 'act-reached'; endless?: boolean } & Omit<RunRecord, 'won'>)
  | {
      type: 'play';
      kind: HandKind;
      elementCount: number;
      straightsThisRun: number;
      cardsPlayed?: number;
      /** Plays in a row of this kind of hand, this one included. */
      streak?: number;
      /** Different kinds of hand played this fight, this one included. */
      handsThisFight?: number;
      /** Gilded cards that scored. */
      gilded?: number;
      /** A Crystal shattered. */
      shattered?: boolean;
      /** Scoring Fossil cards. */
      fossils?: number;
      /** Scoring Chimera cards. */
      chimeras?: number;
      /** Talisman cards held in hand that triggered. */
      heldTalismans?: number;
      /** Final damage dealt by this play, for the collector's ledger. */
      damage?: number;
      deck?: DeckId;
      /** Consecutive plays this run with no resisted scoring card. */
      cleanStreak?: number;
      /** Curios that triggered on this play. */
      curiosTriggered?: number;
      /** Played both a Flush and a Straight in this run. */
      flushAndStraight?: boolean;
      /** Flushes played in this fight, this one included. */
      flushesThisFight?: number;
      /** Scoring cards with an Echo Pin. */
      echoScored?: number;
      /** Scoring Face cards (J, Q, K). */
      scoringFaces?: number;
      /** Scoring cards striking the enemy's weakness. */
      weakHits?: number;
      /** Scoring cards with a treatment. */
      treatedScored?: number;
      /** Face cards held in hand during this play. */
      heldFaces?: number;
      /** Plays made so far this run. */
      playsMade?: number;
    }
  | { type: 'discard'; count: number; discardedThisFight?: number; /** Every card shared one element. */ oneElement?: boolean }
  | { type: 'curio-sold' }
  | { type: 'reagent-used'; reagent: ReagentId }
  | {
      type: 'fight-won';
      tier: EnemyTier;
      /** It was the second fight of its act. */
      second?: boolean;
      /** Defeated enemy's ID, recorded in the Cabinet Bestiary. */
      enemyId?: string;
      /** Enemy's traits in this fight. */
      enemyTraits?: TraitId[];
      /** Raised Stakes fights won this run, counting this one. */
      wagersWon?: number;
      /** Gold held when the winning play landed (before payout). */
      goldOnWin?: number;
      /** 1-indexed act of the defeated enemy, so Endless progress updates bestAct immediately. */
      act?: number;
      /** Cards in the play that finished the fight. */
      lethalCards: number;
      /** Every card in that play was of the enemy's resistance. */
      lethalAllResisted?: boolean;
      /** The fight ended on its first play. */
      firstPlay?: boolean;
      playsLeft: number;
      discardsLeft: number;
      /** Every play of the fight struck the enemy's weakness. */
      allWeakness: boolean;
      /** The hand that finished it. */
      lethalKind?: HandKind;
      /** Cards discarded during the fight. */
      discarded?: number;
      /** Face cards still in hand. */
      heldFaces?: number;
      /** Aces still in hand. */
      heldAces?: number;
    }
  | {
      type: 'holdings';
      curios: number;
      gold: number;
      tomes: number;
      /** Treated or pinned cards in the deck, and those with a pin. */
      changed?: number;
      pinned?: number;
      /** Cards burned or shattered this run. */
      cardsLost?: number;
      /** Crystal cracks and shatters this run. */
      crystalsTriggered?: number;
      /** Reagents used this run. */
      reagentsUsed?: number;
      /** Satchel is at full capacity. */
      satchelFull?: boolean;
      /** Highest hand level reached this run. */
      maxHandLevel?: number;
    }
  | { type: 'run-won'; finalHand?: HandKind; deck: DeckId; omen: number; /** Curios carried at the win. */ curios?: string[]; act?: number; bestDamage?: number; traits?: boolean; seed?: string; dailyDate?: string; challenge?: ChallengeId }
  | { type: 'run-lost'; finalHand?: HandKind; deck: DeckId; omen: number; act: number; bestDamage: number; endless?: boolean; traits?: boolean; seed?: string; dailyDate?: string; challenge?: ChallengeId };

export interface Unlock {
  kind: 'curio' | 'reagent' | 'deck' | 'omen' | 'mechanic' | 'table';
  id: string;
  name: string;
}

/** What the Cabinet keeps under a cover until the player opens it. */
export type Covered = Pick<Unlock, 'kind' | 'id'>;
const COVERED_KINDS: Unlock['kind'][] = ['curio', 'reagent', 'deck', 'omen', 'table'];
const coverKey = ({ kind, id }: Covered) => `${kind}:${id}`;

export const isCovered = (profile: Profile, kind: Unlock['kind'], id: string) => Boolean(profile.covered?.includes(coverKey({ kind, id })));

/** Everything still waiting to be opened, in the order it was earned. */
export const coveredIn = (profile: Profile): Covered[] =>
  (profile.covered ?? []).map((key) => {
    const cut = key.indexOf(':');
    return { kind: key.slice(0, cut) as Unlock['kind'], id: key.slice(cut + 1) };
  });

/** Takes the cover off for good. */
export function uncover(profile: Profile, kind: Unlock['kind'], id: string): Profile {
  if (!isCovered(profile, kind, id)) return profile;
  const { covered, ...rest } = profile;
  const left = covered!.filter((key) => key !== coverKey({ kind, id }));
  return left.length ? { ...rest, covered: left } : rest;
}

interface Condition {
  id: string;
  /** What the player must do, shown on its cover in the cabinet. */
  condition: string;
  test: (e: ProgressEvent) => boolean;
}

/** Curios in the shop from the first run, enough to start every build but the two that need treated cards. */
export const STARTING_CURIOS = [
  'ember-signet',
  'glacial-prism',
  'thornwood-idol',
  'astral-astrolabe',
  'dragonscale-brooch',
  'sovereign-crown',
  'twin-fang-dagger',
  'elemental-chalice',
  'alchemist-flask',
  'bloodstone-ring',
  'winnowing-fan',
  'sundial',
  'gamblers-sleeve',
  'mourning-locket',
  'collectors-loupe',
  'gilded-coinpurse',
  'runic-compass',
  'carving-knife',
  'tally-stick',
  'harlequin-mask',
  'velvet-cord',
  'hunters-ledger',
  'empty-quiver',
  'unbroken-seal',
];

const THREE_OF_A_RANK: HandKind[] = ['three_of_a_kind', 'full_house', 'flush_house', 'four_of_a_kind', 'five_of_a_kind', 'flush_five'];

/** Each condition rehearses the play its Curio rewards. The two that build on treated cards come with the Apothecary instead. */
export const CURIO_CONDITIONS: Condition[] = [
  {
    id: 'lone-wolf',
    condition: 'Finish a fight with a single card.',
    test: (e) => e.type === 'fight-won' && e.lethalCards === 1,
  },
  {
    id: 'obsidian-hourglass',
    condition: 'Finish a fight on your final play.',
    test: (e) => e.type === 'fight-won' && e.playsLeft === 0,
  },
  {
    id: 'prismatic-lens',
    condition: 'Score a hand with all four elements.',
    test: (e) => e.type === 'play' && e.elementCount === 4,
  },
  {
    id: 'mimics-tooth',
    condition: 'Play a hand with three cards of one rank.',
    test: (e) => e.type === 'play' && THREE_OF_A_RANK.includes(e.kind),
  },
  {
    id: 'curators-seal',
    condition: 'Have 6 treated or pinned cards in your deck.',
    test: (e) => e.type === 'holdings' && (e.changed ?? 0) >= 6,
  },
  {
    id: 'pincushion',
    condition: 'Have 3 pinned cards in your deck.',
    test: (e) => e.type === 'holdings' && (e.pinned ?? 0) >= 3,
  },
  {
    id: 'assayers-scale',
    condition: 'Play Two Pair.',
    test: (e) => e.type === 'play' && e.kind === 'two_pair',
  },
  {
    id: 'glaziers-kiln',
    condition: 'Shatter a Crystal card.',
    test: (e) => e.type === 'play' && Boolean(e.shattered),
  },
  {
    id: 'amber-matrix',
    condition: 'Score a Fossil card.',
    test: (e) => e.type === 'play' && (e.fossils ?? 0) >= 1,
  },
  {
    id: 'chimera-crest',
    condition: 'Score a Chimera card.',
    test: (e) => e.type === 'play' && (e.chimeras ?? 0) >= 1,
  },
  {
    id: 'ward-breaker',
    condition: 'Win the second fight of an act.',
    test: (e) => e.type === 'fight-won' && Boolean(e.second),
  },
  {
    id: 'lingering-censer',
    condition: 'Discard 4 cards of one element at once.',
    test: (e) => e.type === 'discard' && e.count >= 4 && Boolean(e.oneElement),
  },
  {
    id: 'scholars-quill',
    condition: 'Study 3 Tomes in one run.',
    test: (e) => e.type === 'holdings' && e.tomes >= 3,
  },
  {
    id: 'cinder-urn',
    condition: 'Win the second fight of an act.',
    test: (e) => e.type === 'fight-won' && Boolean(e.second),
  },
  {
    id: 'mirror-frame',
    condition: 'Trigger 4 Curios in a single play.',
    test: (e) => e.type === 'play' && (e.curiosTriggered ?? 0) >= 4,
  },
  {
    id: 'four-pointed-star',
    condition: 'Play both a Flush and a Straight in one run.',
    test: (e) => e.type === 'play' && Boolean(e.flushAndStraight),
  },
  {
    id: 'gilded-tray',
    condition: 'Play 5 cards that make one Pair.',
    test: (e) => e.type === 'play' && e.kind === 'pair' && e.cardsPlayed === 5,
  },
  {
    id: 'twin-prism',
    condition: 'Play 2 Flushes in one fight.',
    test: (e) => e.type === 'play' && (e.flushesThisFight ?? 0) >= 2,
  },
  {
    id: 'minting-die',
    condition: 'Hold $20 or more at once.',
    test: (e) => e.type === 'holdings' && e.gold >= 20,
  },
  {
    id: 'gilded-egg',
    condition: 'Sell a Curio in the shop.',
    test: (e) => e.type === 'curio-sold',
  },
  {
    id: 'metronome',
    condition: 'Score a card with an Echo Pin.',
    test: (e) => e.type === 'play' && (e.echoScored ?? 0) >= 1,
  },
  {
    id: 'court-mirror',
    condition: 'Score 3 Face cards in a single hand.',
    test: (e) => e.type === 'play' && (e.scoringFaces ?? 0) >= 3,
  },
  {
    id: 'silver-thimble',
    condition: 'Score a card with an Echo Pin in a Solo.',
    test: (e) => e.type === 'play' && e.cardsPlayed === 1 && (e.echoScored ?? 0) > 0,
  },
  {
    id: 'prism-shard',
    condition: 'Crack or shatter 3 Crystal cards in one run.',
    test: (e) => e.type === 'holdings' && (e.crystalsTriggered ?? 0) >= 3,
  },
  {
    id: 'alchemists-mortar',
    condition: 'Use 4 Reagents in one run.',
    test: (e) => e.type === 'holdings' && (e.reagentsUsed ?? 0) >= 4,
  },
  {
    id: 'wager-coin',
    condition: 'Win 2 fights with Raised Stakes in one run.',
    test: (e) => e.type === 'fight-won' && (e.wagersWon ?? 0) >= 2,
  },
  {
    id: 'resonant-tuning-fork',
    condition: 'Play Four of a Kind.',
    test: (e) => e.type === 'play' && e.kind === 'four_of_a_kind',
  },
  {
    id: 'null-prism',
    condition: 'Win a fight against an enemy with the Warded trait.',
    test: (e) => e.type === 'fight-won' && Boolean(e.enemyTraits?.includes('warded')),
  },
  {
    id: 'weathervane',
    condition: 'Win a fight against an enemy with the Shifting trait.',
    test: (e) => e.type === 'fight-won' && Boolean(e.enemyTraits?.includes('shifting')),
  },
  {
    id: 'wax-seal',
    condition: 'Split a card with Quicksilver.',
    test: (e) => e.type === 'reagent-used' && e.reagent === 'quicksilver',
  },
  {
    id: 'herbarium',
    condition: 'Fill every slot in your satchel.',
    test: (e) => e.type === 'holdings' && Boolean(e.satchelFull),
  },
  {
    id: 'siphon-vial',
    condition: 'Score 3 treated cards in a single hand.',
    test: (e) => e.type === 'play' && (e.treatedScored ?? 0) >= 3,
  },
  {
    id: 'clockwork-key',
    condition: 'Win after discarding at least 10 cards.',
    test: (e) => e.type === 'fight-won' && (e.discarded ?? 0) >= 10,
  },
  {
    id: 'lead-plummet',
    condition: 'Win a fight against an enemy with the Crowding trait.',
    test: (e) => e.type === 'fight-won' && Boolean(e.enemyTraits?.includes('crowding')),
  },
  {
    id: 'beggars-bowl',
    condition: 'Win a fight with $4 or less.',
    test: (e) => e.type === 'fight-won' && (e.goldOnWin ?? Infinity) <= 4,
  },
];

/** Each teaches the situation its reagent is for. */
export const REAGENT_CONDITIONS: (Condition & { id: ReagentId })[] = [
  {
    id: 'petrifying-draught',
    condition: 'Play 5 cards that make only a High Card.',
    test: (e) => e.type === 'play' && e.kind === 'high_card' && e.cardsPlayed === 5,
  },
  {
    id: 'chimera-blood',
    condition: 'Finish a fight with a Flush.',
    test: (e) => e.type === 'fight-won' && isFlushHand(e.lethalKind),
  },
  {
    id: 'warding-thread',
    condition: 'Finish a fight with 3 Face cards still in your hand.',
    test: (e) => e.type === 'fight-won' && (e.heldFaces ?? 0) >= 3,
  },
  {
    id: 'alembic',
    condition: 'Play a Full House.',
    test: (e) => e.type === 'play' && (e.kind === 'full_house' || e.kind === 'flush_house'),
  },
  {
    id: 'brass-pin',
    condition: 'Play the same hand 3 times in a row.',
    test: (e) => e.type === 'play' && (e.streak ?? 0) >= 3,
  },
  {
    id: 'copper-pin',
    condition: 'Discard 12 cards in one fight.',
    test: (e) => e.type === 'discard' && (e.discardedThisFight ?? 0) >= 12,
  },
  {
    id: 'iron-pin',
    condition: 'Win the second fight of an act without discarding.',
    test: (e) => e.type === 'fight-won' && Boolean(e.second) && e.discarded === 0,
  },
  {
    id: 'silver-pin',
    condition: 'Raise any hand to level 3 in one run.',
    test: (e) => e.type === 'holdings' && (e.maxHandLevel ?? 1) >= 3,
  },
];

export const DECK_CONDITIONS: Condition[] = [
  { id: 'lodestone', condition: 'Win a run.', test: (e) => e.type === 'run-won' },
  {
    id: 'reliquary',
    condition: 'Own 5 Curios at once.',
    test: (e) => e.type === 'holdings' && e.curios >= 5,
  },
  {
    id: 'marginalia',
    condition: 'Study 10 Tomes in one run.',
    test: (e) => e.type === 'holdings' && e.tomes >= 10,
  },
  {
    id: 'nacre',
    condition: 'Defeat a boss with every play striking its weakness.',
    test: (e) => e.type === 'fight-won' && e.tier === 'boss' && e.allWeakness,
  },
  {
    id: 'iron',
    condition: 'Defeat a boss with 2 plays to spare.',
    test: (e) => e.type === 'fight-won' && e.tier === 'boss' && e.playsLeft >= 2,
  },
  {
    id: 'porcelain',
    condition: 'Have 8 treated or pinned cards in your deck.',
    test: (e) => e.type === 'holdings' && (e.changed ?? 0) >= 8,
  },
];

interface MechanicCondition extends Omit<Condition, 'test'> {
  name: string;
  /** What it brings, in a line. */
  about: string;
  /** Judged against the profile as it stood before the event, so one run's end opens one system. */
  test: (e: ProgressEvent, before: Profile) => boolean;
}

/** The end of a run, once. Losing in Endless ends a run already counted as a win. */
const endsRun = (e: ProgressEvent) => e.type === 'run-won' || (e.type === 'run-lost' && !e.endless);

/** A first win brings a deck. Traits follow with the next finished run, and Omens once those are beaten. */
export const MECHANIC_CONDITIONS: MechanicCondition[] = [
  {
    id: 'apothecary',
    name: 'The Apothecary',
    condition: 'Win the second fight of an act.',
    about: 'Reagents are now stocked in the shop.',
    test: (e) => e.type === 'fight-won' && Boolean(e.second),
  },
  {
    id: 'tomes',
    name: 'Tomes',
    condition: 'Defeat a boss.',
    about: 'Tomes are now stocked in the shop.',
    test: (e) => e.type === 'fight-won' && e.tier === 'boss',
  },
  { id: 'traits', name: 'Enemy traits', condition: 'Finish another run after your first win.', about: 'Tougher enemies now carry traits.', test: (e, before) => endsRun(e) && before.stats.wins > 0 },
  { id: 'omens', name: 'Omens', condition: 'Win a run with enemy traits.', about: 'Omens are now open in New Run.', test: (e, before) => e.type === 'run-won' && e.traits !== false && before.mechanics.includes('traits') },
];

/** A run has been played to its end, won or lost. The furthest act says nothing, since it is noted after every fight. */
export function hasFinishedRun({ stats, mechanics }: Profile) {
  return stats.wins > 0 || mechanics.includes('omens') || Boolean(stats.history?.length || stats.dailyClears?.length);
}

/** Challenges open once the player has won a run or reached Act III. */
export function hasChallenges(profile: Profile) {
  return profile.stats.wins > 0 || (profile.stats.bestAct ?? 0) >= 3;
}

/** A first win brings five, and the rest wait for the Omens, so the shelf never fills all at once. One already won stays. */
export function openChallenges(profile: Profile) {
  return CHALLENGES.filter((c, i) => i < 5 || profile.mechanics.includes('omens') || profile.stats.challengeClears?.includes(c.id));
}

/** There is a deck, challenge or Omen to choose before a run. Until then, New Run deals straight away. */
export function hasRunChoices(profile: Profile) {
  return profile.decks.length > 1 || profile.omen > 0 || hasChallenges(profile);
}

export function omenCondition(level: number) {
  return level === 1 ? 'Win a run with enemy traits.' : `Win a run at Omen ${ROMAN[level - 1]}.`;
}

/** Existing milestones also credit players who earned a table before the shelf opened. */
export const TABLES = [
  { id: 'felt', name: 'Green Felt', condition: '', earned: () => true },
  { id: 'velvet', name: 'Red Velvet', condition: 'Defeat an enemy.', earned: (p: Profile) => Boolean(p.enemies?.length) },
  { id: 'midnight', name: 'Midnight Velvet', condition: 'Finish a run.', earned: hasFinishedRun },
  { id: 'imperial', name: 'Imperial Velvet', condition: 'Defeat a boss.', earned: (p: Profile) => p.mechanics.includes('tomes') },
  { id: 'walnut', name: 'Copperleaf', condition: 'Defeat 5 different enemies.', earned: (p: Profile) => (p.enemies?.length ?? 0) >= 5 },
  { id: 'peacock', name: 'Peacock Baize', condition: 'Collect 30 Curios.', earned: (p: Profile) => p.curios.length >= 30 },
  { id: 'hearth', name: 'Hearth Velvet', condition: 'Reach Act III.', earned: hasChallenges },
  { id: 'oak', name: 'Autumn Press', condition: 'Defeat 10 different enemies.', earned: (p: Profile) => (p.enemies?.length ?? 0) >= 10 },
  { id: 'forest', name: 'Under the Oaks', condition: 'Collect 40 Curios.', earned: (p: Profile) => p.curios.length >= 40 },
  { id: 'birds', name: 'Swallow Cloth', condition: 'Collect 4 decks.', earned: (p: Profile) => p.decks.length >= 4 },
  { id: 'wishes', name: 'Evening Wishes', condition: 'Collect 15 reagents.', earned: (p: Profile) => p.reagents.length >= 15 },
  { id: 'garnet', name: 'Garnet Hoard', condition: 'Defeat 15 different enemies.', earned: (p: Profile) => (p.enemies?.length ?? 0) >= 15 },
  { id: 'orchard', name: 'Fey Orchard', condition: 'Collect 45 Curios.', earned: (p: Profile) => p.curios.length >= 45 },
  { id: 'keep', name: 'Violet Keep', condition: 'Collect 5 decks.', earned: (p: Profile) => p.decks.length >= 5 },
  { id: 'ember', name: 'Ember Court', condition: 'Defeat 20 different enemies.', earned: (p: Profile) => (p.enemies?.length ?? 0) >= 20 },
  { id: 'stars', name: 'Sunken Stars', condition: 'Collect 50 Curios.', earned: (p: Profile) => p.curios.length >= 50 },
  { id: 'moth', name: 'Briar Velvet', condition: 'Win a run.', earned: (p: Profile) => p.stats.wins > 0 || p.mechanics.includes('omens') },
];

/** One line for an unlock: the deed that earned it or, for a new system, what it brings. */
export function unlockNote({ kind, id }: Unlock): string {
  if (kind === 'table') return TABLES.find(t => t.id === id)?.condition ?? '';
  // The first Omen introduces them all.
  if (kind === 'omen' && id === '1') return unlockNote({ kind: 'mechanic', id: 'omens', name: '' });
  if (kind === 'mechanic') return MECHANIC_CONDITIONS.find((c) => c.id === id)?.about ?? '';
  if (kind === 'omen') return omenCondition(Number(id));
  const conditions = { curio: CURIO_CONDITIONS, reagent: REAGENT_CONDITIONS, deck: DECK_CONDITIONS }[kind];
  return conditions.find((c) => c.id === id)?.condition ?? '';
}

const curioUnlock = (id: string): Unlock => ({ kind: 'curio', id, name: RELIC_POOL.find((r) => r.id === id)?.name ?? id });

export function newProfile(): Profile {
  return {
    version: 1,
    curios: [...STARTING_CURIOS],
    decks: ['vellum'],
    reagents: [...STARTING_REAGENTS],
    omen: 0,
    mechanics: [],
    enemies: [],
    stats: { runs: 0, wins: 0, deckWins: {} },
  };
}

/** Everything unlocked, for testing the late game. Never saved. */
export function completeProfile(): Profile {
  return {
    ...newProfile(),
    curios: RELIC_POOL.map((r) => r.id),
    decks: DECKS.map((d) => d.id),
    reagents: REAGENT_LIST.map((r) => r.id),
    omen: MAX_OMEN,
    mechanics: [...MECHANICS],
    enemies: [...ALL_ENEMY_IDS],
    stats: { ...newProfile().stats, bestAct: 3 },
  };
}

const HISTORY_KEPT = 10;
const DAILIES_KEPT = 30;

export const dailyOn = (profile: Profile, date: string) => profile.stats.dailies?.find((d) => d.date === date);

/** Days in a row the Daily Deal has been cleared, up to today. Today still counts as open until it is over. */
export function dailyStreak(profile: Profile, today: string): number {
  const cleared = new Set(profile.stats.dailyClears);
  const [y = NaN, m = NaN, d = NaN] = today.split('-').map(Number);
  const key = (back: number) => {
    const day = new Date(y, m - 1, d - back, 12);
    return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
  };
  let back = cleared.has(today) ? 0 : 1;
  const from = back;
  while (cleared.has(key(back))) back++;
  return back - from;
}

/** How the day's deal stands, in the words the menu and its own screen share. Undefined until it has been tried. */
export function dailyRecord(profile: Profile, date: string): string | undefined {
  if (profile.stats.dailyClears?.includes(date)) {
    const streak = dailyStreak(profile, date);
    return streak > 1 ? `Cleared ${streak} days running` : 'Cleared today';
  }
  const tried = dailyOn(profile, date);
  if (!tried) return undefined;
  return `${tried.tries > 1 ? `Best of ${tried.tries} tries` : 'Your best today'}, ${actName(tried.act - 1)}`;
}

/** A finished try at the Daily Deal, kept beside the day's best. Playing on after a win is the same try. */
function recordDaily(kept: DailyRecord[] = [], event: Extract<ProgressEvent, { type: 'run-won' | 'run-lost' | 'act-reached' }>): DailyRecord[] {
  const date = event.dailyDate!;
  const before = kept.find((d) => d.date === date);
  const goesOn = event.type !== 'run-won' && event.endless && before;
  const now: DailyRecord = {
    date,
    tries: (before?.tries ?? 0) + (goesOn ? 0 : 1),
    won: Boolean(before?.won) || event.type === 'run-won',
    act: Math.max(before?.act ?? 0, event.act ?? 3),
    bestDamage: Math.max(before?.bestDamage ?? 0, event.bestDamage ?? 0),
  };
  return [now, ...kept.filter((d) => d !== before)].slice(0, DAILIES_KEPT);
}

/** A finished run as the ledger keeps it. */
function runRecord(event: Extract<ProgressEvent, { type: 'run-won' | 'run-lost' }>): RunRecord {
  return {
    deck: event.deck,
    omen: event.omen,
    won: event.type === 'run-won',
    act: event.act ?? 3,
    bestDamage: event.bestDamage ?? 0,
    ...(event.finalHand ? { finalHand: event.finalHand } : {}),
    ...(event.traits === undefined ? {} : { traits: event.traits }),
    ...(event.seed ? { seed: event.seed } : {}),
    ...(event.dailyDate ? { dailyDate: event.dailyDate } : {}),
    ...(event.challenge ? { challenge: event.challenge } : {}),
  };
}

/** Records an event and returns the updated profile with anything it unlocked. */
export function applyEvent(profile: Profile, event: ProgressEvent): { profile: Profile; unlocked: Unlock[] } {
  const next: Profile = {
    ...profile,
    curios: [...profile.curios],
    decks: [...profile.decks],
    reagents: [...profile.reagents],
    mechanics: [...profile.mechanics],
    enemies: [...(profile.enemies ?? [])],
    stats: {
      ...profile.stats,
      deckWins: { ...profile.stats.deckWins },
      ...(profile.stats.deckBestOmen ? { deckBestOmen: { ...profile.stats.deckBestOmen } } : {}),
      history: [...(profile.stats.history ?? [])],
      ...(profile.stats.dailyClears ? { dailyClears: [...profile.stats.dailyClears] } : {}),
      ...(profile.stats.challengeClears ? { challengeClears: [...profile.stats.challengeClears] } : {}),
    },
  };
  const unlocked: Unlock[] = [];

  for (const c of CURIO_CONDITIONS) {
    if (!next.curios.includes(c.id) && c.test(event)) {
      next.curios.push(c.id);
      unlocked.push(curioUnlock(c.id));
    }
  }
  // The Apothecary comes first: a reagent means nothing to a player who has never seen its shelf.
  for (const c of MECHANIC_CONDITIONS) {
    const id = c.id as Mechanic;
    if (!next.mechanics.includes(id) && c.test(event, profile)) {
      next.mechanics.push(id);
      unlocked.push({ kind: 'mechanic', id, name: c.name });
    }
  }
  for (const c of REAGENT_CONDITIONS) {
    if (next.mechanics.includes('apothecary') && !next.reagents.includes(c.id) && c.test(event)) {
      next.reagents.push(c.id);
      unlocked.push({ kind: 'reagent', id: c.id, name: REAGENTS[c.id].name });
    }
  }
  for (const c of DECK_CONDITIONS) {
    const id = c.id as DeckId;
    if (!next.decks.includes(id) && c.test(event)) {
      next.decks.push(id);
      unlocked.push({ kind: 'deck', id, name: DECK_BY_ID[id].name });
    }
  }
  if (event.type === 'fight-won') {
    if (event.enemyId && ALL_ENEMY_IDS.includes(event.enemyId) && !next.enemies.includes(event.enemyId)) {
      next.enemies.push(event.enemyId);
    }
    if (event.act) {
      next.stats.bestAct = Math.max(next.stats.bestAct ?? 0, event.act);
    }
  }
  if (event.type === 'play' && event.damage && event.deck) {
    if (!next.stats.bestHand || event.damage > next.stats.bestHand.damage) {
      next.stats.bestHand = { damage: event.damage, kind: event.kind, deck: event.deck };
    }
  }
  if ((event.type === 'run-won' || event.type === 'run-lost' || (event.type === 'act-reached' && event.endless)) && event.dailyDate) {
    next.stats.dailies = recordDaily(next.stats.dailies, event);
  }
  if (event.type === 'run-won') {
    next.stats.wins += 1;
    next.stats.deckWins[event.deck] = (next.stats.deckWins[event.deck] ?? 0) + 1;
    const prevDeckOmen = next.stats.deckBestOmen?.[event.deck] ?? -1;
    next.stats.deckBestOmen = {
      ...next.stats.deckBestOmen,
      [event.deck]: Math.max(prevDeckOmen, event.omen),
    };
    if (event.curios?.length) {
      const best = { ...next.stats.curioBestOmen };
      for (const id of event.curios) best[id] = Math.max(best[id] ?? 0, event.omen);
      next.stats.curioBestOmen = best;
    }
    next.stats.streak = (next.stats.streak ?? 0) + 1;
    next.stats.bestStreak = Math.max(next.stats.bestStreak ?? 0, next.stats.streak);
    next.stats.bestAct = Math.max(next.stats.bestAct ?? 0, event.act ?? 3);
    if (event.dailyDate) {
      const clears = next.stats.dailyClears ?? [];
      if (!clears.includes(event.dailyDate)) {
        next.stats.dailyClears = [event.dailyDate, ...clears];
      }
    }
    if (event.challenge) {
      const clears = next.stats.challengeClears ?? [];
      if (!clears.includes(event.challenge)) {
        next.stats.challengeClears = [...clears, event.challenge];
      }
    }
    next.stats.history = [runRecord(event), ...(next.stats.history ?? [])].slice(0, HISTORY_KEPT);
    if (next.mechanics.includes('omens') && event.omen >= next.omen && next.omen < MAX_OMEN) {
      // Omens open one at a time, even when a Daily Deal rolls a higher Omen.
      next.omen = Math.min(MAX_OMEN, next.omen + 1);
      const omen = at(OMENS, next.omen - 1);
      unlocked.push({ kind: 'omen', id: String(omen.level), name: `Omen ${ROMAN[omen.level]}: ${omen.name}` });
    }
  }
  if (event.type === 'run-started') {
    next.stats.runs++;
    next.stats.bestAct = Math.max(next.stats.bestAct ?? 0, 1);
  }
  if (event.type === 'run-lost' || event.type === 'act-reached') {
    next.stats.bestAct = Math.max(next.stats.bestAct ?? 0, event.act);
    if (event.endless) {
      // The other save slot may have finished since this win, even on the same seed.
      const history = next.stats.history ?? [];
      const index = history.findIndex(r => r.won && r.seed === event.seed && r.deck === event.deck &&
        r.omen === event.omen && r.dailyDate === event.dailyDate && r.challenge === event.challenge);
      const won = history[index];
      if (won) {
        history[index] = { ...won, act: Math.max(won.act, event.act), bestDamage: Math.max(won.bestDamage, event.bestDamage) };
      }
    } else if (event.type === 'run-lost') {
      next.stats.streak = 0;
      next.stats.history = [runRecord(event), ...(next.stats.history ?? [])].slice(0, HISTORY_KEPT);
    }
  }
  for (const table of TABLES) {
    if (table.earned(next) && !table.earned(profile)) {
      unlocked.push({ kind: 'table', id: table.id, name: table.name });
    }
  }
  const earned = unlocked.filter((u) => COVERED_KINDS.includes(u.kind)).map(coverKey);
  if (earned.length) next.covered = [...new Set([...(next.covered ?? []), ...earned])];
  return { profile: event.type === 'run-started' ? uncover(next, 'deck', event.deck) : next, unlocked };
}

/** Accepts only a profile this version wrote; anything else starts fresh. */
export function parseProfile(raw: unknown): Profile {
  const fresh = newProfile();
  if (!raw || typeof raw !== 'object' || (raw as Profile).version !== 1) return fresh;
  const p = raw as Profile;
  const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
  const mechanics = strings(p.mechanics).filter((m): m is Mechanic => (MECHANICS as string[]).includes(m));
  // Anyone who has beaten a boss won the fight before it, which opens the Apothecary.
  if (mechanics.includes('tomes') && !mechanics.includes('apothecary')) mechanics.unshift('apothecary');
  const curios = Array.from(new Set([...fresh.curios, ...strings(p.curios)])).filter((id) => RELIC_POOL.some((r) => r.id === id));
  const parsed: Profile = {
    version: 1,
    curios,
    decks: Array.from(new Set(['vellum', ...strings(p.decks)])).filter((id) => id in DECK_BY_ID) as DeckId[],
    reagents: Array.from(new Set([...fresh.reagents, ...strings(p.reagents)])).filter((id): id is ReagentId => id in REAGENTS),
    omen: Math.max(0, Math.min(MAX_OMEN, Math.floor(Number(p.omen) || 0))),
    mechanics,
    enemies: Array.from(new Set(strings(p.enemies))).filter((id) => ALL_ENEMY_IDS.includes(id)),
    stats: {
      runs: Math.max(0, Math.floor(Number(p.stats?.runs) || 0)),
      wins: Math.max(0, Math.floor(Number(p.stats?.wins) || 0)),
      deckWins:
        typeof p.stats?.deckWins === 'object' && p.stats.deckWins && !Array.isArray(p.stats.deckWins)
          ? (Object.fromEntries(
              Object.entries(p.stats.deckWins)
                .filter(([k, v]) => k in DECK_BY_ID && typeof v === 'number' && Number.isFinite(v) && v >= 0)
                .map(([k, v]) => [k, Math.floor(v as number)])
            ) as Partial<Record<DeckId, number>>)
          : {},
      ...(typeof p.stats?.deckBestOmen === 'object' && p.stats.deckBestOmen && !Array.isArray(p.stats.deckBestOmen)
        ? {
            deckBestOmen: Object.fromEntries(
              Object.entries(p.stats.deckBestOmen)
                .filter(([k, v]) => k in DECK_BY_ID && typeof v === 'number' && Number.isFinite(v))
                .map(([k, v]) => [k, Math.max(0, Math.min(MAX_OMEN, Math.floor(v as number)))])
            ) as Partial<Record<DeckId, number>>,
          }
        : {}),
      ...(typeof p.stats?.curioBestOmen === 'object' && p.stats.curioBestOmen && !Array.isArray(p.stats.curioBestOmen)
        ? {
            curioBestOmen: Object.fromEntries(
              Object.entries(p.stats.curioBestOmen)
                .filter(([k, v]) => RELIC_POOL.some((r) => r.id === k) && typeof v === 'number' && Number.isFinite(v))
                .map(([k, v]) => [k, Math.max(0, Math.min(MAX_OMEN, Math.floor(v)))])
            ),
          }
        : {}),
      ...(p.stats?.bestHand &&
      typeof p.stats.bestHand === 'object' &&
      typeof p.stats.bestHand.damage === 'number' &&
      Number.isFinite(p.stats.bestHand.damage) &&
      typeof p.stats.bestHand.kind === 'string' &&
      p.stats.bestHand.kind in POKER_HAND_DEFS &&
      typeof p.stats.bestHand.deck === 'string' &&
      p.stats.bestHand.deck in DECK_BY_ID
        ? {
            bestHand: {
              damage: Math.max(0, Math.floor(p.stats.bestHand.damage)),
              kind: p.stats.bestHand.kind,
              deck: p.stats.bestHand.deck,
            },
          }
        : {}),
      ...(typeof p.stats?.bestAct === 'number' && Number.isFinite(p.stats.bestAct) ? { bestAct: Math.max(0, Math.floor(p.stats.bestAct)) } : {}),
      ...(typeof p.stats?.streak === 'number' && Number.isFinite(p.stats.streak) ? { streak: Math.max(0, Math.floor(p.stats.streak)) } : {}),
      ...(typeof p.stats?.bestStreak === 'number' && Number.isFinite(p.stats.bestStreak) ? { bestStreak: Math.max(0, Math.floor(p.stats.bestStreak)) } : {}),
      ...(Array.isArray(p.stats?.history)
        ? {
            history: p.stats.history
              .filter(
                (r): r is RunRecord =>
                  Boolean(r) &&
                  typeof r === 'object' &&
                  typeof r.deck === 'string' &&
                  r.deck in DECK_BY_ID &&
                  typeof r.omen === 'number' &&
                  Number.isFinite(r.omen) &&
                  typeof r.won === 'boolean' &&
                  typeof r.act === 'number' &&
                  Number.isFinite(r.act) &&
                  typeof r.bestDamage === 'number' &&
                  Number.isFinite(r.bestDamage)
              )
              .slice(0, HISTORY_KEPT)
              .map((r) => ({
                deck: r.deck,
                omen: Math.max(0, Math.min(MAX_OMEN, Math.floor(r.omen))),
                won: r.won,
                act: Math.max(1, Math.floor(r.act)),
                bestDamage: Math.max(0, r.bestDamage),
                ...(typeof r.finalHand === 'string' && Object.hasOwn(POKER_HAND_DEFS, r.finalHand) ? { finalHand: r.finalHand } : {}),
                ...(typeof r.traits === 'boolean' ? { traits: r.traits } : {}),
                ...(typeof r.seed === 'string' ? { seed: r.seed } : {}),
                ...(typeof r.dailyDate === 'string' ? { dailyDate: r.dailyDate } : {}),
                ...(typeof r.challenge === 'string' && r.challenge in CHALLENGE_BY_ID ? { challenge: r.challenge } : {}),
              })),
          }
        : {}),
      ...(Array.isArray(p.stats?.dailyClears) ? { dailyClears: Array.from(new Set(strings(p.stats.dailyClears))) } : {}),
      ...(Array.isArray(p.stats?.dailies)
        ? {
            dailies: p.stats.dailies
              .filter((d) => d && typeof d.date === 'string' && [d.tries, d.act, d.bestDamage].every(Number.isFinite))
              .slice(0, DAILIES_KEPT)
              .map((d) => ({ date: d.date, tries: d.tries, won: Boolean(d.won), act: d.act, bestDamage: d.bestDamage })),
          }
        : {}),
      ...(Array.isArray(p.stats?.challengeClears)
        ? {
            challengeClears: Array.from(new Set(strings(p.stats.challengeClears))).filter(
              (c): c is ChallengeId => c in CHALLENGE_BY_ID
            ),
          }
        : {}),
    },
  };
  // A cover needs something under it, and older profiles have opened everything they own.
  const owns = ({ kind, id }: Covered) =>
    kind === 'curio' ? parsed.curios.includes(id)
      : kind === 'reagent' ? (parsed.reagents as string[]).includes(id)
      : kind === 'deck' ? (parsed.decks as string[]).includes(id)
      : kind === 'omen' ? /^[1-9]$/.test(id) && Number(id) <= parsed.omen
      : kind === 'table' && TABLES.some((t) => t.id === id && t.earned(parsed));
  const covered = coveredIn({ ...parsed, covered: [...new Set(strings(p.covered))] }).filter(owns).map(coverKey);
  if (covered.length) parsed.covered = covered;
  // Keep equipped cloths through the switch to their decorated editions.
  const table = p.table === 'chestnut' ? 'oak' : p.table === 'moss' ? 'forest' : p.table === 'mulberry' ? 'moth' : p.table;
  if (table && TABLES.some(t => t.id === table && t.earned(parsed))) parsed.table = table;
  return parsed;
}

const BACKUP_PREFIX = 'CURIOSA1:';

/** Encodes a profile as a compact portable backup string (works in browser and Node). */
export function exportProfileCode(profile: Profile): string {
  const bytes = new TextEncoder().encode(JSON.stringify(profile));
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  const b64 = btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `${BACKUP_PREFIX}${b64}`;
}

/** Decodes and validates a backup string. Returns null if malformed or wrong version. */
export function importProfileCode(raw: string): Profile | null {
  const trimmed = raw.trim();
  if (!trimmed.startsWith(BACKUP_PREFIX)) return null;
  try {
    const b64 = trimmed.slice(BACKUP_PREFIX.length).replace(/-/g, '+').replace(/_/g, '/');
    const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    const parsed: unknown = JSON.parse(new TextDecoder().decode(bytes));
    if (!parsed || typeof parsed !== 'object' || (parsed as Profile).version !== 1) return null;
    // A restore replaces the whole cabinet. Don't let parseProfile's local
    // recovery defaults turn an incomplete backup into a successful reset.
    const { curios, decks, reagents, mechanics, enemies, omen, stats } = parsed as Profile;
    const count = (n: number) => Number.isSafeInteger(n) && n >= 0;
    if (
      ![curios, decks, reagents, mechanics, enemies].every(
        (list) => Array.isArray(list) && list.every((id) => typeof id === 'string')
      ) ||
      !decks.includes('vellum') || !curios.length || !reagents.length ||
      !count(omen) || !stats || !count(stats.runs) || !count(stats.wins) ||
      !stats.deckWins || typeof stats.deckWins !== 'object' || Array.isArray(stats.deckWins) ||
      !Object.values(stats.deckWins).every(count)
    ) return null;
    return parseProfile(parsed);
  } catch {
    return null;
  }
}
