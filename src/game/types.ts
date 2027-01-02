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
  /** An enemy has eaten its color, so for this fight it has no element. */
  pale?: boolean;
  /** Prismatic Lens shows it as every element, for the play it is in and no longer. */
  lensed?: boolean;
  /** The Usurper gives a 2 the rank of the highest card beside it, for the play it is in and no longer. It is still painted as a 2. */
  crowned?: boolean;
  /** A lump of a broken statue, in a card's place for this fight. It is stone, so it is a Fossil too, but it can't be played. */
  rubble?: boolean;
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
  | 'mending'
  | 'armored'
  | 'shifting'
  | 'embrace'
  | 'snowfall'
  | 'ravenous'
  | 'rockslide';

export type DeckId = 'vellum' | 'lodestone' | 'reliquary' | 'marginalia' | 'nacre' | 'iron' | 'porcelain';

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

/** A part of the shop that a won fight has just opened. */
export type NewShelf = 'apothecary' | 'tomes';

export type ChallengeId = 'shifting-table' | 'minimalist' | 'all-in' | 'alchemists-gambit';

/** What an opponent says it will do after the next play. */
export type ThreatId = 'snatch' | 'steal' | 'sap' | 'hush' | 'petrify' | 'root' | 'heat' | 'thirst' | 'freeze' | 'maul' | 'purify'
  | 'hook' | 'smother' | 'ignite' | 'cage' | 'web' | 'brand'
  | 'ice' | 'camouflage' | 'duel' | 'tangle' | 'cocoon' | 'gale'
  | 'spores' | 'spear' | 'regrow' | 'smolder' | 'gulp' | 'gnaw' | 'ferry' | 'moor'
  | 'bite' | 'creep' | 'wed' | 'snuff' | 'rise' | 'hunt'
  | 'saw' | 'aim' | 'fetch' | 'stoke' | 'net' | 'lock'
  | 'call' | 'tithe' | 'accuse' | 'stain' | 'lend' | 'crumble'
  | 'burrow' | 'offer' | 'sting' | 'blades' | 'gaze' | 'bloom';

/** What a normal enemy has done to a card in hand. A fight only ever holds one kind, and a card one at a time. */
export type Ailment = 'burning' | 'caged' | 'webbed' | 'branded' | 'frozen' | 'tangled' | 'snowed' | 'cocooned' | 'embraced' | 'spored' | 'gnawed' | 'wedded' | 'netted' | 'chewed' | 'stained' | 'charmed' | 'blooming';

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
  /** No hand breaks through them all, however strong. */
  unbroken?: boolean;
  /** The most of its health one hit takes while it is Armored, where a run has too few plays for the usual share. */
  armorCap?: number;
  weakness: ElementType;
  resistance: ElementType;
  rewardGold: number;
  /** The Duelist sent word ahead, so it has more health. */
  wary?: boolean;
  art: string;
}

export interface ScoringContext {
  patternKey: HandKind;
  /** Elements of the scoring cards. Fossils have none, and Chimeras are counted below. */
  scoringElements: ElementType[];
  /** Scoring Chimeras. Each can stand in for any one element. */
  chimeras: number;
  scoringRanks: number[];
  /** Cards in the play, scoring or not. */
  cardsPlayed: number;
  cardsScored: number;
  discardsLeft: number;
  turnsLeft: number;
  gold: number;
  scoringTreated: number;
  heldMatches: number;
  heldFrost: number;
  discardedFaces: number;
  weakHits: number;
  /** Resisted cards scored this run, with those in this play. */
  resistedScored: number;
  /** Rank of the lowest card staying in hand, or Infinity with none. Stone has no rank to be low. */
  lowestHeld: number;
  shattered: number;
  shatters: number;
  /** Discards already made this fight. */
  fightDiscards: number;
  /** Scoring cards with a pin. */
  scoringPins: number;
  /** The last hand of this fight before this one, and how many times in a row it was played. */
  lastHand?: HandKind;
  handStreak?: number;
  /** The one element of the last discard, if nothing has been played since. */
  lingering?: ElementType;
  /** Reagents applied so far this run. */
  reagentsUsed?: number;
  /** Fights won on the Final Play so far this run. */
  finalPlayWins?: number;
  /** Treatments absorbed by Essence Extractor this run. */
  treatmentsAbsorbed?: number;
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
  cost: number;
  icon: string;
  accent: string;
  description: string;
  /** Enchanted Mirror copies these scoring effects. Passive rules and finishes stay with their owner. */
  retrigger?: 'even' | 'matching' | 'fossil' | 'face';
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
  /** The Held card that Overgrowth Idol turns to Nature once the hand has landed. */
  overgrown?: string;
  /** The rank every 2 in this play takes, under The Usurper. */
  crownedAs?: CardRank;
  /** Scoring cards the opponent resisted. */
  resistHits: number;
  weakHits: number;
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
  /** Surviving cards whose treatments Essence Extractor consumes after scoring. */
  absorbedUids?: string[];
  relicTriggers: RelicTriggerLog[];
  /** The Curio the opponent heated went off, so this hand gets past more of its armor. */
  heated: boolean;
}
