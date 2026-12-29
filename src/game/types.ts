export type ElementType = 'fire' | 'frost' | 'nature' | 'arcane';

export interface ElementMeta {
  id: ElementType;
  name: string;
  color: string;
  ink: string;
  bg: string;
  border: string;
}

export type CardRank = 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14;

/** What a card is made of. A card has at most one. */
export type Treatment = 'gilded' | 'etched' | 'runed' | 'crystal' | 'fossil' | 'chimera' | 'talisman';

/** How a card is mounted. A card has at most one. */
export type Pin = 'brass' | 'copper' | 'iron' | 'silver';

/** A card of the run's deck. It keeps its uid, and any changes, until the run ends. */
export interface CardSpec {
  uid: string;
  rank: CardRank;
  element: ElementType;
  treatment?: Treatment;
  pin?: Pin;
  /** A Crystal card that has scored once. It shatters the next time. */
  cracked?: boolean;
  /** Its element was set by Salts, so the Nacre Deck leaves it alone. */
  infused?: boolean;
  /** Permanent bonus Power added by Whetstone or Curios. */
  bonusPower?: number;
}

/** One drawn copy of a deck card in a fight. `id` is unique to this draw. */
export interface ArcanaCard extends CardSpec {
  id: string;
}

export type HandKind =
  | 'high_card'
  | 'pair'
  | 'two_pair'
  | 'three_of_a_kind'
  | 'straight'
  | 'flush'
  | 'full_house'
  | 'four_of_a_kind'
  | 'straight_flush'
  | 'five_of_a_kind'
  | 'flush_house'
  | 'flush_five';

export type EnemyTier = 'normal' | 'boss';

export type TraitId =
  | 'warded'
  | 'mending'
  | 'crowding'
  | 'relentless'
  | 'elusive'
  | 'thick-hide'
  | 'armored'
  | 'fleeting'
  | 'dull'
  | 'austere'
  | 'shifting'
  | 'fickle'
  | 'exacting'
  | 'volatile'
  | 'crescendo';

export type DeckId = 'vellum' | 'lodestone' | 'reliquary' | 'marginalia' | 'nacre' | 'iron' | 'porcelain';

export type CharterId =
  | 'extra-hand'
  | 'extra-satchel'
  | 'extra-curio-offer'
  | 'high-interest'
  | 'free-reroll'
  | 'extra-discard'
  | 'pinned-specimens'
  | 'deep-tomes';

/** Someone met on the way to the shop. The first four come after a boss. */
export type EventId =
  | 'philosophers-salt'
  | 'aether-vellum'
  | 'crucible'
  | 'transmutation'
  | 'dice-table'
  | 'collector'
  | 'duelist'
  | 'library';

/** A rare extra on a Curio. */
export type FinishId = 'lustrous' | 'radiant' | 'weightless';

/** What passing by a fight brings. */
export type SkipReward = 'crate' | 'finish' | 'lesson' | 'reagents';

/** A part of the shop that a won fight has just opened. */
export type NewShelf = 'apothecary' | 'tomes';

export type ChallengeId =
  | 'glass-menagerie'
  | 'gilded-cage'
  | 'shifting-table'
  | 'minimalist'
  | 'all-in'
  | 'alchemists-gambit'
  | 'steady-hand'
  | 'royal-court'
  | 'hall-of-mirrors'
  | 'high-roller';

/** What an opponent says it will do after the next play. */
export type ThreatId = 'snatch' | 'steal' | 'sap' | 'brace' | 'mend' | 'hush' | 'petrify' | 'root' | 'heat' | 'thirst' | 'freeze' | 'maul' | 'purify';

export interface Enemy {
  id: string;
  name: string;
  tier: EnemyTier;
  /** It stands second in its act: tougher than the first, and it leaves a trophy. */
  second?: boolean;
  /** 0-based act: 0, 1 or 2 */
  act: number;
  traits: TraitId[];
  isBoss: boolean;
  maxHp: number;
  /** Stages its health falls in. A hand ends where a stage does, whatever it has left. */
  stages?: number;
  weakness: ElementType;
  resistance: ElementType;
  rewardGold: number;
  /** Beating it makes the first reroll of the next shop free. */
  freeReroll?: boolean;
  /** The stakes are raised: more health and a trait, for more gold and a Specimen. */
  raised?: boolean;
  /** The Duelist sent word ahead, so it has more health. */
  wary?: boolean;
  art: string;
}

export interface ScoringContext {
  patternKey: HandKind;
  patternName: string;
  /** How far this kind of hand has been raised by Tomes. It starts at 1. */
  patternLevel: number;
  /** Elements of the scoring cards. Fossils have none, and Chimeras are counted below. */
  scoringElements: ElementType[];
  /** Scoring Chimeras. Each can stand in for any one element. */
  chimeras: number;
  scoringRanks: number[];
  scoringCount: number;
  /** Cards in the play, scoring or not. */
  cardsPlayed: number;
  discardsLeft: number;
  turnsLeft: number;
  gold: number;
  enemy: Enemy;
  hitWeakness: boolean;
  /** Plays this fight started with. */
  playsTotal: number;
  /** Bosses defeated so far this run. */
  bossesBeaten: number;
  /** Scoring cards that are treated or pinned. */
  scoringChanged: number;
  /** Scoring cards with a pin. */
  scoringPins: number;
  /** Scoring Crystal cards. */
  scoringCrystals: number;
  /** Scoring Fossil cards. */
  scoringFossils: number;
  /** Talisman cards held in hand. */
  heldTalismans: number;
  /** Face cards (J, Q, K, non-Fossil) held in hand. */
  heldFaces?: number;
  /** Every kind of hand already played this fight. */
  fightHands: HandKind[];
  /** The last hand of the run before this one, and how many times in a row it was played. */
  lastHand?: HandKind;
  handStreak?: number;
  /** Plays of only Face cards this run, before this one. */
  courtsHeld?: number;
  /** Cards kept in hand that are Talismans or outrank every card in the play. */
  heldBack: number;
  /** Two or more cards played, scoring or not, and every one a Face card. */
  allFaces: boolean;
  /** Every card of the play, scoring or not, shares an element. */
  oneElement: boolean;
  /** The most cards of the play, scoring or not, whose ranks follow one another. */
  playedRun: number;
  /** Common Curios on the shelf, a silenced one aside. */
  commonCurios: number;
  /** The one element of the last discard, if nothing has been played since. */
  lingering?: ElementType;
  /** Cards burned with Brimstone or shattered as Crystal this run. */
  cardsLost?: number;
  /** Consecutive plays this run with no resisted scoring card (including this play if clean). */
  cleanStreak?: number;
  /** Crystal cracks and shatters triggered so far this run. */
  crystalsTriggered?: number;
  /** Reagents applied so far this run. */
  reagentsUsed?: number;
  /** Raised Stakes fights won so far this run. */
  wagersWon?: number;
  /** Treatments absorbed by Siphon Vial this run. */
  treatmentsAbsorbed?: number;
  /** Plays made so far this run (for Tally Stick). */
  playsMade?: number;
  /** Discards made so far this run (for Tally Stick). */
  discardsMade?: number;
  /** How often each kind of hand was played this run, before this play. */
  runHands?: Partial<Record<HandKind, number>>;
}

export interface RelicEffectResult {
  addPower?: number;
  addMult?: number;
  xMult?: number;
  triggered: boolean;
  badge?: string;
}

export interface Relic {
  id: string;
  name: string;
  rarity: 'common' | 'uncommon' | 'rare';
  cost: number;
  icon: string;
  accent: string;
  description: string;
  /** Mirror Frame copies these scoring effects. Passive rules and finishes stay with their owner. */
  retrigger?: 'first' | 'face';
  evaluate?: (ctx: ScoringContext) => RelicEffectResult;
  finish?: FinishId;
}

export interface RelicTriggerLog {
  relicId: string;
  relicName: string;
  badge: string;
  kind: 'power' | 'mult' | 'xmult';
  addPower?: number;
  addMult?: number;
  xMult?: number;
}

/** What one card adds, in the order cards score. An Echo Pin gives its card two steps. */
export interface CardStep {
  id: string;
  power: number;
  addMult: number;
  xMult: number;
  gold: number;
  treatment?: Treatment;
  /** Crystal only: whether this score cracks it or shatters it. */
  crystal?: 'crack' | 'shatter';
  /** A Talisman, acting from the hand. */
  held?: boolean;
}

export interface ScoreBreakdown {
  /** The plain card Obsidian Urn turned to Crystal as it scored. */
  glassed?: string;
  patternKey: HandKind;
  patternName: string;
  patternLevel: number;
  basePower: number;
  cardPower: number;
  totalPower: number;
  baseMult: number;
  totalMult: number;
  elementalMult: number;
  hitWeakness: boolean;
  hitResistance: boolean;
  finalDamage: number;
  scoringIds: string[];
  cardSteps: CardStep[];
  /** Talismans kept in hand, after the played cards. */
  heldSteps: CardStep[];
  /** Mult after the cards, before Curios. */
  cardMult: number;
  goldEarned: number;
  /** Distinct Curios that acted, including those that scored through cards. */
  scoringCurios: string[];
  relicTriggers: RelicTriggerLog[];
  /** The Curio the opponent heated went off, so this hand gets past more of its armor. */
  heated: boolean;
}
