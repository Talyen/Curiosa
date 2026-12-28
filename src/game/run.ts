import { at, oneOf } from './list.ts';
import { CHALLENGE_BY_ID } from './challenges.ts';
import { CHARTERS, pickActCharter } from './charters.ts';
import { companions, distinctElements, ELEMENT_LIST, ELEMENTS, isKindred, pickRandomShopRelics, RELIC_POOL } from './data.ts';
import { buildFightDeck, createDeckTemplate, DECK_BY_ID, drawnCopy, nextUid, shuffle } from './decks.ts';
import { createEncounters, createEndlessAct, createRival, raiseStakes, RIVAL_GOLD } from './enemies.ts';
import { ALCHEMIST_GILD_COST, CINDER_GOLD, CRUCIBLE_GOLD, DUEL_HEALTH, EVENTS, favoredHand, favoredHandWith, givenCurio, LESSON_COST, NOTES_GOLD, pickEvent, POLISH_COST, rareCurios, SALT_PINCH_COST, SMALL_WAGER, SPAR_COST, TAILOR_SLEEVE_COST, unpolishedCurio } from './events.ts';
import { CRATE_FINISH, FINISHES, pickFinish, SHELF_FINISH, slotsUsed, withFinish } from './finishes.ts';
import { evaluatePokerScore, isCourt, levelHand, levelOf, playsByLevel, POKER_HAND_DEFS, POKER_HAND_ORDER, raisedNames, scoringTarget } from './pokerEngine.ts';
import type { Profile, ProgressEvent, Unlock } from './progress.ts';
import {
  type ApothecaryOffer, applyReagent, canApply, crystalChanges, type DeckChange, type ReagentId, REAGENTS, REAGENT_LIST,
  reviseFight, type Specimen, STARTING_REAGENTS, stockApothecary, stockSpecimen, stockTrophy, trophyOf,
} from './reagents.ts';
import { createRng, generateSeed, normalizeSeed, seedAttunement, seedToState } from './rng.ts';
import { actName, fightRules, omenFalls, ROMAN, runRules } from './rules.ts';
import { fitStages, MEND_SHARE, ROOT_SHARE, THIRST_SHARE, STEAL_GOLD, stageFloor, stageTop, THREAT_LIST } from './threats.ts';
import { damageDealt, hasTrait, isFaceCard, mendingHeal } from './traits.ts';
import { COPPER_GOLD, elementsOf } from './treatments.ts';
import type {
  ArcanaCard, CardSpec, ChallengeId, CharterId, DeckId, ElementType, Enemy, EventId, HandKind, Relic, ScoreBreakdown, ScoringContext, SkipReward, ThreatId,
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
  /** Cumulative damage dealt across all plays this run. */
  totalDamage?: number;
  /** Cumulative gold earned from cards, bounties, and interest this run. */
  goldEarned?: number;
  /** Plays of only Face cards this run. */
  courts?: number;
  /** How often each kind of hand was played, for the end of the run. */
  hands?: Partial<Record<HandKind, number>>;
  /** Cards burned with Brimstone or shattered as Crystal this run. */
  cardsLost?: number;
  /** Consecutive plays this run without a resisted scoring card. */
  cleanStreak?: number;
  /** Extra sell value accumulated by Gilded Egg across won fights. */
  eggBonus?: number;
  /** Crystal cracks and shatters triggered this run. */
  crystalsTriggered?: number;
  /** Reagents applied this run (in fights or in the shop). */
  reagentsUsed?: number;
  /** Raised Stakes fights won this run. */
  wagersWon?: number;
  /** Treatments absorbed by Siphon Vial this run. */
  treatmentsAbsorbed?: number;
  /** Total plays made this run. */
  playsMade?: number;
  /** Total discards made this run (for Lightened Pack). */
  discardsMade?: number;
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

export interface RunState {
  phase: 'playing' | 'shop' | 'victory' | 'defeat';
  deck: DeckId;
  omen: number;
  /** Shareable run seed and current PRNG state for deterministic replays. */
  seed?: string;
  rngState?: number;
  /** Whether enemy traits are active in this run (preserved for Endless acts). */
  traits?: boolean;
  /** True once the player continues past Act III into Endless mode. */
  endless?: boolean;
  /** Local YYYY-MM-DD date if this run is a Daily Deal. */
  dailyDate?: string;
  /** Old Daily saves without a version keep their original eligibility. */
  dailyPool?: 1;
  /** Active Curator Challenge, if any. */
  challenge?: ChallengeId;
  /** Permanent Act Charters bought during this run. */
  charters?: CharterId[];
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
  /** What the elite just beaten left: one of these changes to the deck, until it is taken or left. */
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
  /** What this run has added to the cabinet, announced when it ends. */
  unlocks: Unlock[];

  /** The hand that won the run, kept to show at the end. */
  winningHand?: { kind: HandKind; damage: number; cards: CardSpec[] };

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
  /** Every play so far struck the enemy's weakness. */
  fightWeakness: boolean;
  /** Cards discarded this fight. */
  discarded: number;
  /** The hand kind played on the previous play of this fight, if any. */
  lastFightHand?: HandKind;
  /** Every kind of hand played this fight. Older saves have none. */
  fightHands?: HandKind[];
  /** Flushes played in this fight. */
  flushesThisFight?: number;
  /** The one element of the last discard, until the next play. */
  lingering?: ElementType;
  /** Whether the current fight was entered with Raised Stakes. */
  wageredFight?: boolean;
  /** Whether Brass Vane has turned the opponent's weakness in this fight. */
  vaneUsed?: boolean;
  /** Whether Mimic's Tooth has made its copy in this fight. */
  toothUsed?: boolean;
  /** What the opponent will do after the next play, and the card or Curio it has its eye on. */
  threat?: ThreatId | null;
  marked?: string;
  /** A broken phase has put a boss's move off already, and won't again. */
  overdue?: boolean;
  /** What it did last. It lasts for one play. */
  braced?: boolean;
  hushed?: string;
  /** Cards the Blight Treant holds in the hand until they score or a phase breaks. */
  rooted?: string[];

  /* The shop */
  shopRelics: (Relic | null)[];
  shrineOffers: TomeOffer[];
  apothecary: ApothecaryOffer[];
  specimen: Specimen | null;
  /** Current Act's permanent Charter offer (persists across rerolls until bought or next Act). */
  shopCharter?: CharterId | null;
  /** 0-indexed act for which `shopCharter` was stocked. */
  charterAct?: number;
  /** Seeded 5-card sample of the deck, for applying a reagent directly in the shop. */
  shopSample?: CardSpec[];
  /** Kept for older saves, where a bet was made apart from the choice of opponent. */
  wagerNext?: boolean;
  /** Another opponent that could be fought next in place of the one in the lineup, and whether it has been chosen. */
  rival?: Enemy | null;
  rivalChosen?: boolean;
  /** True after leaving the shop, while choosing between the two opponents on offer. */
  choosingFight?: boolean;
  /** What passing by the next fight, and the shop after it, would bring. */
  skipReward?: SkipReward | null;
  /** A sealed crate for sale. Once it is opened its Curios lie on the shelf, and one of them can be taken. */
  crate?: Crate | null;
  /** True when House Favor Charter grants one free reroll in this shop. */
  freeRerollAvailable?: boolean;
  rerollCost: number;
}

/** A move's result. `run` is the same object if the move wasn't allowed. */
export interface Move {
  run: RunState;
  events: ProgressEvent[];
}

const refused = (run: RunState): Move => ({ run, events: [] });

export const enemyOf = (run: RunState) => at(run.encounters, run.encounterIndex);
/** The upcoming Boss of the next fight's act, so shops can telegraph what the player is preparing for. */
export function actBossOf(run: RunState): Enemy | null {
  const next = run.phase === 'shop' ? run.encounters[run.encounterIndex + 1] : enemyOf(run);
  if (!next) return null;
  return run.encounters.find((e) => e.act === next.act && e.isBoss) ?? null;
}
export const MAX_INTEREST = 4;
export const WAGER_GOLD_BONUS = 3;
export const WAGER_ELITE_GOLD_BONUS = 4;
/** What beating an opponent pays on top of its bounty for having the stakes raised. */
export const stakesGold = (enemy: Enemy) => (!enemy.raised ? 0 : enemy.tier === 'elite' ? WAGER_ELITE_GOLD_BONUS : WAGER_GOLD_BONUS);
export const interestFor = (gold: number, cap = MAX_INTEREST) => Math.min(cap, Math.max(0, Math.floor(gold / 5)));
export const rulesOf = (run: RunState) =>
  runRules(run.deck, run.omen, run.charters ?? [], run.challenge, run.extraCurioSlots ?? 0);
/** Whether resisted cards will cost twice as much against the opponents a shop looks ahead to. */
export const bitterAhead = (run: RunState) => omenFalls(5, run.omen, run.encounters[run.encounterIndex + 1]?.act ?? 0);
export const fightRulesOf = (run: RunState) =>
  fightRules(enemyOf(run), run.deck, run.omen, run.charters ?? [], run.challenge, {
    relics: run.relics,
    handSizeMod: run.handSizeMod ?? 0,
    discardPenalty: run.discardPenalty ?? 0,
  });
const defeated = (run: RunState, tier: Enemy['tier']) =>
  run.encounters.slice(0, run.encounterIndex).filter((e) => e.tier === tier).length;

/** Same catalogue for every player of a daily, independent of awards earned mid-run. */
const DAILY_POOL: ShopUnlocks = {
  curios: RELIC_POOL.map(r => r.id),
  reagents: REAGENT_LIST.map(r => r.id),
  mechanics: ['apothecary', 'tomes', 'traits', 'omens'],
};

function catalogue(run: RunState, personal: ShopUnlocks) {
  return run.dailyPool === 1 ? DAILY_POOL : personal;
}

/** What the player has unlocked decides what the shop can stock. */
export type ShopUnlocks = Pick<Profile, 'curios' | 'mechanics' | 'reagents'>;

const sizeChange = (changes: DeckChange[]) =>
  changes.reduce((n, c) => n + (c.kind === 'add' ? 1 : c.kind === 'remove' ? -1 : 0), 0);

export function sortHand<T extends CardSpec>(cards: T[], by: 'rank' | 'element'): T[] {
  // Chimeras follow the four elements, and Fossils, with neither rank nor element, come last.
  const order = (c: T) =>
    c.treatment === 'fossil' ? 5 : c.treatment === 'chimera' ? 4 : ELEMENT_LIST.indexOf(c.element);
  const rank = (c: T) => (c.treatment === 'fossil' ? 0 : c.rank);
  return [...cards].sort((a, b) =>
    by === 'rank' ? rank(b) - rank(a) || order(a) - order(b) : order(a) - order(b) || rank(b) - rank(a)
  );
}

/** Setup and the first deal must show the same kit, even if a Curio is renamed. */
export function challengeCurios(challenge: ChallengeId): Relic[] {
  const byId = (id: string) => RELIC_POOL.find((r) => r.id === id);
  return challenge === 'glass-menagerie' ? [byId('glaziers-kiln')!]
    : challenge === 'gilded-cage' ? [byId('gilded-coinpurse')!]
    : challenge === 'all-in' ? [byId('wager-coin')!]
    : challenge === 'alchemists-gambit' ? [byId('alchemists-mortar')!]
    : challenge === 'steady-hand' ? [byId('clockwork-key')!, byId('sundial')!]
    : challenge === 'royal-court' ? [byId('court-mirror')!, byId('sovereign-crown')!]
    : challenge === 'hall-of-mirrors' ? [byId('mirror-frame')!, byId('wax-seal')!]
    : challenge === 'high-roller' ? [byId('minting-die')!]
    : [];
}

export function earnsStageDiscard(run: RunState) {
  return !run.relics.some(r => r.id === 'clockwork-key' && r.id !== run.hushed);
}

/** Resolves the RNG for a move: explicit test/bot RNG takes precedence; otherwise uses the run's seeded state. */
function resolveRng(run: Pick<RunState, 'rngState'>, explicit?: () => number) {
  if (explicit) return { random: explicit, save: <T extends RunState>(next: T): T => next };
  if (typeof run.rngState === 'number') {
    const rng = createRng(run.rngState);
    return { random: () => rng.next(), save: <T extends RunState>(next: T): T => ({ ...next, rngState: rng.state }) };
  }
  return { random: Math.random, save: <T extends RunState>(next: T): T => next };
}

/* ---- Starting ---- */

export function startRun(
  options: {
    deck: DeckId;
    omen: number;
    curios: string[];
    traits: boolean;
    /** Lodestone's element. It comes from the seed unless given. */
    attunement?: ElementType;
    seed?: string;
    dailyDate?: string;
    challenge?: ChallengeId;
  },
  explicitRandom?: () => number
): RunState {
  const { omen, traits, attunement, dailyDate, challenge } = options;
  const curios = dailyDate ? DAILY_POOL.curios : options.curios;
  const deck: DeckId = challenge ? CHALLENGE_BY_ID[challenge].deck : options.deck;
  const cleanSeed = options.seed ? normalizeSeed(options.seed) : '';
  const useSeeded = Boolean(cleanSeed) || !explicitRandom;
  const seed = useSeeded ? (cleanSeed || generateSeed()) : undefined;
  const rng = useSeeded && seed ? createRng(seedToState(seed)) : null;
  const random = rng ? () => rng.next() : (explicitRandom ?? Math.random);

  let template = createDeckTemplate(deck, random, attunement ?? (seed ? seedAttunement(seed) : undefined));
  if (challenge === 'glass-menagerie') {
    const picks = new Set(shuffle(template, random).slice(0, 8).map((c) => c.uid));
    template = template.map((c) => (picks.has(c.uid) ? { ...c, treatment: 'crystal' as const } : c));
  } else if (challenge === 'minimalist') {
    template = template.filter((c) => c.rank >= 8);
  } else if (challenge === 'royal-court') {
    template = template.filter((c) => c.rank >= 10);
  }

  const commons = RELIC_POOL.filter((r) => r.rarity === 'common' && curios.includes(r.id));
  const uncommons = RELIC_POOL.filter((r) => r.rarity === 'uncommon' && curios.includes(r.id));
  const startRelics = challenge ? challengeCurios(challenge)
    : deck === 'reliquary' ? shuffle(uncommons.length ? uncommons : commons, random).slice(0, 1)
    : [];
  const startSatchel: ReagentId[] =
    challenge === 'alchemists-gambit' ? shuffle(STARTING_REAGENTS, random).slice(0, 2) : [];

  const rules = runRules(deck, omen, [], challenge);
  const run: RunState = {
    phase: 'playing',
    deck,
    omen,
    ...(seed ? { seed } : {}),
    ...(rng ? { rngState: rng.state } : {}),
    ...(dailyDate ? { dailyDate, dailyPool: 1 as const } : {}),
    ...(challenge ? { challenge } : {}),
    charters: [],
    traits: challenge ? true : traits,
    template,
    encounters: createEncounters(random, {
      traits: challenge ? true : traits,
      omen,
      forceShifting: challenge === 'shifting-table',
      noBounty: challenge === 'gilded-cage',
    }),
    encounterIndex: 0,
    gold: rules.startingGold,
    relics: startRelics,
    satchel: startSatchel,
    pokerLevels: {},
    runStats: { tomes: 0, straights: 0, bestDamage: 0 },
    unlocks: [],
    enemyHp: 0,
    turnsLeft: 0,
    discardsLeft: 0,
    hand: [],
    drawPile: [],
    deckSize: 0,
    fightWeakness: true,
    discarded: 0,
    shopRelics: [],
    shrineOffers: [],
    apothecary: [],
    specimen: null,
    rerollCost: rules.rerollCost,
  };
  const started = startFight(run, 0, random);
  return rng ? { ...started, rngState: rng.state } : started;
}

export function startFight(run: RunState, encounterIndex = run.encounterIndex + 1, explicitRandom?: () => number): RunState {
  const { random, save } = resolveRng(run, explicitRandom);
  let encounters = run.encounters;
  let enemy = at(encounters, encounterIndex);
  if (run.rival && run.rivalChosen && encounterIndex === run.encounterIndex + 1) {
    enemy = run.rival;
    encounters = encounters.map((e, i) => (i === encounterIndex ? enemy : e));
  }
  // An older save may hold a bet made before the raised opponent was one of the pair.
  if (run.wagerNext || run.challenge === 'all-in') {
    enemy = raiseStakes(enemy, Boolean(run.traits), random);
    encounters = encounters.map((e, i) => (i === encounterIndex ? enemy : e));
  }
  const limits = fightRules(enemy, run.deck, run.omen, run.charters ?? [], run.challenge, {
    relics: run.relics,
    handSizeMod: run.handSizeMod ?? 0,
    discardPenalty: run.discardPenalty ?? 0,
  });
  const staged = fitStages(enemy, limits.plays);
  if (staged !== enemy) {
    enemy = staged;
    encounters = encounters.map((e, i) => (i === encounterIndex ? enemy : e));
  }
  const cards = buildFightDeck(run.template, run.deck, enemy, random);
  return save(announce({
    ...run,
    encounters,
    phase: 'playing',
    encounterIndex,
    enemyHp: enemy.maxHp,
    turnsLeft: limits.plays,
    discardsLeft: limits.discards,
    hand: cards.slice(0, limits.handSize),
    drawPile: cards.slice(limits.handSize),
    discardPile: [],
    deckSize: cards.length,
    fightWeakness: true,
    discarded: 0,
    lastFightHand: undefined,
    fightHands: [],
    flushesThisFight: 0,
    lingering: undefined,
    wagerNext: false,
    rival: null,
    rivalChosen: false,
    choosingFight: false,
    skipReward: null,
    crate: null,
    event: null,
    wageredFight: Boolean(enemy.raised),
    vaneUsed: false,
    toothUsed: false,
    threat: null,
    marked: undefined,
    overdue: undefined,
    braced: false,
    hushed: undefined,
    rooted: undefined,
  }, random));
}

/* ---- Fighting ---- */

/** Rolls for the opponent, and for a shop's extras, apart from the deal, so a seed still deals the cards it always has. */
function sideRandom(run: RunState, what: string, fallback: () => number) {
  if (!run.seed) return fallback;
  const rng = createRng(seedToState(`${run.seed}-${what}-${run.encounterIndex}-${run.turnsLeft}`));
  return () => rng.next();
}

/**
 * The opponent makes up its mind and says so. Nothing follows a last play, so it says nothing before one.
 * A boss whose move was put off means to do the same again, if there is still something to do it to. A heal is not
 * put off, since the next break would leave it nothing to mend, so something else takes its place.
 */
function announce(run: RunState, fallback: () => number, putOff = false): RunState {
  const enemy = enemyOf(run);
  const quiet: RunState = { ...run, threat: null, marked: undefined, overdue: undefined };
  // A first run meets this at its bosses. The rest join in along with traits, and a normal only from act III, and only once.
  if ((!enemy.isBoss && !run.traits) || run.turnsLeft < 2) return quiet;
  if (enemy.tier === 'normal' && (enemy.act < 2 || run.turnsLeft < fightRulesOf(run).plays)) return quiet;
  const fresh = run.hand.filter((c) => c.treatment !== 'fossil');
  const loose = fresh.filter((c) => !run.rooted?.includes(c.id));
  // Only a Curio that can go off is worth heating.
  const live = run.relics.filter((r) => r.id !== run.hushed && (r.evaluate || r.retrigger));
  const alike = (c: CardSpec) => fresh.filter((x) => x.rank === c.rank).length;
  // What each boss's own move could be done to. With nothing there, it does something else.
  const prey: Partial<Record<ThreatId, unknown[]>> = {
    petrify: fresh, root: loose, heat: live, maul: fresh,
    thirst: run.hand.filter(isFaceCard), purify: run.hand.filter((c) => c.treatment),
  };
  const can = (id: ThreatId) => prey[id]?.length !== 0 && !(putOff && (id === 'mend' || id === 'thirst')) &&
    (id !== 'steal' || run.gold > 0) && (id !== 'sap' || run.discardsLeft > 0) && (id !== 'hush' || (run.relics.length > 1 && !run.hushed));
  if (putOff) quiet.overdue = true;
  const again = putOff && run.threat && can(run.threat) ? run.threat : null;
  // It keeps its eye on the same thing while that is still there.
  if (again && run.marked && (again === 'heat' ? live : again === 'purify' ? run.hand.filter((c) => c.treatment) : fresh).some((x) => x.id === run.marked)) {
    return { ...quiet, threat: again, marked: run.marked };
  }
  const own = THREAT_LIST.find((t) => t.by === enemy.id && t.id !== run.threat && can(t.id));
  const able = own ? [own] : THREAT_LIST.filter((t) => !t.by && (!t.boss || enemy.isBoss) && t.id !== run.threat && can(t.id));
  const threat = again ?? oneOf(able, sideRandom(run, 'THREAT', fallback)).id;
  if (threat === 'heat') return { ...quiet, threat, marked: oneOf(live, sideRandom(run, 'HEAT', fallback)).id };
  // The Titan wants the best card, and the Treant the one hardest to be rid of.
  if (threat === 'root') return { ...quiet, threat, marked: at(loose.sort((a, b) => a.rank - b.rank), 0).id };
  // The Bear breaks up the largest set, and the Seraph can't abide a changed card.
  if (threat === 'maul') return { ...quiet, threat, marked: at([...fresh].sort((a, b) => alike(b) - alike(a) || b.rank - a.rank), 0).id };
  if (threat === 'purify') return { ...quiet, threat, marked: at(run.hand.filter((c) => c.treatment).sort((a, b) => b.rank - a.rank), 0).id };
  if (threat !== 'snatch' && threat !== 'petrify') return { ...quiet, threat };
  const highest = (loose.length ? loose : fresh).sort((a, b) => b.rank - a.rank)[0] ?? run.hand[0];
  // With nothing in hand there is no card to mark.
  return highest ? { ...quiet, threat, marked: highest.id } : quiet;
}

/** Does what it said it would, once the hand has been drawn back up. The run comes back as it was if there was nothing to do it to. */
function carryOut(run: RunState, random: () => number, { heated, played, kept }: { heated: boolean; played: ArcanaCard[]; kept: ArcanaCard[] }): RunState {
  switch (run.threat) {
    case 'steal': return run.gold > 0 ? { ...run, gold: Math.max(0, run.gold - STEAL_GOLD) } : run;
    case 'sap': return run.discardsLeft > 0 ? { ...run, discardsLeft: run.discardsLeft - 1 } : run;
    case 'brace': return { ...run, braced: true };
    case 'hush': return run.relics[0] ? { ...run, hushed: run.relics[0].id } : run;
    case 'mend': {
      const enemy = enemyOf(run);
      const enemyHp = Math.min(stageTop(enemy, run.enemyHp), run.enemyHp + Math.round(enemy.maxHp * MEND_SHARE));
      return enemyHp > run.enemyHp ? { ...run, enemyHp } : run;
    }
    case 'snatch': {
      const taken = run.hand.find((c) => c.id === run.marked);
      return taken
        ? { ...run, hand: run.hand.filter((c) => c !== taken), discardPile: [...(run.discardPile ?? []), taken] }
        : run;
    }
    case 'petrify': {
      const held = run.hand.find((c) => c.id === run.marked);
      const card = held && run.template.find((c) => c.uid === held.uid);
      if (!card) return run;
      const stone: CardSpec = { ...card, treatment: 'fossil' };
      return reviseCards(run, run.template.map((c) => (c === card ? stone : c)), [{ kind: 'revise', uid: card.uid, card: stone }], random);
    }
    case 'root': return run.hand.some((c) => c.id === run.marked) ? { ...run, rooted: [...(run.rooted ?? []), run.marked!] } : run;
    case 'thirst': {
      const enemy = enemyOf(run);
      const enemyHp = Math.min(stageTop(enemy, run.enemyHp), run.enemyHp + Math.round(enemy.maxHp * THIRST_SHARE) * kept.filter(isFaceCard).length);
      return enemyHp > run.enemyHp ? { ...run, enemyHp } : run;
    }
    case 'freeze': {
      const element = sharedElement(played);
      const taken = kept.filter((c) => c.treatment !== 'fossil' && c.element === element).map((c) => c.id);
      return taken.length
        ? { ...run, hand: run.hand.filter((c) => !taken.includes(c.id)), discardPile: [...(run.discardPile ?? []), ...run.hand.filter((c) => taken.includes(c.id))] }
        : run;
    }
    case 'maul': {
      const held = run.hand.find((c) => c.id === run.marked);
      if (!held || run.template.length <= 1) return run;
      const torn = reviseCards(run, run.template.filter((c) => c.uid !== held.uid), [{ kind: 'remove', uid: held.uid }], random);
      return { ...torn, runStats: { ...torn.runStats, cardsLost: (torn.runStats.cardsLost ?? 0) + 1 } };
    }
    case 'purify': {
      const held = run.hand.find((c) => c.id === run.marked);
      const card = held && run.template.find((c) => c.uid === held.uid);
      if (!card?.treatment) return run;
      const clean: CardSpec = { ...card, treatment: undefined, cracked: undefined };
      return reviseCards(run, run.template.map((c) => (c === card ? clean : c)), [{ kind: 'revise', uid: card.uid, card: clean }], random);
    }
    case 'heat': return heated ? { ...run, hushed: run.marked } : run;
    default: return run;
  }
}

/** Every card still rooted feeds the Treant, but never past a phase already broken. */
function feed(run: RunState): RunState {
  const held = run.rooted?.length ?? 0;
  if (!held) return run;
  const enemy = enemyOf(run);
  return { ...run, enemyHp: Math.min(stageTop(enemy, run.enemyHp), run.enemyHp + Math.round(enemy.maxHp * ROOT_SHARE) * held) };
}

/** Fills the hand, reshuffling played/discarded cards from this fight under the pile if it runs short. */
function refill(run: RunState, random: () => number, target = fightRulesOf(run).handSize): RunState {
  const needed = target - run.hand.length;
  if (needed <= 0) return run;
  let pile = run.drawPile;
  let discardPile = run.discardPile ?? [];
  if (pile.length < needed) {
    if (discardPile.length > 0) {
      const reshuffled = shuffle(discardPile.map((c) => drawnCopy(c, random)), random);
      pile = [...pile, ...reshuffled];
      discardPile = [];
    } else if (run.discardPile === undefined) {
      // Legacy saved run without discardPile: reshuffle template cards not already in hand or drawPile.
      const inPlay = new Set([...run.hand, ...pile].map((c) => c.uid));
      const missing = run.template.filter((c) => !inPlay.has(c.uid));
      const extra = buildFightDeck(missing, run.deck, undefined, random);
      pile = [...pile, ...shuffle(extra, random)];
    }
  }
  return { ...run, hand: [...run.hand, ...pile.slice(0, needed)], drawPile: pile.slice(needed), discardPile };
}

/** Carries deck changes into the cards of the fight. */
function reviseCards(run: RunState, template: CardSpec[], changes: DeckChange[], random: () => number): RunState {
  const { hand, deck, discard } = reviseFight(
    { hand: run.hand, deck: run.drawPile, discard: run.discardPile ?? [] },
    changes,
    random
  );
  return {
    ...run,
    template,
    hand,
    drawPile: deck,
    ...(run.discardPile !== undefined ? { discardPile: discard } : {}),
    deckSize: run.deckSize + sizeChange(changes),
  };
}

/** Kinds of hand played this fight. A fight saved before these were kept knows only its last. */
const handsPlayed = (run: RunState) => run.fightHands ?? (run.lastFightHand ? [run.lastFightHand] : []);
/** The element these cards share, if every one of them has it (Chimeras match any element). */
const sharedElement = (cards: CardSpec[]): ElementType | undefined => {
  const { elements, chimeras } = elementsOf(cards);
  return elements.length > 0 && elements.length + chimeras === cards.length && new Set(elements).size === 1
    ? elements[0]
    : undefined;
};
const pick = (run: RunState, ids: string[]) =>
  Array.from(new Set(ids)).flatMap((id) => run.hand.filter((c) => c.id === id));
const changedCards = (run: RunState) => run.template.filter((c) => c.treatment || c.pin).length;
const holdings = (run: RunState): ProgressEvent => ({
  type: 'holdings',
  curios: run.relics.length,
  gold: run.gold,
  tomes: run.runStats.tomes,
  changed: changedCards(run),
  pinned: run.template.filter((c) => c.pin).length,
  cardsLost: run.runStats.cardsLost ?? 0,
  crystalsTriggered: run.runStats.crystalsTriggered ?? 0,
  reagentsUsed: run.runStats.reagentsUsed ?? 0,
  satchelFull: run.satchel.length >= rulesOf(run).satchelSize,
  maxHandLevel: Math.max(1, ...Object.values(run.pokerLevels).map((v) => v ?? 1)),
});

/** Curios whose worth grows with the run or the fight, and not with the cards played. */
const RUN_COUNTERS = [
  'hunters-ledger', 'gilded-coinpurse', 'sovereign-crown',
  'scholars-quill', 'unbroken-seal', 'collectors-loupe', 'prism-shard', 'alchemists-mortar', 'wager-coin',
  'siphon-vial', 'tally-stick', 'elemental-chalice', 'runic-compass', 'empty-quiver',
];
/** What a growing Curio waits for, so it can say what it would score then. */
const WHEN_IT_ACTS: Record<string, Partial<ScoringContext>> = {
  'elemental-chalice': { patternKey: 'flush' },
  'runic-compass': { patternKey: 'straight' },
  'empty-quiver': { discardsLeft: 0 },
  'sovereign-crown': { allFaces: true },
};
const FIGHT_COUNTERS = ['alchemist-flask'];

/**
 * Where a Curio that keeps count stands now, in plain words, so nobody has to keep the count for it.
 * Nothing for a Curio that depends only on the cards played.
 */
export function curioStanding(run: RunState, relic: Relic): string | null {
  const fighting = run.phase === 'playing';
  if (relic.id === 'gilded-egg') {
    return `Now sells for $${sellValue(relic, run)}.`;
  }
  if (relic.id === 'mirror-frame') {
    const idx = run.relics.findIndex((r) => r.id === 'mirror-frame');
    if (idx < 0) return null;
    const right = scoringTarget(run.relics, idx, run.hushed);
    return right ? `Copying ${right.name}.` : 'Place to the left of a scoring Curio.';
  }
  if (relic.evaluate && (RUN_COUNTERS.includes(relic.id) || (fighting && FIGHT_COUNTERS.includes(relic.id)))) {
    const owned = run.relics.some((r) => r.id === relic.id);
    const beaten = run.phase === 'playing' ? run : { ...run, encounterIndex: run.encounterIndex + 1 };
    // One that builds on a kind of hand speaks for the kind it is furthest along with.
    const foremost = (counts: Partial<Record<HandKind, number>>) =>
      (Object.entries(counts) as [HandKind, number][]).sort((a, b) => b[1] - a[1])[0];
    const [patternKey, count] = (relic.id === 'tally-stick' && run.runStats.lastHand && [run.runStats.lastHand, 1] as const)
      || (relic.id === 'scholars-quill' && foremost(run.pokerLevels)) || [];
    const best = patternKey ? { patternKey, patternLevel: count } : { patternLevel: 1 };
    const on = patternKey ? ` on ${POKER_HAND_DEFS[patternKey].name}` : '';
    const result = relic.evaluate({
      gold: owned || run.crate?.items ? run.gold : Math.max(0, run.gold - relic.cost),
      trophies: defeated(beaten, 'elite') + defeated(beaten, 'boss'),
      hitWeakness: true,
      courtsHeld: run.runStats.courts,
      lastHand: run.runStats.lastHand,
      handStreak: run.runStats.streak,
      discardsLeft: run.discardsLeft,
      cardsLost: run.runStats.cardsLost ?? 0,
      cleanStreak: run.runStats.cleanStreak ?? 0,
      crystalsTriggered: run.runStats.crystalsTriggered ?? 0,
      reagentsUsed: run.runStats.reagentsUsed ?? 0,
      wagersWon: run.runStats.wagersWon ?? 0,
      treatmentsAbsorbed: run.runStats.treatmentsAbsorbed ?? 0,
      playsMade: run.runStats.playsMade ?? 0,
      discardsMade: run.runStats.discardsMade ?? 0,
      runHands: run.runStats.hands,
      commonCurios: run.relics.filter((r) => r.rarity === 'common' && r.id !== run.hushed).length,
      ...best,
      ...WHEN_IT_ACTS[relic.id],
    } as ScoringContext);
    if (!result.triggered) return 'Adds nothing now.';
    if (result.xMult) return `Now {r:×${result.xMult} Mult}${on}.`;
    return result.addPower ? `Now {b:+${result.addPower} Power}.` : `Now {r:+${result.addMult} Mult}${on}.`;
  }
  if (!fighting) return null;
  if (relic.id === 'mimics-tooth' && run.toothUsed) return 'It has made its copy this fight.';
  if (relic.id === 'harlequin-mask' && handsPlayed(run).length) {
    return `Played so far: ${handsPlayed(run).map((k) => POKER_HAND_DEFS[k].name).join(', ')}.`;
  }
  if (relic.id === 'lingering-censer' && run.lingering) return `Holding ${ELEMENTS[run.lingering].name}.`;
  return null;
}

/** What playing these cards now would score. */
export function scoreCards(run: RunState, cards: ArcanaCard[]): ScoreBreakdown | null {
  const fight = fightRulesOf(run);
  return evaluatePokerScore({
    selectedCards: cards,
    heldCards: run.hand.filter((c) => !cards.includes(c)),
    relics: run.relics,
    patternLevels: run.pokerLevels,
    enemy: enemyOf(run),
    discardsLeft: run.discardsLeft,
    turnsLeft: run.turnsLeft,
    gold: run.gold,
    multScale: rulesOf(run).multScale,
    bitterResistance: fight.bitterResistance,
    playsTotal: fight.plays,
    trophies: defeated(run, 'elite') + defeated(run, 'boss'),
    deckSize: run.template.length,
    lastHand: run.runStats.lastHand,
    handStreak: run.runStats.streak,
    courtsHeld: run.runStats.courts,
    fightHands: handsPlayed(run),
    lingering: run.lingering,
    cardsLost: run.runStats.cardsLost ?? 0,
    cleanStreak: run.runStats.cleanStreak ?? 0,
    crystalsTriggered: run.runStats.crystalsTriggered ?? 0,
    reagentsUsed: run.runStats.reagentsUsed ?? 0,
    wagersWon: run.runStats.wagersWon ?? 0,
    treatmentsAbsorbed: run.runStats.treatmentsAbsorbed ?? 0,
    playsMade: run.runStats.playsMade ?? 0,
    discardsMade: run.runStats.discardsMade ?? 0,
    runHands: run.runStats.hands,
    braced: run.braced,
    hushed: run.hushed,
    heated: run.threat === 'heat' ? run.marked : undefined,
  });
}

export interface Play extends Move {
  cards: ArcanaCard[];
  score: ScoreBreakdown;
  /** What the hand hit for. A stage can end before all of it lands. */
  dealt: number;
  /** Health it left. */
  hpAfter: number;
  healed: number;
  /** It ended a stage, which stops what an elite was about to do and puts a boss's move off once. */
  broke: boolean;
  /** What the opponent did once the hand had landed. */
  acted: ThreatId | null;
  isLethal: boolean;
}

/**
 * Plays cards from the hand. A win leaves the run in its fight with the enemy at 0 health, ready
 * for `openShop`, or in victory after the last fight.
 */
export function playCards(run: RunState, ids: string[], explicitRandom?: () => number): Play | null {
  const { random, save } = resolveRng(run, explicitRandom);
  const cards = pick(run, ids);
  const score =
    cards.length <= 5 && run.phase === 'playing' && run.enemyHp > 0 && run.turnsLeft > 0
      ? scoreCards(run, cards)
      : null;
  if (!score) return null;
  const enemy = enemyOf(run);
  const scoring = cards.filter((c) => score.scoringIds.includes(c.id));
  const { elements, chimeras } = elementsOf(scoring);

  const dealt = damageDealt(enemy, score.finalDamage, score.heated);
  const floor = stageFloor(enemy, run.enemyHp);
  const hpAfter = Math.max(floor, run.enemyHp - dealt);
  const isLethal = hpAfter === 0;
  const broke = !isLethal && hpAfter === floor;
  const healed = isLethal || broke ? 0 : Math.min(stageTop(enemy, hpAfter) - hpAfter, mendingHeal(enemy, elements));
  const isFinal = !run.endless && run.encounterIndex >= run.encounters.length - 1;
  const turnsLeft = run.turnsLeft - 1;
  const isStraight = score.patternKey === 'straight' || score.patternKey === 'straight_flush';
  const isFlush = score.patternKey === 'flush' || score.patternKey === 'straight_flush';
  const bestDamage = Math.max(run.runStats.bestDamage ?? 0, dealt);
  const totalDamage = (run.runStats.totalDamage ?? 0) + dealt;
  const goldEarned = (run.runStats.goldEarned ?? 0) + score.goldEarned;
  const shatteredCount = score.cardSteps.filter((s) => s.crystal === 'shatter').length;
  const crystalHits = score.cardSteps.filter((s) => s.crystal).length;
  const nextCleanStreak = score.hitResistance ? 0 : (run.runStats.cleanStreak ?? 0) + 1;
  const nextFlushes = (run.flushesThisFight ?? 0) + (isFlush ? 1 : 0);
  const nextHands = { ...run.runStats.hands, [score.patternKey]: (run.runStats.hands?.[score.patternKey] ?? 0) + 1 };
  const playedFlush = Boolean((nextHands.flush ?? 0) + (nextHands.straight_flush ?? 0) > 0);
  const playedStraight = Boolean((nextHands.straight ?? 0) + (nextHands.straight_flush ?? 0) > 0);
  const isFirstPlay = run.turnsLeft === fightRulesOf(run).plays;
  const owns = (id: string) => id !== run.hushed && run.relics.some((r) => r.id === id);

  // Crystals crack or shatter for good, including copies waiting in the draw pile.
  const glassUid = cards.find((c) => c.id === score.glassed)?.uid;
  const crystalResult = crystalChanges(
    run.template.map((c) => (c.uid === glassUid ? { ...c, treatment: 'crystal' as const } : c)),
    score.cardSteps.flatMap((s) =>
      s.crystal ? [{ uid: cards.find((c) => c.id === s.id)!.uid, crystal: s.crystal }] : []
    )
  );
  let template = crystalResult.template;
  const changes: DeckChange[] = [...crystalResult.changes];

  // Carving Knife: the first scoring card of each Play permanently gains +4 Power.
  if (owns('carving-knife') && scoring[0]) {
    const targetUid = scoring[0].uid;
    const orig = template.find((c) => c.uid === targetUid);
    if (orig) {
      const honed = { ...orig, bonusPower: (orig.bonusPower ?? 0) + 4 };
      template = template.map((c) => (c.uid === targetUid ? honed : c));
      changes.push({ kind: 'revise', uid: targetUid, card: honed });
    }
  }
  // Siphon Vial: strips treatments from scoring cards (not Fossils) and absorbs them for ×0.35 Mult each.
  let absorbedNow = 0;
  if (owns('siphon-vial') && scoring.length > 0) {
    const seen = new Set<string>();
    for (const sc of scoring) {
      if (seen.has(sc.uid) || !sc.treatment || sc.treatment === 'fossil') continue;
      seen.add(sc.uid);
      const orig = template.find((c) => c.uid === sc.uid);
      if (orig && orig.treatment && orig.treatment !== 'fossil') {
        const stripped: CardSpec = { ...orig, treatment: undefined, cracked: undefined };
        template = template.map((c) => (c.uid === sc.uid ? stripped : c));
        changes.push({ kind: 'revise', uid: sc.uid, card: stripped });
        absorbedNow++;
      }
    }
  }
  // Wax Seal: on first play of a fight, playing a single card adds a copy to the deck.
  if (isFirstPlay && owns('wax-seal') && cards.length === 1) {
    const orig = template.find((c) => c.uid === cards[0]?.uid);
    if (orig) {
      const copy = { ...orig, uid: nextUid(template) };
      template = [...template, copy];
      changes.push({ kind: 'add', card: copy, from: orig.uid });
    }
  }

  const scoringRanks = scoring.filter((c) => c.treatment !== 'fossil').map((c) => c.rank);
  // Mimic's Tooth: the first three of a rank in a fight leave a copy of one behind.
  const bites = !run.toothUsed && owns('mimics-tooth') && isKindred(scoringRanks);
  if (bites) {
    const rank = scoringRanks.find((r) => scoringRanks.filter((x) => x === r).length >= 3);
    const orig = template.find((c) => scoring.some((sc) => sc.rank === rank && sc.uid === c.uid));
    if (orig) {
      const copy = { ...orig, uid: nextUid(template) };
      template = [...template, copy];
      changes.push({ kind: 'add', card: copy, from: orig.uid });
    }
  }
  // Silver Thimble: the best plain card kept back on the winning play becomes a Talisman.
  if (isLethal && owns('silver-thimble')) {
    const kept = run.hand.filter((c) => !cards.includes(c) && !c.treatment).sort((a, b) => b.rank - a.rank)[0];
    const orig = template.find((c) => c.uid === kept?.uid);
    if (orig) {
      const charm: CardSpec = { ...orig, treatment: 'talisman' };
      template = template.map((c) => (c === orig ? charm : c));
      changes.push({ kind: 'revise', uid: orig.uid, card: charm });
    }
  }

  // Shifting trait: swaps weakness and resistance after every play the enemy survives.
  let encounters = run.encounters;
  if (!isLethal && hasTrait(enemy, 'shifting')) {
    const shifted = { ...enemy, weakness: enemy.resistance, resistance: enemy.weakness };
    encounters = encounters.map((e, i) => (i === run.encounterIndex ? shifted : e));
  }
  // Breaking a stage changes what it resists, so the hand that broke it may not break the next.
  if (broke) {
    const now = at(encounters, run.encounterIndex);
    const others = ELEMENT_LIST.filter((el) => el !== now.weakness && el !== now.resistance);
    const resistance = oneOf(others, sideRandom(run, 'BREAK', random));
    encounters = encounters.map((e, i) => (i === run.encounterIndex ? { ...e, resistance } : e));
  }

  // Field Press: defeating any opponent puts a random Reagent in the satchel if there is room.
  let satchel = run.satchel;
  const maxSatchel = rulesOf(run).satchelSize;
  if (isLethal && owns('herbarium') && satchel.length < maxSatchel) {
    const picked = oneOf(STARTING_REAGENTS, random);
    satchel = [...satchel, picked];
  }

  // Scribe's Pin: if held in hand on your winning play, levels up that hand by 1 per pin.
  // A rooted card that didn't score is pulled back, unless this hand tore the roots out.
  const stuck = broke || isLethal ? [] : cards.filter((c) => run.rooted?.includes(c.id) && !score.scoringIds.includes(c.id));
  const spent = cards.filter((c) => !stuck.includes(c));
  const remainingHand = run.hand.filter((c) => !spent.includes(c));
  const scribePins = isLethal ? remainingHand.filter((c) => c.pin === 'silver').length : 0;
  const pokerLevels = scribePins > 0
    ? raiseHand(run, score.patternKey, scribePins)
    : run.pokerLevels;

  const nextPlaysMade = (run.runStats.playsMade ?? 0) + 1;
  const nextAbsorbed = (run.runStats.treatmentsAbsorbed ?? 0) + absorbedNow;

  let next = reviseCards(
    {
      ...run,
      encounters,
      satchel,
      pokerLevels,
      hand: remainingHand,
      ...(run.discardPile !== undefined ? { discardPile: [...run.discardPile, ...spent] } : {}),
    },
    template,
    changes,
    random
  );
  next = {
    ...next,
    enemyHp: hpAfter + healed,
    turnsLeft,
    // Breaking a stage rewards momentum with +1 Discard (unless Clockwork Key locks discards to 0).
    discardsLeft: broke && earnsStageDiscard(run) ? next.discardsLeft + 1 : next.discardsLeft,
    gold: run.gold + score.goldEarned,
    runStats: {
      ...run.runStats,
      straights: run.runStats.straights + (isStraight ? 1 : 0),
      lastHand: score.patternKey,
      streak: run.runStats.lastHand === score.patternKey ? (run.runStats.streak ?? 0) + 1 : 1,
      bestDamage,
      totalDamage,
      goldEarned,
      hands: nextHands,
      courts: (run.runStats.courts ?? 0) + (isCourt(cards) ? 1 : 0),
      cardsLost: (run.runStats.cardsLost ?? 0) + shatteredCount,
      crystalsTriggered: (run.runStats.crystalsTriggered ?? 0) + crystalHits,
      wagersWon: (run.runStats.wagersWon ?? 0) + (isLethal && run.wageredFight ? 1 : 0),
      cleanStreak: nextCleanStreak,
      treatmentsAbsorbed: nextAbsorbed,
      playsMade: nextPlaysMade,
    },
    fightWeakness: run.fightWeakness && score.hitWeakness,
    lastFightHand: score.patternKey,
    fightHands: [...new Set([...handsPlayed(run), score.patternKey])],
    flushesThisFight: nextFlushes,
    toothUsed: Boolean(run.toothUsed || bites),
    lingering: undefined,
    phase: isLethal ? (isFinal ? 'victory' : 'playing') : turnsLeft <= 0 ? 'defeat' : 'playing',
  };
  if (isLethal && isFinal) {
    next.winningHand = {
      kind: score.patternKey,
      damage: dealt,
      cards: cards.map(({ id: _id, ...card }) => card),
    };
  }
  let acted: ThreatId | null = null;
  let mended = 0;
  if (!isLethal) {
    const rooted = broke ? [] : (run.rooted ?? []).filter((id) => next.hand.some((c) => c.id === id));
    next = { ...next, braced: false, hushed: undefined, rooted: rooted.length ? rooted : undefined };
  }
  if (!isLethal && turnsLeft > 0) {
    next = refill(next, random);
    const fed = feed(next);
    const stopped = broke && !run.overdue;
    const after = stopped ? fed : carryOut(fed, random, { heated: score.heated, played: cards, kept: remainingHand });
    if (after !== fed) acted = run.threat ?? null;
    mended = after.enemyHp - next.enemyHp;
    next = announce(after, random, stopped && Boolean(enemy.isBoss && run.threat));
  } else {
    next = { ...next, threat: null, marked: undefined, overdue: undefined };
  }
  next = save(next);

  const events: ProgressEvent[] = [{
    type: 'play',
    kind: score.patternKey,
    elementCount: distinctElements(elements, chimeras),
    straightsThisRun: next.runStats.straights,
    cardsPlayed: cards.length,
    streak: next.runStats.streak,
    handsThisFight: next.fightHands?.length,
    gilded: scoring.filter((c) => c.treatment === 'gilded').length,
    shattered: shatteredCount > 0,
    fossils: scoring.filter((c) => c.treatment === 'fossil').length,
    chimeras,
    heldTalismans: new Set(score.heldSteps.map((s) => s.id)).size,
    damage: dealt,
    deck: run.deck,
    cleanStreak: nextCleanStreak,
    curiosTriggered: score.scoringCurios.length,
    flushAndStraight: playedFlush && playedStraight,
    flushesThisFight: nextFlushes,
    echoScored: scoring.filter((c) => c.pin === 'brass').length,
    scoringFaces: scoring.filter(isFaceCard).length,
    weakHits: elements.filter((e) => e === enemy.weakness).length + chimeras,
    treatedScored: scoring.filter((c) => Boolean(c.treatment)).length,
    heldFaces: remainingHand.filter(isFaceCard).length,
    playsMade: nextPlaysMade,
  }];
  if (score.goldEarned || changes.length || satchel !== run.satchel || scribePins > 0) {
    // The cards pay before the enemy can steal. Record what the player held then.
    events.push(holdings({ ...next, gold: run.gold + score.goldEarned }));
  }
  if (isLethal) {
    events.push({
      type: 'fight-won',
      tier: enemy.tier,
      enemyId: enemy.id,
      enemyTraits: enemy.traits,
      wagered: Boolean(run.wageredFight),
      goldOnWin: next.gold,
      act: enemy.act + 1,
      lethalCards: cards.length,
      lethalAllResisted: elementsOf(cards).elements.filter((e) => e === enemy.resistance).length === cards.length,
      firstPlay: run.turnsLeft === fightRulesOf(run).plays,
      elitesThisRun: defeated(run, 'elite') + (enemy.tier === 'elite' ? 1 : 0),
      playsLeft: turnsLeft,
      discardsLeft: run.discardsLeft,
      allWeakness: next.fightWeakness,
      lethalKind: score.patternKey,
      discarded: run.discarded,
      heldFaces: next.hand.filter(isFaceCard).length,
      heldAces: next.hand.filter((c) => c.rank === 14 && c.treatment !== 'fossil').length,
    });
    if (isFinal) {
      events.push({
        type: 'run-won',
        finalHand: score.patternKey,
        deck: run.deck,
        omen: run.omen,
        curios: run.relics.map((r) => r.id),
        act: enemy.act + 1,
        bestDamage,
        traits: run.traits,
        seed: run.seed,
        ...(run.dailyDate ? { dailyDate: run.dailyDate } : {}),
        ...(run.challenge ? { challenge: run.challenge } : {}),
      });
    }
  } else if (turnsLeft <= 0) {
    events.push({
      type: 'run-lost',
      finalHand: score.patternKey,
      deck: run.deck,
      omen: run.omen,
      act: enemy.act + 1,
      bestDamage,
      endless: run.endless,
      traits: run.traits,
      seed: run.seed,
      ...(run.dailyDate ? { dailyDate: run.dailyDate } : {}),
      ...(run.challenge ? { challenge: run.challenge } : {}),
    });
  }
  return { run: next, events, cards, score, dealt, hpAfter, healed: healed + mended, broke, acted, isLethal };
}

export function discardCards(run: RunState, ids: string[], explicitRandom?: () => number): Move {
  const { random, save } = resolveRng(run, explicitRandom);
  const cards = pick(run, ids).filter((c) => !run.rooted?.includes(c.id));
  if (!cards.length || cards.length > 5 || run.discardsLeft <= 0 || run.phase !== 'playing' || run.enemyHp <= 0) {
    return refused(run);
  }
  let encounters = run.encounters;
  let vaneUsed = run.vaneUsed;
  const discarded = sharedElement(cards);
  if (!vaneUsed && discarded && run.relics.some((r) => r.id === 'weathervane')) {
    const { weakness, resistance } = enemyOf(run);
    // Turned against its own resistance, it takes on the old weakness, so the two never match.
    const turned = { weakness: discarded, resistance: resistance === discarded ? weakness : resistance };
    encounters = encounters.map((e, i) => (i === run.encounterIndex ? { ...e, ...turned } : e));
    vaneUsed = true;
  }
  const next = save(refill({
    ...run,
    encounters,
    vaneUsed,
    hand: run.hand.filter((c) => !cards.includes(c)),
    ...(run.discardPile !== undefined ? { discardPile: [...run.discardPile, ...cards] } : {}),
    discardsLeft: run.discardsLeft - 1,
    discarded: run.discarded + cards.length,
    lingering: discarded,
    gold: run.gold + cards.filter((c) => c.pin === 'copper').length * COPPER_GOLD,
    runStats: {
      ...run.runStats,
      discardsMade: (run.runStats.discardsMade ?? 0) + 1,
    },
  }, random));
  const events: ProgressEvent[] = [{
    type: 'discard', count: cards.length, discardedThisFight: next.discarded, oneElement: Boolean(next.lingering),
  }];
  if (next.gold !== run.gold) events.push(holdings(next));
  return { run: next, events };
}

/** Uses a carried reagent on cards in hand, in the order they were chosen. Burned cards aren't replaced until the next draw. */
export function applyFromSatchel(run: RunState, slot: number, ids: string[], explicitRandom?: () => number): Move {
  const { random, save } = resolveRng(run, explicitRandom);
  const carried = run.satchel[slot];
  const reagent = carried && REAGENTS[carried];
  if (!reagent || run.phase !== 'playing' || run.enemyHp <= 0) return refused(run);
  const uniqueIds = Array.from(new Set(ids));
  const cards = uniqueIds.flatMap((id) => run.hand.filter((c) => c.id === id && canApply(reagent, c, run.deck)));
  const { template, changes } = applyReagent(run.template, reagent, cards.map((c) => c.uid), run.deck);
  if (!changes.length) return refused(run);
  const burned = changes.filter((c) => c.kind === 'remove').length;
  const revised = reviseCards(run, template, changes, random);
  // A burn normally waits for the next play or discard. Both need a card.
  const playable = revised.hand.length ? revised : refill(revised, random, 1);
  const next = save({
    ...playable,
    satchel: run.satchel.filter((_, i) => i !== slot),
    runStats: {
      ...run.runStats,
      reagentsUsed: (run.runStats.reagentsUsed ?? 0) + 1,
      ...(burned ? { cardsLost: (run.runStats.cardsLost ?? 0) + burned } : {}),
    },
  });
  return { run: next, events: [{ type: 'reagent-used', reagent: reagent.id }, holdings(next)] };
}

/* ---- The shop ---- */

/** What Minting Die strikes from each discard a won fight never needed. */
const MINT_GOLD = 2;

/** Draws 5 cards from the run's deck for applying a reagent directly in the shop. */
const SHOP_SAMPLE_SIZE = 7;

function drawShopSample(template: CardSpec[], random: () => number): CardSpec[] {
  return shuffle(template, random).slice(0, SHOP_SAMPLE_SIZE);
}

/** The Apothecary's shelf, bare until it is unlocked (or opened by a Porcelain Deck run). */
function stockShelf(
  { mechanics, reagents }: ShopUnlocks,
  rules: ReturnType<typeof runRules>,
  random: () => number,
  options: { wonSpecimen?: boolean; pinned?: boolean; reagentCount?: number } = {}
): Pick<RunState, 'apothecary' | 'specimen'> {
  const won = Boolean(options.wonSpecimen);
  if (!mechanics.includes('apothecary') && !won && !rules.guaranteedSpecimen) return { apothecary: [], specimen: null };
  return {
    apothecary: stockApothecary(reagents, random, options.reagentCount, rules.reagentDiscount),
    specimen: won || rules.guaranteedSpecimen
      ? stockSpecimen(reagents, random, Boolean(rules.pinnedSpecimens || options.pinned), won) : null,
  };
}

function stockCurios(run: RunState, unlocked: ShopUnlocks, random: () => number, act = 0): Relic[] {
  const { curioOffers, priceBump } = rulesOf(run);
  const shown = [...run.relics, ...run.shopRelics].flatMap((r) => (r ? [r.id] : []));
  const fresh = pickRandomShopRelics(shown, curioOffers, unlocked.curios, random, act);
  // With few Curios unlocked, a reroll can run out of new ones. Bring back what was just shown over leaving a gap.
  const held = [...run.relics, ...fresh].map((r) => r.id);
  const again = fresh.length < curioOffers
    ? pickRandomShopRelics(held, curioOffers - fresh.length, unlocked.curios, random, act)
    : [];
  const picked = [...fresh, ...again];
  // One place is kept for whatever has been started, or a build would be left to luck.
  const wanted = companions(run.relics.map((r) => r.id));
  if (picked.length && wanted.length && !picked.some((r) => wanted.includes(r.id))) {
    const [suited] = pickRandomShopRelics([...shown, ...picked.map((r) => r.id)], 1, wanted.filter((id) => unlocked.curios.includes(id)), random, act);
    if (suited) picked[picked.length - 1] = suited;
  }
  const offers = picked.map((r) => ({ ...r, cost: r.cost + priceBump }));
  if (!unlocked.mechanics.includes('apothecary')) return offers;
  return finished(offers, SHELF_FINISH, sideRandom(run, `FINISH-${offers.map((r) => r.id).join()}`, random));
}

const finished = (offers: Relic[], chance: number, random: () => number) =>
  offers.map((r) => (random() < chance ? withFinish(r, pickFinish(random)) : r));

/** After a normal fight. A boss always brings someone, and an elite leaves a trophy instead. */
const EVENT_CHANCE = 0.4;

/** What a boss leaves in the shop, free to open. */
function pickCrate(unlocked: ShopUnlocks, random: () => number): Crate {
  const roll = random();
  const hasApoth = unlocked.mechanics.includes('apothecary') && unlocked.reagents.length >= 3;
  const hasTomes = unlocked.mechanics.includes('tomes');
  if (hasApoth && roll < 0.25) return { kind: 'apothecary', cost: 0, items: null };
  if (hasTomes && roll < (hasApoth ? 0.45 : 0.25)) return { kind: 'tome', cost: 0, items: null };
  return { kind: 'curio', cost: 0, items: null };
}

/** Breaks the seal, and lays out three Curios, Reagents, or Tomes to take one from. */
export function openCrate(run: RunState, unlocked: ShopUnlocks, fallback: () => number = Math.random): Move {
  unlocked = catalogue(run, unlocked);
  const { crate } = run;
  if (run.phase !== 'shop' || !crate || isCrateOpen(crate) || run.gold < crate.cost) return refused(run);
  const random = sideRandom(run, 'CRATE', fallback);
  const kind: CrateKind = crate.kind ?? 'curio';
  if (kind === 'apothecary') {
    const pool = unlocked.reagents.length ? unlocked.reagents : STARTING_REAGENTS;
    const picked = shuffle(pool, random).slice(0, 3);
    if (!picked.length) return refused(run);
    return { run: { ...run, gold: run.gold - crate.cost, crate: { ...crate, kind, reagents: picked } }, events: [] };
  }
  if (kind === 'tome') {
    const pool = POKER_HAND_ORDER;
    const picked = shuffle(pool, random).slice(0, 3);
    if (!picked.length) return refused(run);
    return { run: { ...run, gold: run.gold - crate.cost, crate: { ...crate, kind, tomes: picked } }, events: [] };
  }
  const shown = [...run.relics, ...run.shopRelics].flatMap((r) => (r ? [r.id] : []));
  const act = run.encounters[run.encounterIndex + 1]?.act ?? enemyOf(run).act;
  // It is packed for the act after this one, so it leans to what is rarer.
  const picked = pickRandomShopRelics(shown, 3, unlocked.curios, random, act + 1);
  if (!picked.length) return refused(run);
  return { run: { ...run, gold: run.gold - crate.cost, crate: { ...crate, kind, items: finished(picked, CRATE_FINISH, random) } }, events: [] };
}

/** Leaves what was in the crate. */
export const leaveCrate = (run: RunState): Move =>
  run.phase === 'shop' && isCrateOpen(run.crate) ? { run: { ...run, crate: null }, events: [] } : refused(run);

export interface Bounty {
  from: number;
  reward: number;
  unusedPlays: number;
  interest: number;
  mintingBonus: number;
  wagerBonus: number;
}

/** Appends one Endless act (3 escalated fights) when the current lineup is exhausted. */
function appendEndlessAct(run: RunState, random: () => number): RunState {
  const lastAct = run.encounters[run.encounters.length - 1]?.act ?? 2;
  const seenIds = new Set(run.encounters.slice(-9).map((e) => e.id));
  const extra = createEndlessAct(lastAct + 1, seenIds, random, { ...lineupOf(run), traits: run.traits ?? true });
  return { ...run, endless: true, encounters: [...run.encounters, ...extra] };
}

const lineupOf = (run: RunState) => ({
  traits: run.traits,
  omen: run.omen,
  forceShifting: run.challenge === 'shifting-table',
  noBounty: run.challenge === 'gilded-cage',
});

/**
 * A choice of two for the next normal or elite fight. The second has the stakes raised, and beating the first makes a
 * reroll free. A seed draws them apart from everything else, so its deals and shops stay as they were.
 */
function offerRival(run: RunState, fallback: () => number): Pick<RunState, 'encounters' | 'rival' | 'rivalChosen'> {
  const at = run.encounterIndex + 1;
  const next = run.encounters[at];
  if (!next || next.isBoss) return { encounters: run.encounters, rival: null, rivalChosen: false };
  const rng = run.seed ? createRng(seedToState(`${run.seed}-RIVAL-${at}`)) : null;
  const random = rng ? () => rng.next() : fallback;
  const rival = createRival(next, new Set(run.encounters.map((e) => e.id)), random, lineupOf(run));
  const raise = (e: Enemy) => raiseStakes(e, Boolean(run.traits), random);
  // All In raises both, so the second pays a little more instead.
  const allIn = run.challenge === 'all-in';
  const first = { ...(allIn ? raise(next) : next), ...(run.challenge === 'gilded-cage' ? {} : { freeReroll: true }) };
  const second = raise(rival);
  return {
    encounters: run.encounters.map((e, i) => (i === at ? first : e)),
    rival: allIn ? { ...second, rewardGold: second.rewardGold + RIVAL_GOLD } : second,
    rivalChosen: false,
  };
}

/** Chooses between the two opponents on offer. */
export function chooseRival(run: RunState, chosen: boolean): Move {
  if (run.phase !== 'shop' || !run.rival || Boolean(run.rivalChosen) === chosen) return refused(run);
  return { run: { ...run, rivalChosen: chosen }, events: [] };
}

/** Leaves the shop for the opponent choice screen, clearing any unopened shop crate. */
export function leaveShop(run: RunState): Move {
  if (run.phase !== 'shop' || run.event || run.trophy || isCrateOpen(run.crate) || !run.rival) return refused(run);
  return { run: { ...run, choosingFight: true, crate: null }, events: [] };
}

/** Raises a hand, along with any that shares its level. */
const raiseHand = (run: RunState, kind: HandKind, by = 1): RunState['pokerLevels'] =>
  ({ ...run.pokerLevels, [levelHand(kind)]: levelOf(run.pokerLevels, kind) + by });

function stockTomes(run: RunState, unlocked: ShopUnlocks, rules: ReturnType<typeof runRules>, random: () => number): TomeOffer[] {
  if (!unlocked.mechanics.includes('tomes')) return [];
  const plays = playsByLevel(run.runStats.hands);
  // Five of a Kind takes a shaped deck, so its Tome waits until it has been played.
  const pool: HandKind[] = [...(plays.five_of_a_kind ? ['five_of_a_kind' as const] : []), ...POKER_HAND_ORDER];
  let picks: HandKind[] = [];
  if (run.charters?.includes('deep-tomes')) {
    let fav: HandKind | null = null;
    let max = 0;
    for (const k of pool) {
      const count = plays[k] ?? 0;
      if (count > max) {
        max = count;
        fav = k;
      }
    }
    if (fav) picks.push(fav);
  }
  const rest = shuffle(pool.filter((k) => !picks.includes(k)), random);
  picks = [...picks, ...rest].slice(0, rules.tomeOffers);
  return picks.map((patternKey) => ({ id: `tome-${patternKey}`, patternKey, cost: rules.tomeCost, purchased: false }));
}

/** Whether the run still has something for this reward to go to. Trading in the shop can use up the last of it. */
const hasPlaceFor = (run: RunState, reward: SkipReward) =>
  reward === 'finish' ? run.relics.some((r) => !r.finish)
  : reward === 'reagents' ? run.satchel.length < rulesOf(run).satchelSize
  : true;

/** What a normal fight can be passed by for. An elite or a boss can't be. */
function offerSkip(run: RunState, unlocked: ShopUnlocks, fallback: () => number): SkipReward | null {
  const next = run.encounters[run.encounterIndex + 1];
  if (!next || next.tier !== 'normal') return null;
  const able: SkipReward[] = ['lesson', 'crate'];
  if (hasPlaceFor(run, 'finish')) able.push('finish');
  if (unlocked.mechanics.includes('apothecary') && hasPlaceFor(run, 'reagents')) able.push('reagents');
  return oneOf(able, sideRandom(run, 'SKIP', fallback));
}

/** The Duelist has sent word ahead, so both who could be fought next are ready. */
function warnNext(run: RunState): Pick<RunState, 'encounters' | 'rival'> {
  const wary = (e: Enemy): Enemy => ({ ...e, wary: true, maxHp: Math.round((e.maxHp * DUEL_HEALTH) / 10) * 10 });
  return {
    encounters: run.encounters.map((e, i) => (i === run.encounterIndex + 1 ? wary(e) : e)),
    rival: run.rival && wary(run.rival),
  };
}

const SKIP_LEVELS = 2;

/** What missing the next fight would bring, in words. Nothing while the run has no place for it. */
export function skipOffer(run: RunState): string | null {
  if (run.skipReward && !hasPlaceFor(run, run.skipReward)) return null;
  switch (run.skipReward) {
    case 'crate': return 'a sealed crate, free.';
    case 'finish': return 'a finish on one of your Curios.';
    case 'lesson': return `${SKIP_LEVELS} levels in ${raisedNames(favoredHand(run), run.runStats.hands).join(' and ')}.`;
    case 'reagents': return 'a satchel full of reagents.';
    default: return null;
  }
}

/** Passes by the next fight and the shop after it. The goods here stay as they are, and the elite comes next. */
export function skipFight(run: RunState, unlocked: ShopUnlocks, fallback: () => number = Math.random): Move & { outcome: string } {
  unlocked = catalogue(run, unlocked);
  const reward = run.skipReward;
  if (run.phase !== 'shop' || !reward || run.event || isCrateOpen(run.crate) || !hasPlaceFor(run, reward)) return { ...refused(run), outcome: '' };
  const random = sideRandom(run, 'SKIPPED', fallback);
  const ahead: RunState = { ...run, encounterIndex: run.encounterIndex + 1, wagerNext: false, skipReward: null };
  const next: RunState = { ...ahead, ...offerRival(ahead, random) };
  // The Duelist's warning reaches whoever is fought next, and not only the one passed by.
  if (enemyOf(ahead).wary) Object.assign(next, warnNext(next));
  let outcome = 'The crate is yours to open.';
  if (reward === 'crate') next.crate = { cost: 0, items: null };
  if (reward === 'lesson') {
    const hand = favoredHand(run);
    next.pokerLevels = raiseHand(run, hand, SKIP_LEVELS);
    outcome = `${favoredHandWith(run, 'is', 'are')} now level ${next.pokerLevels[hand]}.`;
  }
  if (reward === 'finish') {
    const plain = run.relics.filter((r) => !r.finish);
    const lucky = oneOf(plain, random);
    const finish = pickFinish(random);
    next.relics = run.relics.map((r) => (r === lucky ? { ...r, finish } : r));
    outcome = `${lucky.name} is now ${FINISHES[finish].name}.`;
  }
  if (reward === 'reagents') {
    const room = rulesOf(run).satchelSize - run.satchel.length;
    next.satchel = [...run.satchel, ...shuffle(unlocked.reagents, random).slice(0, room)];
    outcome = 'Your satchel is full.';
  }
  return { run: next, events: [holdings(next)], outcome };
}

function rollBoundCurios(shopRelics: (Relic | null)[], omen: number, shopAct: number, random: () => number): string[] {
  if (!omenFalls(6, omen, shopAct)) return [];
  return shopRelics
    .filter((r): r is Relic => Boolean(r) && random() < 0.4)
    .map((r) => r.id);
}

/** After a fight is won: pays the bounty and stocks the shop from what the player has unlocked. */
export function openShop(
  run: RunState,
  unlocked: ShopUnlocks,
  explicitRandom?: () => number
): Move & { bounty: Bounty } {
  unlocked = catalogue(run, unlocked);
  const { random, save } = resolveRng(run, explicitRandom);
  const prepared = run.endless && run.encounterIndex >= run.encounters.length - 1
    ? appendEndlessAct(run, random)
    : run;
  const rules = rulesOf(prepared);
  const beaten = enemyOf(prepared);
  const nextEnemy = prepared.encounters[prepared.encounterIndex + 1];
  const shopAct = nextEnemy?.act ?? beaten.act;
  const interest = interestFor(prepared.gold, rules.interestCap);
  const active = (id: string) => prepared.hushed !== id && prepared.relics.some((r) => r.id === id);
  const mintingBonus = active('minting-die') ? prepared.discardsLeft * MINT_GOLD : 0;
  const wagerBonus = prepared.wageredFight ? stakesGold({ ...beaten, raised: true }) : 0;
  const bounty: Bounty = {
    from: prepared.gold,
    reward: beaten.rewardGold,
    unusedPlays: prepared.turnsLeft,
    interest,
    mintingBonus,
    wagerBonus,
  };
  const totalPayout = bounty.reward + bounty.unusedPlays + interest + mintingBonus + wagerBonus;
  const eggGrow = active('gilded-egg') ? 3 : 0;
  const cleared = { ...prepared, shopRelics: [] };
  const chartersOpen = unlocked.mechanics.includes('apothecary') || unlocked.mechanics.includes('tomes');
  const nextCharter = !chartersOpen
    ? null
    : prepared.charterAct === shopAct && prepared.shopCharter !== undefined
      ? prepared.shopCharter
      : pickActCharter(prepared.charters ?? [], random, unlocked);
  const bossCache = beaten.isBoss;
  const wonTrophy = beaten.tier === 'elite' && unlocked.mechanics.includes('apothecary');
  const event = !chartersOpen || wonTrophy || (!bossCache && sideRandom(prepared, 'EVENT', random)() >= EVENT_CHANCE)
    ? null
    : pickEvent({ ...prepared, gold: prepared.gold + totalPayout }, bossCache, sideRandom(prepared, 'WHO', random));
  const eliteWager = Boolean(prepared.wageredFight && beaten.tier === 'elite');
  const nextShopRelics = stockCurios(cleared, unlocked, random, shopAct);
  const next: RunState = save({
    ...cleared,
    hushed: undefined,
    rooted: undefined,
    phase: 'shop',
    gold: prepared.gold + totalPayout,
    runStats: {
      ...prepared.runStats,
      goldEarned: (prepared.runStats.goldEarned ?? 0) + totalPayout,
      ...(eggGrow ? { eggBonus: (prepared.runStats.eggBonus ?? 0) + eggGrow } : {}),
    },
    shopRelics: nextShopRelics,
    shopBoundCurios: rollBoundCurios(nextShopRelics, prepared.omen, shopAct, random),
    shrineOffers: stockTomes(cleared, unlocked, rules, random),
    ...stockShelf(unlocked, rules, random, {
      wonSpecimen: Boolean(prepared.wageredFight),
      pinned: Boolean(eliteWager || (bossCache && rules.guaranteedSpecimen)),
      reagentCount: bossCache ? 3 : undefined,
    }),
    shopCharter: nextCharter,
    charterAct: shopAct,
    event,
    met: event ? [...(prepared.met ?? []), event] : prepared.met,
    trophy: wonTrophy ? stockTrophy(unlocked.reagents, sideRandom(prepared, 'TROPHY', random), rules.pinnedSpecimens) : null,
    shopSample: drawShopSample(prepared.template, random),
    wagerNext: false,
    wageredFight: false,
    choosingFight: false,
    freeRerollAvailable: rules.firstRerollFree || Boolean(beaten.freeReroll),
    rerollCost: rules.rerollCost,
    // A choice of opponent waits, as the Apothecary does, until an elite has been beaten.
    ...(unlocked.mechanics.includes('apothecary') || prepared.dailyDate
      ? offerRival(prepared, random) : { rival: null, rivalChosen: false }),
  });
  next.crate = chartersOpen && bossCache ? pickCrate(unlocked, sideRandom(next, 'CRATE-KIND', random)) : null;
  next.skipReward = next.rival ? offerSkip(next, unlocked, random) : null;
  return { run: next, events: [holdings(next)], bounty };
}

/** Continues a victorious run into Endless mode (Act IV+), paying the Act III boss bounty and opening the shop. */
export function continueEndless(
  run: RunState,
  unlocked: ShopUnlocks,
  explicitRandom?: () => number
): (Move & { bounty: Bounty }) | null {
  if (run.phase !== 'victory') return null;
  const { random, save } = resolveRng(run, explicitRandom);
  // The win has announced what the run brought back. Endless announces only what it adds.
  const extended = appendEndlessAct({ ...run, phase: 'playing', unlocks: [] }, random);
  const shop = openShop(extended, unlocked, random);
  return { ...shop, run: save(shop.run) };
}

export function buyCurio(run: RunState, id: string): Move {
  const unpacked = run.crate?.items;
  const relic = (unpacked ?? run.shopRelics).find((r) => r?.id === id);
  if (run.phase !== 'shop' || !relic || slotsUsed([...run.relics, relic]) > Math.max(rulesOf(run).maxCurios, slotsUsed(run.relics))) return refused(run);
  if (unpacked) {
    const next: RunState = { ...run, relics: [...run.relics, relic], crate: null };
    return { run: next, events: [holdings(next)] };
  }
  if (run.gold < relic.cost) return refused(run);
  const isBound = Boolean(run.shopBoundCurios?.includes(id));
  const next: RunState = {
    ...run,
    gold: run.gold - relic.cost,
    relics: [...run.relics, relic],
    shopRelics: run.shopRelics.map((r) => (r === relic ? null : r)),
    ...(isBound ? { boundCurios: [...(run.boundCurios ?? []), id] } : {}),
  };
  return { run: next, events: [holdings(next)] };
}

export const sellValue = (relic: Relic, run?: Pick<RunState, 'runStats'>) =>
  Math.max(1, Math.floor(relic.cost / 2)) + (relic.id === 'gilded-egg' ? (run?.runStats.eggBonus ?? 0) : 0);

export function sellCurio(run: RunState, id: string): Move {
  const relic = run.relics.find((r) => r.id === id);
  if (!relic || run.phase !== 'shop' || run.boundCurios?.includes(id)) return refused(run);
  const next = {
    ...run,
    relics: run.relics.filter((r) => r !== relic),
    gold: run.gold + sellValue(relic, run),
    runStats: relic.id === 'gilded-egg' ? { ...run.runStats, eggBonus: 0 } : run.runStats,
  };
  return { run: next, events: [{ type: 'curio-sold' }, holdings(next)] };
}

export const reagentSellValue = (id: ReagentId) => Math.max(1, Math.floor(REAGENTS[id].cost / 2));

/** Sells a carried reagent, which makes room in a full satchel. */
export function sellReagent(run: RunState, slot: number): Move {
  const id = run.satchel[slot];
  if (!id || run.phase !== 'shop') return refused(run);
  const next = { ...run, satchel: run.satchel.filter((_, i) => i !== slot), gold: run.gold + reagentSellValue(id) };
  return { run: next, events: [holdings(next)] };
}

/** Whether a Curio that multiplies acts before one that adds, so another order could hit harder. */
export function orderMatters(relics: Relic[]): boolean {
  const first = relics.findIndex((r) => r.description.includes('{x:×') || r.description.includes('{r:×'));
  return first >= 0 && relics.slice(first + 1).some((r) => r.description.includes('{r:+'));
}

/** Curios trigger in the order they are carried, which decides what a multiplier multiplies. */
export function moveCurio(run: RunState, id: string, to: number): Move {
  const relic = run.relics.find((r) => r.id === id);
  if (!relic || (run.phase !== 'shop' && run.phase !== 'playing')) return refused(run);
  const relics = run.relics.filter((r) => r !== relic);
  relics.splice(Math.max(0, Math.min(relics.length, to)), 0, relic);
  if (relics.every((r, i) => r === run.relics[i])) return refused(run);
  return { run: { ...run, relics }, events: [] };
}

/** Reorders a card within the player's hand so card sequencing is under the player's control. */
export function moveCard(run: RunState, id: string, to: number): Move {
  const card = run.hand.find((c) => c.id === id);
  if (!card || run.phase !== 'playing') return refused(run);
  const hand = run.hand.filter((c) => c !== card);
  hand.splice(Math.max(0, Math.min(hand.length, to)), 0, card);
  if (hand.every((c, i) => c === run.hand[i])) return refused(run);
  return { run: { ...run, hand }, events: [] };
}

/** Passes whoever was met. */
export const passEvent = (run: RunState): Move =>
  run.phase === 'shop' && run.event ? { run: { ...run, event: null }, events: [] } : refused(run);

/** Takes one of the choices someone offers. `outcome` says what came of it. */
export function answerEvent(run: RunState, choice: number, unlocked: ShopUnlocks, explicitRandom?: () => number): Move & { outcome: string } {
  unlocked = catalogue(run, unlocked);
  const { random, save } = resolveRng(run, explicitRandom);
  const id = run.event;
  const chosen = id && EVENTS[id].choices(run)[choice];
  if (run.phase !== 'shop' || !id || !chosen || chosen.closed) return { ...refused(run), outcome: '' };
  const hand = favoredHand(run);
  let pokerLevels = run.pokerLevels;
  const raise = (by: number) => { pokerLevels = raiseHand(run, hand, by); };
  let outcome = '';
  let { relics, encounters, rival } = run;
  const fullSample = run.shopSample ?? [];
  const sample = fullSample.slice(0, 5);
  let template = [...run.template];
  let nextSample = [...fullSample];
  let gold = run.gold;
  let extraCurioSlots = run.extraCurioSlots ?? 0;
  let handSizeMod = run.handSizeMod ?? 0;
  let discardPenalty = run.discardPenalty ?? 0;
  let cardsLost = run.runStats.cardsLost ?? 0;
  let eggBonus = run.runStats.eggBonus;

  if (id === 'philosophers-salt') {
    const el = oneOf(ELEMENT_LIST, random);
    const eligible = sample.filter((c) => c.treatment !== 'fossil' && c.treatment !== 'chimera');
    const picked = choice === 1 ? shuffle(eligible, random).slice(0, 2) : eligible;
    const targetUids = new Set(picked.map((c) => c.uid));
    template = template.map((c) => (targetUids.has(c.uid) ? { ...c, element: el, infused: true } : c));
    nextSample = fullSample.map((c) => (targetUids.has(c.uid) ? { ...c, element: el, infused: true } : c));
    if (choice === 1) {
      gold -= SALT_PINCH_COST;
      outcome = `${picked.length} cards come back ${ELEMENTS[el].name}.`;
    } else {
      discardPenalty += 1;
      outcome = `They come back ${ELEMENTS[el].name}. You feel a little slower.`;
    }
  } else if (id === 'aether-vellum') {
    if (choice === 1) {
      gold -= TAILOR_SLEEVE_COST;
      handSizeMod += 1;
      outcome = 'Your sleeves hang loose. Your hand holds one more.';
    } else {
      extraCurioSlots += 1;
      handSizeMod -= 1;
      outcome = 'The pocket fits. Your sleeves are shorter.';
    }
  } else if (id === 'crucible') {
    const count = choice === 1 ? 1 : 3;
    const pay = choice === 1 ? CINDER_GOLD : CRUCIBLE_GOLD;
    const victims = shuffle(sample, random).slice(0, Math.min(count, Math.max(0, template.length - 1)));
    const victimUids = new Set(victims.map((c) => c.uid));
    template = template.filter((c) => !victimUids.has(c.uid));
    cardsLost += victimUids.size;
    gold += pay;
    outcome = `${victims.length === 1 ? '1 card is' : `${victims.length} cards are`} ash, and $${pay} is yours.`;
    const kept = fullSample.filter((c) => !victimUids.has(c.uid));
    const keptSet = new Set(kept.map((c) => c.uid));
    const extras = shuffle(template.filter((c) => !keptSet.has(c.uid)), random).slice(0, Math.max(0, SHOP_SAMPLE_SIZE - kept.length));
    nextSample = [...kept, ...extras];
  } else if (id === 'transmutation') {
    if (choice === 1) {
      const eligible = sample.filter((c) => c.treatment !== 'fossil');
      const picked = shuffle(eligible, random).slice(0, 2);
      const targetUids = new Set(picked.map((c) => c.uid));
      template = template.map((c) => (targetUids.has(c.uid) ? { ...c, treatment: 'gilded', cracked: false } : c));
      nextSample = fullSample.map((c) => (targetUids.has(c.uid) ? { ...c, treatment: 'gilded', cracked: false } : c));
      gold -= ALCHEMIST_GILD_COST;
      outcome = `${picked.length} cards leave the rim in gold leaf.`;
    } else {
      const eligible = sample.filter((c) => c.treatment !== 'fossil');
      if (eligible.length > 0) {
        const targetRank = oneOf(eligible, random).rank;
        const targetUids = new Set(eligible.map((c) => c.uid));
        template = template.map((c) => (targetUids.has(c.uid) ? { ...c, rank: targetRank } : c));
        nextSample = fullSample.map((c) => (targetUids.has(c.uid) ? { ...c, rank: targetRank } : c));
      }
      gold = 0;
      outcome = 'They come out alike. The purse comes out empty.';
    }
  } else if (id === 'dice-table') {
    const stake = choice === 1 ? SMALL_WAGER : Math.floor(run.gold / 2);
    const won = random() < 0.5;
    gold += won ? stake : -stake;
    outcome = won ? `The dice fall your way. You win $${stake}.` : `The dice fall badly. You lose $${stake}.`;
  } else if (id === 'collector') {
    if (choice === 1) {
      const target = unpolishedCurio(run)!;
      const finish = random() < 0.5 ? 'lustrous' : 'radiant';
      gold -= POLISH_COST;
      relics = run.relics.map((r) => (r === target ? { ...r, finish } : r));
      outcome = `${target.name} takes a ${FINISHES[finish].name} sheen.`;
    } else {
      const given = givenCurio(run)!;
      const rares = rareCurios(run, unlocked.curios);
      const found = rares[Math.floor(random() * rares.length)];
      // What the Egg had gained goes with it, as when it is sold.
      if (given.id === 'gilded-egg') eggBonus = 0;
      // With no rare one left to give, the Collector pays well instead.
      if (!found) gold += CRUCIBLE_GOLD;
      relics = found ? run.relics.map((r) => (r === given ? found : r)) : run.relics.filter((r) => r !== given);
      outcome = found ? `${given.name} is gone. ${found.name} is yours.` : `The collector has nothing rare left, and pays $${CRUCIBLE_GOLD}.`;
    }
  } else if (id === 'duelist') {
    if (choice === 1) {
      raise(1);
      gold -= SPAR_COST;
      outcome = `${favoredHandWith(run, 'is', 'are')} now level ${pokerLevels[hand]}.`;
    } else {
      raise(2);
      ({ encounters, rival } = warnNext(run));
      outcome = `${favoredHandWith(run, 'is', 'are')} now level ${pokerLevels[hand]}. Word goes ahead of you.`;
    }
  } else if (id === 'library') {
    raise(choice === 0 ? 1 : -1);
    gold += choice === 0 ? -LESSON_COST : NOTES_GOLD;
    outcome = `${favoredHandWith(run, 'is', 'are')} now level ${pokerLevels[hand]}.`;
  }

  const next: RunState = save({
    ...run,
    gold,
    template,
    shopSample: nextSample,
    event: null,
    pokerLevels,
    relics,
    encounters,
    rival,
    extraCurioSlots,
    handSizeMod,
    discardPenalty,
    runStats: { ...run.runStats, cardsLost, eggBonus },
  });
  return { run: next, events: [holdings(next)], outcome };
}

export function studyTome(run: RunState, offerId: string): Move {
  if (run.phase !== 'shop') return refused(run);
  if (offerId.startsWith('crate-tome-') && run.crate?.tomes) {
    const idx = Number(offerId.slice(11));
    const patternKey = run.crate.tomes[idx];
    if (!patternKey) return refused(run);
    const next: RunState = {
      ...run,
      crate: null,
      pokerLevels: raiseHand(run, patternKey),
      runStats: { ...run.runStats, tomes: run.runStats.tomes + 1 },
    };
    return { run: next, events: [holdings(next)] };
  }
  const offer = run.shrineOffers.find((o) => o.id === offerId);
  if (!offer || offer.purchased || run.gold < offer.cost) return refused(run);
  const next: RunState = {
    ...run,
    gold: run.gold - offer.cost,
    shrineOffers: run.shrineOffers.map((o) => (o === offer ? { ...o, purchased: true } : o)),
    pokerLevels: raiseHand(run, offer.patternKey),
    runStats: { ...run.runStats, tomes: run.runStats.tomes + 1 },
  };
  return { run: next, events: [holdings(next)] };
}

export function buyReagent(run: RunState, offerId: string): Move {
  if (run.phase !== 'shop' || run.satchel.length >= rulesOf(run).satchelSize) return refused(run);
  if (offerId.startsWith('crate-reagent-') && run.crate?.reagents) {
    const idx = Number(offerId.slice(14));
    const reagent = run.crate.reagents[idx];
    if (!reagent) return refused(run);
    const next: RunState = {
      ...run,
      crate: null,
      satchel: [...run.satchel, reagent],
    };
    return { run: next, events: [holdings(next)] };
  }
  const offer = run.apothecary.find((o) => o.id === offerId);
  if (!offer || offer.purchased || run.gold < offer.cost) return refused(run);
  const next = {
    ...run,
    gold: run.gold - offer.cost,
    satchel: [...run.satchel, offer.reagent],
    apothecary: run.apothecary.map((o) => (o === offer ? { ...o, purchased: true } : o)),
  };
  return { run: next, events: [holdings(next)] };
}

/** Buys the Act's permanent Charter upgrade. */
export function buyCharter(run: RunState, id: CharterId): Move {
  const def = CHARTERS[id];
  if (run.phase !== 'shop' || !def || run.shopCharter !== id || run.gold < def.cost) return refused(run);
  const charters = [...(run.charters ?? []), id];
  const next: RunState = {
    ...run,
    gold: run.gold - def.cost,
    charters,
    shopCharter: null,
    ...(id === 'free-reroll' ? { freeRerollAvailable: true } : {}),
  };
  return { run: next, events: [holdings(next)] };
}

/** Adds the prepared card to the deck. The Nacre Deck leaves its element as it was sold. */
export function buySpecimen(run: RunState): Move {
  const offer = run.specimen;
  if (run.phase !== 'shop' || !offer || offer.purchased || run.gold < offer.cost) return refused(run);
  const card = { ...offer.card, uid: nextUid(run.template), ...(run.deck === 'nacre' && { infused: true }) };
  const next = {
    ...run,
    gold: run.gold - offer.cost,
    template: [...run.template, card],
    specimen: { ...offer, purchased: true },
  };
  return { run: next, events: [holdings(next)] };
}

/** The cards laid out, as these changes leave them. */
const reviseSample = (sample: CardSpec[], changes: DeckChange[]) => sample
  .filter((c) => !changes.some((ch) => ch.kind === 'remove' && ch.uid === c.uid))
  .map((c) => {
    const rev = changes.find((ch) => ch.kind === 'revise' && ch.uid === c.uid);
    return rev && rev.kind === 'revise' ? rev.card : c;
  });

/** Takes one of the changes an elite left, on cards from those laid out. It is a prize and not a reagent used. */
export function takeTrophy(run: RunState, choice: number, uids: string[]): Move {
  const id = run.trophy?.[choice];
  const sample = run.shopSample ?? [];
  if (run.phase !== 'shop' || !id) return refused(run);
  const reagent = trophyOf(id);
  const chosen = [...new Set(uids)].filter((uid) => sample.some((c) => c.uid === uid && canApply(reagent, c, run.deck)));
  const { template, changes } = applyReagent(run.template, reagent, chosen, run.deck);
  if (!changes.length) return refused(run);
  const next: RunState = { ...run, template, trophy: null, shopSample: reviseSample(sample, changes) };
  return { run: next, events: [holdings(next)] };
}

export const leaveTrophy = (run: RunState): Move =>
  run.phase === 'shop' && run.trophy ? { run: { ...run, trophy: null }, events: [] } : refused(run);

/** Uses a carried reagent in the shop, on cards from the deck sample laid out there. */
export function applyShopReagent(run: RunState, slot: number, uids: string[], explicitRandom?: () => number): Move {
  const { random, save } = resolveRng(run, explicitRandom);
  const reagentId = run.satchel[slot];
  const sample = run.shopSample ?? [];
  if (run.phase !== 'shop' || !reagentId || !sample.length) return refused(run);
  const reagent = REAGENTS[reagentId];
  const validUids = Array.from(new Set(uids)).filter((uid) => {
    const card = sample.find((c) => c.uid === uid);
    return Boolean(card && canApply(reagent, card, run.deck));
  });
  const { template, changes } = applyReagent(run.template, reagent, validUids, run.deck);
  if (!changes.length) return refused(run);
  const burned = changes.filter((c) => c.kind === 'remove').length;
  let nextSample = reviseSample(sample, changes);
  if (nextSample.length < SHOP_SAMPLE_SIZE) {
    const kept = new Set(nextSample.map((c) => c.uid));
    const extras = shuffle(template.filter((c) => !kept.has(c.uid)), random).slice(0, SHOP_SAMPLE_SIZE - nextSample.length);
    nextSample = [...nextSample, ...extras];
  }
  const next: RunState = save({
    ...run,
    satchel: run.satchel.filter((_, i) => i !== slot),
    template,
    shopSample: nextSample,
    runStats: {
      ...run.runStats,
      reagentsUsed: (run.runStats.reagentsUsed ?? 0) + 1,
      ...(burned ? { cardsLost: (run.runStats.cardsLost ?? 0) + burned } : {}),
    },
  });
  return { run: next, events: [{ type: 'reagent-used', reagent: reagent.id }, holdings(next)] };
}

/** Restocks every shelf except the Act Charter. Costs $1 more each time (or $0 with House Favor). */
export function rerollShop(run: RunState, unlocked: ShopUnlocks, explicitRandom?: () => number): Move {
  unlocked = catalogue(run, unlocked);
  const { random, save } = resolveRng(run, explicitRandom);
  const isFree = Boolean(run.freeRerollAvailable);
  const cost = isFree ? 0 : run.rerollCost;
  if (run.gold < cost || run.phase !== 'shop' || isCrateOpen(run.crate)) return refused(run);
  const nextEnemy = run.encounters[run.encounterIndex + 1];
  const shopAct = nextEnemy?.act ?? enemyOf(run).act;
  const nextShopRelics = stockCurios(run, unlocked, random, shopAct);
  return {
    run: save({
      ...run,
      gold: run.gold - cost,
      shopRelics: nextShopRelics,
      shopBoundCurios: rollBoundCurios(nextShopRelics, run.omen, shopAct, random),
      shrineOffers: stockTomes(run, unlocked, rulesOf(run), random),
      ...stockShelf(unlocked, rulesOf(run), random),
      // What was won stays until it is taken.
      ...(run.specimen?.cost === 0 ? { specimen: run.specimen } : {}),
      shopSample: drawShopSample(run.template, random),
      freeRerollAvailable: false,
      rerollCost: isFree ? run.rerollCost : run.rerollCost + 1,
    }),
    events: [],
  };
}

/** Spoiler-free plain-text summary for sharing a finished run or Daily Deal. */
export function formatRunSummary(run: RunState): string {
  const enemy = enemyOf(run);
  const header = run.dailyDate ? `Curiosa - Daily Deal ${run.dailyDate}` : 'Curiosa';
  const deckName = run.challenge ? CHALLENGE_BY_ID[run.challenge].name : DECK_BY_ID[run.deck].name;
  const omenPart = run.omen > 0 ? ` (Omen ${ROMAN[run.omen]})` : '';
  const actLabel = enemy ? actName(enemy.act) : 'Act I';
  const outcome =
    run.phase === 'victory'
      ? `Victory (${actLabel})`
      : run.endless
        ? `Fell in ${actLabel}`
        : `Defeated in ${actLabel}`;
  const lines = [header, `${deckName}${omenPart}: ${outcome}`];
  const details: string[] = [];
  if (run.runStats.bestDamage) details.push(`Best hand ${run.runStats.bestDamage.toLocaleString('en-US')}`);
  if (run.relics.length) {
    const names = run.relics.map((r) => r.name).join(', ');
    details.push(`${run.relics.length} Curio${run.relics.length === 1 ? '' : 's'} (${names})`);
  }
  if (details.length) lines.push(details.join(', '));
  if (run.seed) lines.push(`Seed ${run.seed}`);
  return lines.join('\n');
}
