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

export interface ArcanaCard {
  id: string;
  rank: CardRank;
  element: ElementType;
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
  | 'five_of_a_kind';

export type EnemyTier = 'normal' | 'elite' | 'boss';

export type TraitId =
  | 'warded'
  | 'mending'
  | 'crowding'
  | 'relentless'
  | 'elusive'
  | 'thick-hide'
  | 'armored'
  | 'fleeting';

export type DeckId = 'vellum' | 'lodestone' | 'reliquary' | 'marginalia' | 'nacre' | 'iron';

export interface CardSpec {
  rank: CardRank;
  element: ElementType;
}

export interface Enemy {
  id: string;
  name: string;
  tier: EnemyTier;
  /** 0-based act: 0, 1 or 2 */
  act: number;
  traits: TraitId[];
  isBoss: boolean;
  maxHp: number;
  weakness: ElementType;
  resistance: ElementType;
  rewardGold: number;
  art: string;
}

export interface ScoringContext {
  patternKey: HandKind;
  patternName: string;
  scoringElements: ElementType[];
  scoringRanks: number[];
  scoringCount: number;
  discardsLeft: number;
  turnsLeft: number;
  gold: number;
  enemy: Enemy;
  hitWeakness: boolean;
  /** Plays this fight started with. */
  playsTotal: number;
  /** Cards discarded so far this fight. */
  cardsDiscarded: number;
  /** Elites and bosses defeated so far this run. */
  trophies: number;
  curioCount: number;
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
  shortTag: string;
  description: string;
  evaluate: (ctx: ScoringContext) => RelicEffectResult;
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

export interface ScoreBreakdown {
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
  relicTriggers: RelicTriggerLog[];
}

export type RunPhase = 'menu' | 'playing' | 'shop' | 'victory' | 'defeat';
