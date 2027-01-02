import { at, names } from './list.ts';
import { ELEMENT_LIST, RELIC_POOL } from './data.ts';
import { levelHand, levelOf } from './pokerEngine.ts';
import type { Profile, ProgressEvent, Unlock } from './progress.ts';
import { type ApothecaryOffer, type DeckChange, type ReagentId, type Specimen } from './reagents.ts';
import { createRng, seedToState } from './rng.ts';
import { fightRules, runRules } from './rules.ts';
import { TWO_PLAY_ARMOR_CAP } from './traits.ts';
import { isBoulder } from './treatments.ts';
import type { Ailment,
  ArcanaCard, CardSpec, ChallengeId, DeckId, ElementType, Enemy, EventId, HandKind, Relic, ThreatId,
} from './types.ts';

/**
 * A run and every move in it, with no knowledge of the screen. Each move takes a run and returns
 * the next one, already settled, with the progress events it caused. The app saves that result at
 * once and then animates its way there; the balance bot plays the same moves.
 */

export interface TomeOffer {
  id: string;
  patternKey: HandKind;
  cost: number;
  purchased: boolean;
}

export interface RunStats {
  tomes: number;
  straights: number;
  /** The last kind of hand played, and how many times in a row. */
  lastHand?: HandKind;
  streak?: number;
  /** Highest single-play damage dealt during this run. */
  bestDamage?: number;
  /** How often each kind of hand was played, for the end of the run. */
  hands?: Partial<Record<HandKind, number>>;
  /** Cards burned with Brimstone or shattered as Crystal this run. */
  cardsLost?: number;
  /** Extra sell value accumulated by Golden Egg across won fights. */
  eggBonus?: number;
  /** Crystal cracks and shatters triggered this run. */
  crystalsTriggered?: number;
  shatters?: number;
  /** Resisted cards scored this run, which Void Prism feeds on. */
  resistedScored?: number;
  /** Reagents applied this run (in fights or in the shop). */
  reagentsUsed?: number;
  /** Bosses beaten on the Final Play this run. */
  finalPlayWins?: number;
  /** Treatments absorbed by Essence Extractor this run. */
  treatmentsAbsorbed?: number;
}

export type CrateKind = 'curio' | 'apothecary' | 'tome';

export interface Crate {
  kind?: CrateKind;
  cost: number;
  items: Relic[] | null;
  reagents?: ReagentId[] | null;
  tomes?: HandKind[] | null;
}

export const isCrateOpen = (crate: Crate | null | undefined): boolean =>
  Boolean(crate && (crate.items || crate.reagents || crate.tomes));

/** The last hand of a run, as it was played. */
export interface FinalHand { kind: HandKind; damage: number; cards: CardSpec[] }

export interface RunState {
  phase: 'playing' | 'shop' | 'victory' | 'defeat';
  deck: DeckId;
  omen: number;
  /** Shareable run seed and current PRNG state for deterministic replays. */
  seed?: string;
  rngState?: number;
  /** The Curios laid out before the first fight, until what the player keeps of them is chosen. */
  opening?: string[];
  /** Set only in runs saved while a win could be played on past Act III. They go on until they are lost. */
  endless?: boolean;
  /** Active Curator Challenge, if any. */
  challenge?: ChallengeId;
  /** Permanent extra Curio slots from the Pale Tailor. */
  extraCurioSlots?: number;
  /** Permanent hand size modifier from the Pale Tailor. */
  handSizeMod?: number;
  /** Permanent discard penalty from the Salt Merchant. */
  discardPenalty?: number;
  /** Owned Curio IDs that are Bound (Omen VI) and cannot be sold. */
  boundCurios?: string[];
  /** Shop Curio IDs that are Bound in the current shop (Omen VI). */
  shopBoundCurios?: string[];
  /** Someone met on the way to the shop, until they have been answered, and everyone met so far. */
  event?: EventId | null;
  met?: EventId[];
  /** What the act's second enemy left: one of these changes to the deck, until it is taken or left. */
  trophy?: ReagentId[] | null;
  /** The run's deck. Changes to its cards last until the run ends. */
  template: CardSpec[];
  encounters: Enemy[];
  encounterIndex: number;
  gold: number;
  relics: Relic[];
  satchel: ReagentId[];
  pokerLevels: Partial<Record<HandKind, number>>;
  runStats: RunStats;
  /** What this run has added to the Collection, announced when it ends. */
  unlocks: Unlock[];

  /** The hand that won the run, kept to show at the end. */
  winningHand?: FinalHand;
  /** The last hand of a lost run, for the same reason. A lost run is never stored, so no save holds one. */
  losingHand?: FinalHand;

  /* The fight */
  enemyHp: number;
  turnsLeft: number;
  discardsLeft: number;
  hand: ArcanaCard[];
  drawPile: ArcanaCard[];
  /** Cards already played or discarded in this fight, waiting to be reshuffled if the draw pile runs short. */
  discardPile?: ArcanaCard[];
  /** Cards in this fight's deck, drawn or not. */
  deckSize: number;
  /** Cards discarded this fight. */
  discarded: number;
  /** The hand kind played on the previous play of this fight, if any. */
  lastFightHand?: HandKind;
  /** How many times in a row it has been played this fight. */
  fightStreak?: number;
  /** Every kind of hand played this fight. Older saves have none. */
  fightHands?: HandKind[];
  /** Flushes played in this fight. */
  flushesThisFight?: number;
  /** The one element of the last discard, until the next play. */
  lingering?: ElementType;
  fightDiscards?: number;
  /** Field Press has given its Salts this fight. */
  pressed?: boolean;
  discardedFaces?: number;
  weakHits?: number;
  /** The card Obsidian Urn turned to Crystal as this fight was dealt. */
  glazed?: string;
  /** What the opponent will do after the next play, and the card or Curio it has its eye on. */
  threat?: ThreatId | null;
  marked?: string;
  /** A second card, which only a boss of act III has its eye on. */
  markedToo?: string;
  /** A broken phase has put a boss's move off already, and won't again. */
  overdue?: boolean;
  /** What it did last. It lasts for one play. */
  hushed?: string;
  /** What a normal enemy has done to cards in this hand. */
  ailing?: { kind: Ailment; ids: string[] };
  /** The Curio on the Hook Hunter's chain, and the plays before it is gone. At 0 it is gone until the fight ends. */
  hooked?: { id: string; left: number };
  /** The rank of the card the Duelist has laid down. */
  duel?: number;
  /** Cards in the Mire Toad's belly. */
  swallowed?: ArcanaCard[];
  /** Cards the Ferryman means to take, and those out in his boat until the play after. */
  boarding?: string[];
  aboard?: ArcanaCard[];
  /** The Wicker Sentinel has caught fire. */
  alight?: boolean;
  /** How far the Stone Angel has come. */
  steps?: number;
  /** The rank in the Ridge Scout's sights. */
  sight?: number;
  /** Curios under the Toll-Keeper's padlocks. Empty once every one is open. */
  locked?: string[];
  /** The Hearth Stalker's fire is out. */
  doused?: boolean;
  /** The hand the Veiled Cantor wants to hear. */
  called?: HandKind;
  /** The Curio in the Archivist's box, and the one lent in its place. */
  loan?: { took: Relic; lent: string };
  /** The Canyon Wyrm is under the sand, where no hand can reach it. */
  under?: boolean;
  /** The element the Stone Idol wants before the next play, and whether it has been given. The Bear can be fed too. */
  wanted?: ElementType;
  fed?: boolean;
  /** Blades the Jade Sentinel still holds, one for each element. */
  blades?: ElementType[];
  /** The Tomb Knight has already got back up. */
  risen?: boolean;
  /** Cards the Blight Treant holds in the hand until they score or a phase breaks. */
  rooted?: string[];

  /* The shop */
  shopRelics: (Relic | null)[];
  shrineOffers: TomeOffer[];
  apothecary: ApothecaryOffer[];
  specimen: Specimen | null;
  /** Seeded sample of the deck, for applying a reagent directly in the shop. */
  shopSample?: CardSpec[];
  /** A sealed crate for sale. Once it is opened its Curios lie on the shelf, and one of them can be taken. */
  crate?: Crate | null;
  rerollCost: number;
  /** Times this shop's shelves have been restocked. A free reroll leaves the price as it was. */
  restocked?: number;
  /** What was paid for goods still carried from this shop. They sell for the same until a reroll or the next fight. */
  paid?: { id: string; cost: number }[];
  /** What each deal since the last thing revealed has changed, as it stood before. It is not saved. */
  takeBacks?: Partial<RunState>[];
}

/** How many of the first Curios are kept. */
export const openingPicks = (run: Pick<RunState, 'deck'>) => (run.deck === 'reliquary' ? 2 : 1);

/** A move's result. `run` is the same object if the move wasn't allowed. */
export interface Move {
  run: RunState;
  events: ProgressEvent[];
}

export const refused = (run: RunState): Move => ({ run, events: [] });

/** Curios doing nothing for now. One opponent either hushes or locks them, never both. */
export const silenced = (run: Pick<RunState, 'hushed' | 'locked'>) => (run.locked?.length ? run.locked : run.hushed);

/**
 * Bone Garden keeps what a run destroys: each lost card stays in the deck as a Fossil. The fight still loses it, so it is
 * first dealt in the next one.
 */
export function bury(run: Pick<RunState, 'template' | 'relics' | 'hushed' | 'locked'>, left: CardSpec[]): CardSpec[] {
  if (names(silenced(run), 'bone-garden') || !run.relics.some((r) => r.id === 'bone-garden')) return left;
  const kept = new Set(left.map((c) => c.uid));
  return [...left, ...run.template.filter((c) => !kept.has(c.uid)).map((c): CardSpec => ({ ...c, treatment: 'fossil', cracked: undefined }))];
}

export const enemyOf = (run: RunState) => at(run.encounters, run.encounterIndex);
/** The ailments that tie cards together. When one of them leaves the hand, the rest are discarded. */
export const TIES: readonly Ailment[] = ['webbed', 'wedded'];
/** Cards still in hand that an enemy has done this to. A tie needs two cards to hold. */
export function ailingIds(run: Pick<RunState, 'ailing' | 'hand'>, kind: Ailment): string[] {
  if (run.ailing?.kind !== kind) return [];
  const ids = run.ailing.ids.filter((id) => run.hand.some((c) => c.id === id));
  return TIES.includes(kind) && ids.length < 2 ? [] : ids;
}
/** What holds a card so that it can be neither played nor discarded. */
const FAST: readonly Ailment[] = ['caged', 'frozen', 'cocooned'];
/** Cards that can't leave the hand at all. */
export function stuckIds(run: Pick<RunState, 'ailing' | 'hand'>): string[] {
  const kind = run.ailing?.kind;
  return [...(kind && FAST.includes(kind) ? ailingIds(run, kind) : []), ...run.hand.filter(isBoulder).map((c) => c.id)];
}
/** Cards a Discard can't take. Some of them can still be played. */
export const boundIds = (run: Pick<RunState, 'ailing' | 'hand'>): string[] =>
  [...stuckIds(run), ...ailingIds(run, 'charmed'), ...ailingIds(run, 'tangled')];
/** Whether the opponent is out of reach. With no Discard left to lure it, it is never under. */
export const isUnder = (run: Pick<RunState, 'under' | 'discardsLeft'>) => Boolean(run.under) && run.discardsLeft > 0;
/** Whether these cards can leave the hand: none of them is held fast. */
export function canLeave(run: Pick<RunState, 'ailing' | 'hand'>, ids: string[]): boolean {
  return !stuckIds(run).some((id) => ids.includes(id));
}
/** What is left of these picks in a hand that has just changed: the cards still there and free, and no more than a hand holds. */
export function stillPicked(run: Pick<RunState, 'ailing' | 'hand'>, ids: string[]): string[] {
  const charmed = ailingIds(run, 'charmed');
  const fast = [...stuckIds(run), ...charmed];
  return ids.filter((id) => run.hand.some((c) => c.id === id) && !fast.includes(id)).slice(0, 5 - charmed.length);
}
/** The cards these would drag out of the hand with them, being tied to one of them. */
export function draggedBy(run: Pick<RunState, 'ailing' | 'hand'>, ids: string[]): string[] {
  const tied = run.ailing && TIES.includes(run.ailing.kind) ? ailingIds(run, run.ailing.kind) : [];
  return tied.some((id) => ids.includes(id)) ? tied.filter((id) => !ids.includes(id)) : [];
}
/** Whether these cards can be played together. Rubble can only be thrown out, and a charmed card goes with every hand. */
export function canPlay(run: Pick<RunState, 'ailing' | 'hand'>, ids: string[]): boolean {
  if (!canLeave(run, ids)) return false;
  if (run.hand.some((c) => c.rubble && ids.includes(c.id))) return false;
  return run.ailing?.kind !== 'charmed' || ailingIds(run, 'charmed').every((id) => ids.includes(id));
}
/** The Archivist gives back what she took, wherever the player has put the Curio she lent. */
export const returnLoan = (run: RunState): RunState =>
  run.loan ? { ...run, relics: run.relics.map((r) => (r.id === run.loan!.lent ? run.loan!.took : r)), loan: undefined } : run;
/** The upcoming Boss of the next fight's act, so shops can telegraph what the player is preparing for. */
export function actBossOf(run: RunState): Enemy | null {
  const next = run.phase === 'shop' ? run.encounters[run.encounterIndex + 1] : enemyOf(run);
  if (!next) return null;
  return run.encounters.find((e) => e.act === next.act && e.isBoss) ?? null;
}
export const MAX_INTEREST = 4;
export const interestFor = (gold: number) => Math.min(MAX_INTEREST, Math.max(0, Math.floor(gold / 5)));
export const rulesOf = (run: RunState) =>
  runRules(run.deck, run.challenge, run.extraCurioSlots ?? 0);
/** Whether resisted cards will cost twice as much against the opponents a shop looks ahead to. */
export const bitterAhead = (run: RunState) => {
  const next = run.encounters[run.encounterIndex + 1];
  return Boolean(next && fightRules(next, run.deck, run.omen, run.challenge).bitterResistance);
};
export const fightRulesOf = (run: RunState) =>
  fightRules(enemyOf(run), run.deck, run.omen, run.challenge, {
    relics: run.relics.filter((r) => !names(silenced(run), r.id)),
    discardsLeft: run.discardsLeft,
    handSizeMod: run.handSizeMod ?? 0,
    discardPenalty: run.discardPenalty ?? 0,
  });
/** What the player has unlocked decides what the shop can stock. */
export type ShopUnlocks = Pick<Profile, 'curios' | 'mechanics' | 'reagents'>;

export const sizeChange = (changes: DeckChange[]) =>
  changes.reduce((n, c) => n + (c.kind === 'add' ? 1 : c.kind === 'remove' ? -1 : 0), 0);

export function sortHand<T extends CardSpec>(cards: T[], by: 'rank' | 'element'): T[] {
  // Chimeras follow the four elements, then cards that have lost theirs, and Fossils, with neither rank nor element, come last.
  const order = (c: T) =>
    c.treatment === 'fossil' ? 6 : c.pale ? 5 : c.treatment === 'chimera' ? 4 : ELEMENT_LIST.indexOf(c.element);
  const rank = (c: T) => (c.treatment === 'fossil' ? 0 : c.rank);
  return [...cards].sort((a, b) =>
    by === 'rank' ? rank(b) - rank(a) || order(a) - order(b) : order(a) - order(b) || rank(b) - rank(a)
  );
}

/** What a run asks of every lineup it deals, at the start and in Endless. */
export const lineupOf = ({ omen, challenge }: Pick<RunState, 'omen' | 'challenge'>) => ({
  omen,
  everyoneStaged: challenge === 'all-in',
  forceShifting: challenge === 'shifting-table',
  // Two plays are the fewest there can be, so Armored gives way to them.
  ...(challenge === 'minimalist' ? { armorCap: TWO_PLAY_ARMOR_CAP } : {}),
});

/** Setup and the first deal must show the same kit, even if a Curio is renamed. */
export function challengeCurios(challenge: ChallengeId): Relic[] {
  const byId = (id: string) => RELIC_POOL.find((r) => r.id === id);
  return challenge === 'all-in' ? [byId('wager-coin')!]
    : challenge === 'alchemists-gambit' ? [byId('alchemists-mortar')!]
    : [];
}

/** Resolves the RNG for a move: explicit test/bot RNG takes precedence; otherwise uses the run's seeded state. */
export function resolveRng(run: Pick<RunState, 'rngState'>, explicit?: () => number) {
  if (explicit) return { random: explicit, save: <T extends RunState>(next: T): T => next };
  if (typeof run.rngState === 'number') {
    const rng = createRng(run.rngState);
    return { random: () => rng.next(), save: <T extends RunState>(next: T): T => ({ ...next, rngState: rng.state }) };
  }
  return { random: Math.random, save: <T extends RunState>(next: T): T => next };
}

/** Rolls for the opponent, and for a shop's extras, apart from the deal, so a seed still deals the cards it always has. */
export function sideRandom(run: RunState, what: string, fallback: () => number) {
  if (!run.seed) return fallback;
  const rng = createRng(seedToState(`${run.seed}-${what}-${run.encounterIndex}-${run.turnsLeft}`));
  return () => rng.next();
}

const changedCards = (run: RunState) => run.template.filter((c) => c.treatment || c.pin).length;
export const holdings = (run: RunState): ProgressEvent => ({
  type: 'holdings',
  curios: run.relics.length,
  gold: run.gold,
  tomes: run.runStats.tomes,
  changed: changedCards(run),
  pinned: run.template.filter((c) => c.pin).length,
  cardsLost: run.runStats.cardsLost ?? 0,
  crystalsTriggered: run.runStats.crystalsTriggered ?? 0,
  reagentsUsed: run.runStats.reagentsUsed ?? 0,
  maxHandLevel: Math.max(1, ...Object.values(run.pokerLevels).map((v) => v ?? 1)),
});

/** A hand that now starts from more than it did. */
export interface HandRaise { kind: HandKind; from: number; to: number }
/** Which hand gained levels between one state of a run and the next, if one did. */
export function raisedBetween(before: RunState, after: RunState): HandRaise | null {
  for (const [kind, to] of Object.entries(after.pokerLevels) as [HandKind, number][]) {
    const from = levelOf(before.pokerLevels, kind);
    if (to > from) return { kind, from, to };
  }
  return null;
}

/** Raises a hand, along with any that shares its level. */
export const raiseHand = (run: RunState, kind: HandKind, by = 1): RunState['pokerLevels'] =>
  ({ ...run.pokerLevels, [levelHand(kind)]: levelOf(run.pokerLevels, kind) + by });

/** Half of what it is worth, or all that was paid if it was bought in this very shop. */
export const sellValue = (relic: Relic, run?: Pick<RunState, 'runStats' | 'paid'>) =>
  (run?.paid?.find((p) => p.id === relic.id)?.cost ?? Math.max(1, Math.floor(relic.cost / 2))) + (relic.id === 'gilded-egg' ? (run?.runStats.eggBonus ?? 0) : 0);

