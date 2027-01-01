import { at, names, oneOf } from './list.ts';
import { CHALLENGE_BY_ID } from './challenges.ts';
import { distinctElements, ELEMENT_LIST, ELEMENTS, flushCount, isFlushHand, OPENERS, pickStarters, RELIC_POOL } from './data.ts';
import { buildFightDeck, createDeckTemplate, drawnCopy, nextUid, shuffle } from './decks.ts';
import { createEncounters } from './enemies.ts';
import { areNeighbors, asPlayed, evaluatePokerScore, isHumble, matchRank, POKER_HAND_DEFS, scoringTarget } from './pokerEngine.ts';
import type { ProgressEvent } from './progress.ts';
import {
  applyReagent, canApply, crystalChanges, type DeckChange, REAGENTS,
  reviseFight, SALTS_OF,
} from './reagents.ts';
import { createRng, generateSeed, normalizeSeed, seedAttunement, seedToState } from './rng.ts';
import { fightRules, runRules } from './rules.ts';
import { abilityOf, ANGEL_STEPS, bloodMoon, coinTurned, BLOOM_SHARE, BELLY, CAGE_LEAVES, CALLS, RUBBLE_MAX, DUEL_RANKS, ABOARD, FURY_ACT, GRIT_ACT, gritMark, SNOWED, TANGLED, fitStages, healthAfter, HOOK_PLAYS, NETTED, PADLOCKS, SAWN_FROM, TOLL, WEB_MAX, phaseIndexOf, REGROW_SHARE, RISE_SHARE, ROOT_SHARE, THIRST_SHARE, STEAL_GOLD, stageFloor, stageTop, THREAT_LIST, THREATS } from './threats.ts';
import { damageDealt, hasTrait, isFaceCard, mendingHeal } from './traits.ts';
import { COPPER_GOLD, elementsOf, hasElement } from './treatments.ts';
import type {
  Ailment, ArcanaCard, CardRank, CardSpec, ChallengeId, DeckId, ElementType, HandKind, Relic, ScoreBreakdown, ScoringContext, ThreatId,
  Enemy,
} from './types.ts';
import {
  ailingIds, canPlay, draggedBy, isUnder, TIES, returnLoan, boundIds, challengeCurios, enemyOf, fightRulesOf,
  bury, holdings, lineupOf, openingPicks, raiseHand, silenced, refused, resolveRng, rulesOf, sellValue, sideRandom, sizeChange,
  type Move, type RunState,
} from './runState.ts';

/* ---- Starting ---- */

export function startRun(
  options: {
    deck: DeckId;
    omen: number;
    /** Lays out three Curios to choose from before the first fight. A challenge lends its own instead. */
    opening?: boolean;
    /** Lodestone's element. It comes from the seed unless given. */
    attunement?: ElementType;
    seed?: string;
    challenge?: ChallengeId;
  },
  explicitRandom?: () => number
): RunState {
  const { attunement, challenge } = options;
  const omen = challenge ? 0 : options.omen;
  const deck: DeckId = challenge ? CHALLENGE_BY_ID[challenge].deck : options.deck;
  const cleanSeed = options.seed ? normalizeSeed(options.seed) : '';
  const useSeeded = Boolean(cleanSeed) || !explicitRandom;
  const seed = useSeeded ? (cleanSeed || generateSeed()) : undefined;
  const rng = useSeeded && seed ? createRng(seedToState(seed)) : null;
  const random = rng ? () => rng.next() : (explicitRandom ?? Math.random);

  let template = createDeckTemplate(deck, random, attunement ?? (seed ? seedAttunement(seed) : undefined));
  if (challenge === 'minimalist') template = template.filter((c) => c.rank >= 8);

  const rules = runRules(deck, challenge);
  const run: RunState = {
    phase: 'playing',
    deck,
    omen,
    ...(seed ? { seed } : {}),
    ...(rng ? { rngState: rng.state } : {}),
    ...(challenge ? { challenge } : {}),
    template,
    encounters: createEncounters(random, lineupOf({ omen, challenge })),
    encounterIndex: 0,
    gold: 0,
    relics: challenge ? challengeCurios(challenge) : [],
    satchel: [],
    pokerLevels: {},
    runStats: { tomes: 0, straights: 0, bestDamage: 0 },
    unlocks: [],
    enemyHp: 0,
    turnsLeft: 0,
    discardsLeft: 0,
    hand: [],
    drawPile: [],
    deckSize: 0,
    discarded: 0,
    shopRelics: [],
    shrineOffers: [],
    apothecary: [],
    specimen: null,
    rerollCost: rules.rerollCost,
  };
  if (options.opening && !challenge) {
    run.opening = pickStarters([], 3, OPENERS, sideRandom(run, 'OPENING', random)).map((r) => r.id);
  }
  const started = startFight(run, 0, random);
  return rng ? { ...started, rngState: rng.state } : started;
}

/** Keeps some of the first Curios. The first hand is dealt again, since some of them change it. */
export function keepOpening(run: RunState, ids: string[], explicitRandom?: () => number): Move {
  const kept = [...new Set(ids)].filter((id) => run.opening?.includes(id));
  if (!run.opening || kept.length !== ids.length || kept.length !== openingPicks(run)) return refused(run);
  const relics = kept.flatMap((id) => RELIC_POOL.find((r) => r.id === id) ?? []);
  const next = startFight({ ...run, opening: undefined, relics }, 0, explicitRandom);
  return { run: next, events: [holdings(next)] };
}

/** Obsidian Urn turns the lowest card of the opening hand to glass, for good. A treated card keeps what it has. */
function glaze(run: RunState, hand: ArcanaCard[]): Pick<RunState, 'hand' | 'template' | 'glazed'> {
  const [lowest] = run.relics.some((r) => r.id === 'cinder-urn') ? hand.filter((c) => !c.treatment).sort((a, b) => a.rank - b.rank) : [];
  if (!lowest) return { hand, template: run.template, glazed: undefined };
  const glass = <T extends CardSpec>(cards: T[]) => cards.map((c) => (c.uid === lowest.uid ? { ...c, treatment: 'crystal' as const, cracked: undefined } : c));
  return { hand: glass(hand), template: glass(run.template), glazed: lowest.id };
}

export function startFight(run: RunState, encounterIndex = run.encounterIndex + 1, explicitRandom?: () => number): RunState {
  const { random, save } = resolveRng(run, explicitRandom);
  let encounters = run.encounters;
  let enemy = at(encounters, encounterIndex);
  const limits = fightRules(enemy, run.deck, run.omen, run.challenge, {
    relics: run.relics,
    handSizeMod: run.handSizeMod ?? 0,
    discardPenalty: run.discardPenalty ?? 0,
  });
  const staged = fitStages(enemy, limits.plays);
  if (staged !== enemy) {
    enemy = staged;
    encounters = encounters.map((e, i) => (i === encounterIndex ? enemy : e));
  }
  const cards = buildFightDeck(run.template, run.deck, random);
  const { hand, template, glazed } = glaze(run, cards.slice(0, limits.handSize));
  return save(announce(arrive({
    ...run,
    template,
    glazed,
    encounters,
    phase: 'playing',
    encounterIndex,
    enemyHp: enemy.maxHp,
    turnsLeft: limits.plays,
    discardsLeft: limits.discards,
    hand,
    drawPile: cards.slice(limits.handSize),
    discardPile: [],
    deckSize: cards.length,
    discarded: 0,
    lastFightHand: undefined,
    fightStreak: 0,
    fightHands: [],
    flushesThisFight: 0,
    lingering: undefined,
    crate: null,
    event: null,
    paid: undefined,
    takeBacks: undefined,
    fightDiscards: 0,
    pressed: undefined,
    weakHits: 0,
    discardedFaces: 0,
    threat: null,
    marked: undefined,
    markedToo: undefined,
    overdue: undefined,
    hushed: undefined,
    rooted: undefined,
    ailing: undefined,
    hooked: undefined,
    duel: undefined,
    swallowed: undefined,
    boarding: undefined,
    aboard: undefined,
    alight: undefined,
    steps: undefined,
    risen: undefined,
    under: undefined,
    wanted: undefined,
    fed: undefined,
    blades: undefined,
    sight: undefined,
    locked: undefined,
    doused: undefined,
    called: undefined,
    accused: undefined,
    loan: undefined,
  }, random), random));
}

/** Commit an opening deal once, before any cards can be spent or a run can be left. */
export function enterFight(run: RunState): Move {
  if (run.encounterIndex === 0) return { run, events: [{ type: 'run-started', deck: run.deck }, holdings(run)] };
  const enemy = enemyOf(run);
  if (enemy.act === run.encounters[run.encounterIndex - 1]?.act) return { run, events: [] };
  const { deck, omen, seed, challenge, endless } = run;
  return { run, events: [{
    type: 'act-reached', act: enemy.act + 1, bestDamage: run.runStats.bestDamage ?? 0,
    deck, omen, seed, challenge, endless,
  }] };
}

/* ---- Fighting ---- */

/** A normal enemy's own trick. Every run has these, so a new player meets them from the first fight. */
const trickOf = (run: RunState) => {
  const enemy = enemyOf(run);
  return enemy.isBoss ? undefined : abilityOf(enemy.id);
};
/** It has begun before the first play, so a player sees what it does before choosing anything. */
function arrive(run: RunState, random: () => number): RunState {
  const trick = trickOf(run);
  return trick ? useTrick(run, trick.id, sideRandom(run, 'ARRIVE', random)) : run;
}

/** The element most of these cards have. */
const leadOf = (cards: ArcanaCard[]) => {
  const { elements } = elementsOf(cards);
  const count = (el: ElementType) => elements.filter((e) => e === el).length;
  return [...new Set(elements)].sort((a, b) => count(b) - count(a))[0];
};
/** An opponent that has come to resist an element. In the color of its own weakness, it is weak to what it used to resist. */
const hardened = ({ weakness, resistance }: Enemy, lead: ElementType) => ({ resistance: lead, weakness: weakness === lead ? resistance : weakness });

/** What staggering it turns it to resist. It is settled as each stage begins. */
const turnsTo = (run: RunState, scoring: ArcanaCard[]) => {
  const enemy = enemyOf(run);
  const others = ELEMENT_LIST.filter((el) => el !== enemy.weakness && el !== enemy.resistance);
  const rng = createRng(seedToState(`${run.seed}-BREAK-${run.encounterIndex}-${phaseIndexOf(enemy, run.enemyHp)}`));
  return (coinTurned(enemy, run.omen) && leadOf(scoring)) || oneOf(others, () => rng.next());
};

const ail = (run: RunState, kind: Ailment, ids: string[]): RunState => ({ ...run, ailing: ids.length ? { kind, ids } : undefined });
/** Lets go of whatever a reagent has undone: a web around one card, or a dye that no longer shows. */
function easeAilment(run: RunState): RunState {
  const kind = run.ailing?.kind;
  // Burning a card away frees whatever is left tied to nothing.
  if (kind && TIES.includes(kind)) return ail(run, kind, ailingIds(run, kind));
  if (kind === 'gnawed') return ail(run, kind, run.hand.filter((c) => c.pale).map((c) => c.id));
  if (kind === 'embraced') return ail(run, kind, ailingIds(run, kind).filter((id) => run.hand.some((c) => c.id === id && c.rank === QUEEN)));
  if (kind !== 'branded' && kind !== 'snowed') return run;
  const dye = kind === 'branded' ? 'fire' : 'frost';
  const dyed = run.hand.filter((c) => hasElement(c) && c.element === dye).map((c) => c.id);
  return ail(run, kind, ailingIds(run, kind).filter((id) => dyed.includes(id)));
}
/** Highest first. A Fossil shows no rank, so the one it had says nothing. */
const byRank = (cards: ArcanaCard[]) => {
  const shown = (c: ArcanaCard) => (c.treatment === 'fossil' ? 0 : c.rank);
  return [...cards].sort((a, b) => shown(b) - shown(a));
};
/** Cards that can still be caged, highest first, while enough would be left to play with. */
function cageable(run: RunState) {
  const caged = ailingIds(run, 'caged');
  const loose = run.hand.filter((c) => !caged.includes(c.id));
  return loose.length > CAGE_LEAVES ? byRank(loose) : [];
}
/** Stone and frost don't catch, and a Fire card is at home in it. */
const flammable = (cards: ArcanaCard[]) =>
  cards.filter((c) => c.treatment === 'chimera' || (c.treatment !== 'fossil' && c.element !== 'frost' && c.element !== 'fire'));
/** Cards an iron can still turn to Fire, highest first. */
const brandable = (run: RunState) =>
  byRank(dyeable(run.hand, 'fire'));
/** Curios that score, which are the ones worth taking. */
const scoringCurios = (run: RunState) => run.relics.filter((r) => r.evaluate || r.retrigger);

/** Cards whose element an enemy can change. */
const dyeable = (cards: ArcanaCard[], to: ElementType) =>
  cards.filter((c) => hasElement(c) && c.element !== to);

const QUEEN = 12;
/** The card the Countess would turn: the lowest she could raise of these. */
const embraceable = (held: ArcanaCard[]) => byRank(held.filter((c) => c.treatment !== 'fossil' && c.rank < 11)).at(-1);
/** Where the newest patch would spread among these, and the rank it takes there. Past the last card it turns back. */
const spreads = (run: RunState, held: ArcanaCard[]) => {
  const old = ailingIds(run, 'spored');
  const clean = (c: ArcanaCard) => c.treatment !== 'fossil' && !old.includes(c.id);
  const newest = old.filter((id) => held.some((c) => c.id === id)).at(-1);
  const from = held.findIndex((c) => c.id === newest);
  const next = from < 0 ? undefined : held.slice(from + 1).find(clean) ?? held.slice(0, from).filter(clean).at(-1);
  return next && { next, rank: at(held, from).rank };
};
/** What cards kept back are about to turn into, if these are what is kept. */
export function turningAhead(run: RunState, held: ArcanaCard[]): Map<string, Partial<Pick<CardSpec, 'element' | 'rank'>>> {
  if (run.turnsLeft < 2) return new Map();
  const queen = hasTrait(enemyOf(run), 'embrace') ? embraceable(held) : undefined;
  if (queen) return new Map([[queen.id, { rank: QUEEN }]]);
  const spread = run.threat === 'spores' ? spreads(run, held) : undefined;
  if (spread) return new Map([[spread.next.id, { rank: spread.rank }]]);
  return run.threat === 'stain' ? new Map([...lightOn(held)].map(([id, element]) => [id, { element }])) : new Map();
}

/** The heron wants the best card in hand. */
const prized = (run: RunState) => byRank(run.hand)[0]?.id;

/** Whether throwing these away would feed the Bear. */
const feeds = (run: RunState, cards: ArcanaCard[]) =>
  run.threat === 'maul' && hasTrait(enemyOf(run), 'ravenous') && cards.some(isFaceCard);
/** Whether the next Discard sets the opponent off. The hound and the furnace wait for every one, and the Angel for the last of three. */
export const nextDiscardWakes = (run: RunState) => run.discardsLeft > 0 &&
  (run.threat === 'fetch' || run.threat === 'stoke' || (run.threat === 'creep' && run.steps === ANGEL_STEPS - 1));

/** The share of its health the opponent means to give itself back after the next Play, if these are the cards played. A burning one loses it instead. */
export const mendAhead = (run: RunState, played: string[] = [], scored: CardSpec[] = []) => {
  const held = run.hand.filter((c) => !played.includes(c.id));
  const roots = held.filter((c) => run.rooted?.includes(c.id)).length * ROOT_SHARE + mendingHeal(enemyOf(run), elementsOf(scored).elements) / enemyOf(run).maxHp;
  switch (run.threat) {
    case 'thirst': return roots + held.filter(isFaceCard).length * THIRST_SHARE;
    case 'regrow': return REGROW_SHARE;
    case 'smolder': return -REGROW_SHARE;
    case 'bloom': {
      const blooming = ailingIds(run, 'blooming');
      return held.some((c) => blooming.includes(c.id) && c.treatment !== 'fossil' && c.rank < 14) ? BLOOM_SHARE : 0;
    }
    default: return roots;
  }
};

/** Every card its next move is aimed at. One step away, the Angel reaches for every Face card at once. The Frostwarden wants whatever matches a hand of one element. */
export const aimedAt = (run: RunState, chosen: ArcanaCard[] = []): string[] =>
  run.threat === 'heat' ? [] : run.threat === 'thirst' ? run.hand.filter(isFaceCard).map((c) => c.id)
    : run.threat === 'freeze' ? frozenOut(run, chosen)
    : run.threat === 'creep' ? (nextDiscardWakes(run) ? run.hand.filter(isFaceCard).map((c) => c.id) : [])
    : run.threat === 'aim' ? inSights(run, run.hand)
    : run.threat === 'tithe' ? run.hand.filter((c) => c.treatment === 'gilded').map((c) => c.id)
    : run.threat === 'accuse' ? accusedOf(run, run.hand)
    : run.threat === 'ferry' ? (run.boarding ?? []).filter((id) => run.hand.some((c) => c.id === id))
    : run.threat === 'blades' ? underBlades(run.hand, run.blades)
    : [run.marked, run.markedToo].flatMap((id) => id ?? []);
/** The moves of a normal enemy that take a card for being Held, and so can be answered by letting it go. */
const TAKES: ThreatId[] = ['brand', 'cage', 'gnaw', 'bite', 'hunt', 'saw', 'gulp', 'sting', 'cocoon', 'duel', 'offer', 'aim', 'ferry'];
/** Whether, in Act III, it would stand its ground against these cards: its move still has one to take, and nothing they score stops it. */
export const standsGround = (run: RunState, chosen: ArcanaCard[] = [], score: ScoreBreakdown | null = null): boolean => {
  const enemy = enemyOf(run);
  if (enemy.act < GRIT_ACT || !run.threat || (!enemy.isBoss && !TAKES.includes(run.threat)) || !gritMark(enemy, run.enemyHp)) return false;
  const left = run.hand.filter((c) => !chosen.some((x) => x.id === c.id)).map((c) => c.id);
  if (!aimedAt(run, chosen).some((id) => left.includes(id))) return false;
  const scoring = score ? scoringOf(run, chosen, score) : [];
  return !wouldFoil(run, scoring) && !pleases(run, scoring) && !(score && beatsDuel(run, chosen, score));
};
/** What a hand of one element would freeze out of the cards kept back. */
const frozenOut = (run: RunState, chosen: ArcanaCard[]) => {
  const element = sharedElement(chosen);
  return element ? run.hand.filter((c) => !chosen.some((x) => x.id === c.id) && (c.treatment === 'chimera' || (hasElement(c) && c.element === element))).map((c) => c.id) : [];
};
/** Whether scoring these would undo what the enemy has done. */
export const wouldFoil = (run: RunState, scored: CardSpec[]) => {
  const foil = run.threat === 'bite' ? enemyOf(run).weakness : trickOf(run)?.foil;
  const { elements, chimeras } = elementsOf(scored);
  return Boolean(foil && !run.alight && (chimeras > 0 || elements.includes(foil)));
};
/** Each card in hand that would undo what the enemy means to do by itself, scored or, for two of them, thrown away. */
export const answersTo = (run: RunState): string[] => run.hand.filter((c) =>
  wouldFoil(run, [c]) || pleases(run, [c]) ||
  (run.threat === 'duel' && run.duel !== undefined && c.treatment !== 'fossil' && c.rank > run.duel) ||
  (run.threat === 'blades' && run.blades !== undefined && bladesAfter(run, [c]).length < run.blades.length) ||
  (run.threat === 'rise' && !run.risen && elementsOf([c]).elements.includes('arcane')) ||
  (run.threat === 'stoke' && !run.doused && elementsOf([c]).elements.includes('frost'))).map((c) => c.id);
const inSights = (run: RunState, cards: ArcanaCard[]) =>
  cards.filter((c) => c.treatment !== 'fossil' && c.rank === run.sight).map((c) => c.id);
/** Cards the Inquisitor has yet to set alight. */
const accusedOf = (run: RunState, cards: ArcanaCard[]) => {
  const burning = ailingIds(run, 'burning');
  return cards.filter((c) => !burning.includes(c.id) && (c.treatment === 'chimera' || (hasElement(c) && c.element === run.accused))).map((c) => c.id);
};
/** What the Wraith's light would make of these Held cards: each takes the element of the one before it, and the first the last one's. */
export const lightOn = (held: ArcanaCard[]) => {
  const lit = held.filter(hasElement);
  return new Map(lit.flatMap((c, i) => {
    const { element } = at(lit, (i + lit.length - 1) % lit.length);
    return element === c.element ? [] : [[c.id, element] as const];
  }));
};
/** The blades the Sentinel would still hold after these cards score. A Chimera answers all of them. */
export const bladesAfter = (run: Pick<RunState, 'blades'>, scored: CardSpec[]) => {
  const { elements, chimeras } = elementsOf(scored);
  return chimeras ? [] : (run.blades ?? []).filter((el) => !elements.includes(el));
};
/** The Held cards those blades would come down on. */
export const underBlades = (held: ArcanaCard[], blades: ElementType[] = []) =>
  byRank(held.filter((c) => !c.rubble)).slice(0, blades.length).map((c) => c.id);
/** Whether scoring these, or throwing them away, would please the Idol. */
export const pleases = (run: Pick<RunState, 'threat' | 'wanted' | 'fed'>, cards: ArcanaCard[]) => {
  const { elements, chimeras } = elementsOf(cards);
  return run.threat === 'offer' && !run.fed && run.wanted !== undefined && (chimeras > 0 || elements.includes(run.wanted));
};
/** Cards worth stinging, highest first. One that has been changed already keeps what it has. */
/** Cards the Idol could turn, while there is room for another stone. */
const petrifiable = (run: RunState) => {
  const cards = run.hand.filter((c) => !c.rubble);
  return run.hand.length - cards.length < RUBBLE_MAX && cards.length > CAGE_LEAVES ? cards : [];
};
const stingable = (run: RunState) => byRank(run.hand.filter((c) => !c.treatment));
/** Whether a hand is the one the Cantor called, or holds it. */
export const heedsCall = (run: Pick<RunState, 'threat' | 'called'>, kind?: HandKind) =>
  run.threat === 'call' && kind !== undefined &&
  (kind === run.called || (run.called === 'flush' && isFlushHand(kind)) || (run.called === 'straight' && kind === 'straight_flush'));
/** Curios that count through the whole run. */
const RUN_COUNTERS = [
  'prism-shard', 'alchemists-mortar', 'wager-coin',
  'siphon-vial', 'null-prism', 'elemental-chalice', 'runic-compass',
];
/** Curios that would do nothing for a stranger: they need a deck shaped for them, or a run spent feeding them. */
const NEVER_LENT = ['assayers-scale', 'amber-matrix', 'pincushion', 'curators-seal', 'chimera-crest', 'mirror-frame', 'tally-stick', ...RUN_COUNTERS];
/** A Fossil has no rank to halve, and nothing under a 4 has two halves. */
const sawable = (run: RunState) => byRank(run.hand.filter((c) => c.treatment !== 'fossil' && c.rank >= SAWN_FROM));

/** The hand a trick follows. None of it exists as an enemy arrives. */
interface Aftermath {
  /** The Curio its smoke has just left. */
  was?: string;
  /** Cards tied to one that was played, which go after it. */
  pulled?: string[];
  scored?: ArcanaCard[];
  /** What was Held, in the order it lay. */
  kept?: ArcanaCard[];
  /** The hand answered it: the Duelist's card was beaten, the Idol pleased, the Serpent driven off. */
  parried?: boolean;
}
const toss = (run: RunState, ids: string[]): RunState => ({
  ...run,
  hand: run.hand.filter((c) => !ids.includes(c.id)),
  discardPile: [...(run.discardPile ?? []), ...run.hand.filter((c) => ids.includes(c.id))],
});

/** Turns cards just drawn to Frost. */
function snowOn(run: RunState, kept: ArcanaCard[], random: () => number): RunState {
  const drawn = run.hand.filter((c) => !kept.some((k) => k.id === c.id));
  const white = shuffle(dyeable(drawn, 'frost'), random).slice(0, SNOWED).map((c) => c.id);
  if (!white.length) return run;
  const hand = run.hand.map((c) => (white.includes(c.id) ? { ...c, element: 'frost' as const } : c));
  return ail({ ...run, hand }, 'snowed', [...ailingIds(run, 'snowed'), ...white]);
}

/** Drops a stone into the hand. It takes the seat of the last card drawn, which goes back on the pile. */
function dropStone(run: RunState, uid: 'rubble' | 'boulder', kept: ArcanaCard[], random: () => number): RunState {
  const cards = run.hand.filter((c) => !c.rubble);
  if (run.hand.length - cards.length >= RUBBLE_MAX || cards.length <= CAGE_LEAVES) return run;
  const stone = drawnCopy({ uid, rank: 2, element: 'nature', treatment: 'fossil', rubble: true }, random);
  const last = at(run.hand, run.hand.length - 1);
  const seated = run.hand.length >= fightRulesOf(run).handSize && !kept.some((c) => c.id === last.id);
  return seated ? { ...run, hand: [...run.hand.slice(0, -1), stone], drawPile: [last, ...run.drawPile] } : { ...run, hand: [...run.hand, stone] };
}

/** What a boss's trait does after every hand it survives, whatever else it was up to. */
function bearDown(run: RunState, kept: ArcanaCard[], broke: boolean, random: () => number): RunState {
  const enemy = enemyOf(run);
  if (hasTrait(enemy, 'embrace')) {
    const card = embraceable(kept.filter((c) => run.hand.some((h) => h.id === c.id)));
    if (!card) return run;
    const hand = run.hand.map((c) => (c.id === card.id ? { ...c, rank: QUEEN as CardRank } : c));
    return ail({ ...run, hand }, 'embraced', [...ailingIds(run, 'embraced'), card.id]);
  }
  if (hasTrait(enemy, 'snowfall')) return snowOn(run, kept, random);
  return hasTrait(enemy, 'rockslide') && !broke ? dropStone(run, 'boulder', kept, random) : run;
}

/** One turn of a normal enemy's trick. */
function useTrick(run: RunState, id: ThreatId, random: () => number, { was, pulled = [], scored = [], kept = [], parried = false }: Aftermath = {}): RunState {
  switch (id) {
    case 'hook': {
      if (run.hooked) {
        const left = Math.max(0, run.hooked.left - 1);
        return { ...run, hooked: { ...run.hooked, left }, hushed: left ? run.hushed : run.hooked.id };
      }
      const live = scoringCurios(run);
      return live.length ? { ...run, hooked: { id: oneOf(live, random).id, left: HOOK_PLAYS } } : run;
    }
    case 'smother': {
      // With a single Curio it drifts off the shelf and back, or that Curio would never act.
      const next = run.relics.findIndex((r) => r.id === was) + 1;
      const seat = next < run.relics.length ? next : run.relics.length > 1 ? 0 : -1;
      return seat < 0 || !run.relics.length ? run : { ...run, hushed: at(run.relics, seat).id };
    }
    case 'ignite': {
      const ash = ailingIds(run, 'burning');
      const hand = run.hand.filter((c) => !ash.includes(c.id));
      const deckSize = Math.max(0, run.deckSize - (run.hand.length - hand.length));
      const dry = flammable(hand);
      return ail({ ...run, hand, deckSize }, 'burning', dry.length ? [oneOf(dry, random).id] : []);
    }
    case 'cage': {
      const open = cageable(run);
      const target = run.threat === 'cage' ? open.find((c) => c.id === run.marked) : open[0];
      return target ? ail(run, 'caged', [...ailingIds(run, 'caged'), target.id]) : run;
    }
    case 'web': {
      const after = toss(run, pulled);
      const web = pulled.length ? [] : ailingIds(after, 'webbed');
      const free = shuffle(after.hand.filter((c) => !web.includes(c.id)), random).map((c) => c.id);
      if (web.length >= WEB_MAX || free.length < (web.length ? 1 : 2)) return pulled.length ? ail(after, 'webbed', []) : run;
      return ail(after, 'webbed', [...web, ...free.slice(0, web.length ? 1 : 2)]);
    }
    case 'brand': {
      const open = brandable(run);
      const target = run.threat === 'brand' ? open.find((c) => c.id === run.marked) : open[0];
      if (!target) return run;
      const hand = run.hand.map((c) => (c === target ? { ...c, element: 'fire' as const } : c));
      return ail({ ...run, hand }, 'branded', [...ailingIds(run, 'branded'), target.id]);
    }
    case 'ice': {
      // It creeps inward, two cards at a time, and nothing thaws by itself.
      const old = ailingIds(run, 'frozen');
      const held = kept.filter((c) => !old.includes(c.id) && run.hand.some((h) => h.id === c.id));
      // As the fight opens nobody has laid the hand out yet, so its ends are the highest and lowest cards.
      const row = held.length > 1 ? held : byRank(run.hand.filter((c) => !old.includes(c.id)));
      const ends = run.hand.length - old.length - 2 >= CAGE_LEAVES && row.length > 1 ? [at(row, 0).id, at(row, row.length - 1).id] : [];
      return ends.length ? ail(run, 'frozen', [...old, ...ends]) : run;
    }
    case 'camouflage': {
      const enemy = enemyOf(run);
      const lead = leadOf(scored);
      if (!lead || lead === enemy.resistance) return run;
      const turned = { ...enemy, ...hardened(enemy, lead) };
      return { ...run, encounters: run.encounters.map((e, i) => (i === run.encounterIndex ? turned : e)) };
    }
    case 'duel': {
      const cut = !parried && run.threat === 'duel' && run.hand.some((c) => c.id === run.marked);
      return { ...(cut ? toss(run, [run.marked!]) : run), duel: oneOf([...DUEL_RANKS], random) };
    }
    case 'tangle': {
      const old = ailingIds(run, 'tangled');
      const free = shuffle(run.hand.filter((c) => !old.includes(c.id)), random).slice(0, Math.max(0, TANGLED - old.length)).map((c) => c.id);
      return free.length ? ail(run, 'tangled', [...old, ...free]) : run;
    }
    case 'cocoon': {
      // Last play's opens as the next is spun, so there is only ever one.
      const [spun] = ailingIds(run, 'cocooned');
      const hand = run.hand.flatMap((c) => {
        if (c.id !== spun) return [c];
        const moth: ArcanaCard = { ...c, element: 'frost', pale: undefined };
        return [drawnCopy(moth, random), drawnCopy(moth, random)];
      });
      const deckSize = run.deckSize + (hand.length - run.hand.length);
      const next = run.threat === 'cocoon' && hand.length > CAGE_LEAVES ? hand.find((c) => c.id === run.marked) : undefined;
      return spun || next ? ail({ ...run, hand, deckSize }, 'cocooned', next ? [next.id] : []) : run;
    }
    case 'gale': {
      const loose = kept.filter((c) => run.hand.some((h) => h.id === c.id)).map((c) => c.id);
      return loose.length ? refill(toss(run, loose), random) : run;
    }
    case 'spores': {
      const old = ailingIds(run, 'spored');
      const spread = spreads(run, kept.filter((c) => run.hand.some((h) => h.id === c.id)));
      if (spread) {
        const hand = run.hand.map((c) => (c.id === spread.next.id ? { ...c, rank: spread.rank } : c));
        return ail({ ...run, hand }, 'spored', [...old, spread.next.id]);
      }
      // With no patch left to spread from, it starts again in the lowest card.
      const seed = old.length ? undefined : byRank(run.hand.filter((c) => c.treatment !== 'fossil')).at(-1);
      return seed ? ail(run, 'spored', [seed.id]) : run;
    }
    case 'regrow': {
      const enemy = enemyOf(run);
      const enemyHp = Math.min(stageTop(enemy, run.enemyHp), run.enemyHp + Math.round(enemy.maxHp * REGROW_SHARE));
      return enemyHp > run.enemyHp ? { ...run, enemyHp } : run;
    }
    case 'smolder': {
      // Only a hand can end a stage, so the fire leaves it a breath from the end.
      const enemy = enemyOf(run);
      const enemyHp = Math.max(stageFloor(enemy, run.enemyHp) + 1, run.enemyHp - Math.round(enemy.maxHp * REGROW_SHARE));
      return enemyHp < run.enemyHp ? { ...run, enemyHp } : run;
    }
    case 'gulp': {
      const card = run.threat === 'gulp' ? run.hand.find((c) => c.id === run.marked) : undefined;
      return card ? { ...run, hand: run.hand.filter((c) => c !== card), swallowed: [...(run.swallowed ?? []), card] } : run;
    }
    case 'gnaw': {
      const open = byRank(run.hand.filter(hasElement));
      const target = run.threat === 'gnaw' ? open.find((c) => c.id === run.marked) : open[0];
      if (!target) return run;
      const hand = run.hand.map((c) => (c === target ? { ...c, pale: true } : c));
      return ail({ ...run, hand }, 'gnawed', [...ailingIds(run, 'gnawed'), target.id]);
    }
    case 'bite': {
      // The skin it arrives in is its own.
      if (!scored.length) return run;
      const enemy = enemyOf(run);
      const weakness = oneOf(ELEMENT_LIST.filter((el) => el !== enemy.weakness && el !== enemy.resistance), random);
      const hand = parried ? run.hand : run.hand.filter((c) => c.id !== run.marked);
      const deckSize = Math.max(0, run.deckSize - (run.hand.length - hand.length));
      return { ...run, hand, deckSize, encounters: run.encounters.map((e, i) => (i === run.encounterIndex ? { ...e, weakness } : e)) };
    }
    case 'ferry': {
      const going = run.hand.filter((c) => run.boarding?.includes(c.id));
      return going.length ? { ...run, hand: run.hand.filter((c) => !going.includes(c)), aboard: going } : run;
    }
    case 'stoke': {
      const ash = ailingIds(run, 'burning');
      return ash.length ? ail({ ...run, hand: run.hand.filter((c) => !ash.includes(c.id)), deckSize: Math.max(0, run.deckSize - ash.length) }, 'burning', []) : run;
    }
    case 'wed': {
      const after = pulled.length ? ail(toss(run, pulled), 'wedded', []) : run;
      if (ailingIds(after, 'wedded').length || after.hand.length < CAGE_LEAVES) return after;
      const row = byRank(after.hand);
      return ail(after, 'wedded', [at(row, 0).id, at(row, row.length - 1).id]);
    }
    case 'snuff': {
      const sat = run.relics.findIndex((r) => r.id === was);
      const { elements, chimeras } = elementsOf(scored);
      const live = scoringCurios(run);
      if (sat < 0) return live.length ? { ...run, hushed: oneOf(live, random).id } : run;
      if (!chimeras && !elements.includes('fire')) return { ...run, hushed: was };
      // From a lone Curio it goes to the light, and comes back after the next hand.
      return run.relics.length > 1 ? { ...run, hushed: at(run.relics, (sat + 1) % run.relics.length).id } : run;
    }
    case 'hunt': {
      const card = run.threat === 'hunt' ? run.hand.find((c) => c.id === run.marked) : undefined;
      return card ? { ...run, hand: run.hand.filter((c) => c !== card), deckSize: Math.max(0, run.deckSize - 1) } : run;
    }
    case 'saw': {
      const card = run.threat === 'saw' ? run.hand.find((c) => c.id === run.marked) : undefined;
      if (!card) return run;
      const half = { ...card, rank: Math.floor(card.rank / 2) as CardRank };
      return {
        ...run,
        hand: run.hand.flatMap((c) => (c === card ? [drawnCopy(half, random), drawnCopy(half, random)] : [c])),
        deckSize: run.deckSize + 1,
      };
    }
    case 'aim': {
      // A card drawn since was never in its sights.
      const hit = inSights(run, kept).filter((id) => run.hand.some((c) => c.id === id));
      return hit.length ? toss(run, hit) : run;
    }
    case 'net': {
      const caught = ailingIds(run, 'netted');
      const after = caught.length ? toss(run, caught) : run;
      return ail(after, 'netted', shuffle(after.hand, random).slice(0, NETTED).map((c) => c.id));
    }
    case 'tithe': {
      const due = run.threat === 'tithe' ? kept.filter((c) => c.treatment === 'gilded').map((c) => c.id) : [];
      const hand = run.hand.filter((c) => !due.includes(c.id));
      const deckSize = Math.max(0, run.deckSize - (run.hand.length - hand.length));
      const bare = hand.filter((c) => !c.treatment);
      const chosen = bare.length ? oneOf(bare, random) : undefined;
      return { ...run, deckSize, hand: hand.map((c) => (c === chosen ? { ...c, treatment: 'gilded' as const } : c)) };
    }
    case 'accuse': {
      if (run.threat !== 'accuse') return run;
      const ash = ailingIds(run, 'burning');
      const lit = accusedOf(run, kept).filter((id) => run.hand.some((c) => c.id === id));
      const hand = run.hand.filter((c) => !ash.includes(c.id));
      const deckSize = Math.max(0, run.deckSize - (run.hand.length - hand.length));
      return ash.length || lit.length ? ail({ ...run, hand, deckSize }, 'burning', lit) : run;
    }
    case 'stain': {
      // The light moves along the hand as it lay, and what leaves the last card comes round to the first.
      const turned = lightOn(kept.filter((c) => run.hand.some((h) => h.id === c.id)));
      if (!turned.size) return run;
      const hand = run.hand.map((c) => (turned.has(c.id) ? { ...c, element: turned.get(c.id)! } : c));
      return ail({ ...run, hand }, 'stained', [...new Set([...ailingIds(run, 'stained'), ...turned.keys()])]);
    }
    case 'lend': {
      const live = scoringCurios(run);
      const strangers = RELIC_POOL.filter((r) => (r.evaluate || r.retrigger) && !NEVER_LENT.includes(r.id) && !run.relics.some((own) => own.id === r.id));
      if (run.loan || !live.length || !strangers.length) return run;
      const took = oneOf(live, random);
      const lent = oneOf(strangers, random);
      return { ...run, relics: run.relics.map((r) => (r === took ? lent : r)), loan: { took, lent: lent.id } };
    }
    case 'crumble': return dropStone(run, 'rubble', kept, random);
    // Nothing has been played yet as it arrives, so it is in plain sight.
    case 'burrow': return scored.length && run.discardsLeft > 0 ? { ...run, under: true } : run;
    case 'offer': {
      if (run.threat !== 'offer' || run.fed || parried) return run;
      const card = kept.find((c) => c.id === run.marked);
      if (!card || !petrifiable(run).length) return run;
      const stone = drawnCopy({ uid: card.uid, rank: 2, element: 'nature', treatment: 'fossil', rubble: true }, random);
      return { ...run, hand: run.hand.map((c) => (c.id === card.id ? stone : c)), deckSize: Math.max(0, run.deckSize - 1) };
    }
    case 'sting': {
      const open = stingable(run);
      const card = run.threat === 'sting' ? open.find((c) => c.id === run.marked) : open.length ? oneOf(open, random) : undefined;
      return card ? { ...run, hand: run.hand.map((c) => (c === card ? { ...c, treatment: 'crystal' as const, cracked: true } : c)) } : run;
    }
    case 'blades': {
      if (!scored.length) return { ...run, blades: [...ELEMENT_LIST] };
      const cut = underBlades(kept, run.blades).filter((id) => run.hand.some((c) => c.id === id));
      return cut.length ? toss(run, cut) : run;
    }
    case 'gaze': {
      const open = run.hand.filter((c) => c.treatment !== 'fossil');
      return ail(run, 'charmed', open.length ? [oneOf(open, random).id] : []);
    }
    case 'bloom': {
      const [id] = ailingIds(run, 'blooming');
      const card = run.hand.find((c) => c.id === id);
      if (!card) {
        // It starts in the lowest card, which has the most growing to do.
        const seed = byRank(run.hand.filter((c) => c.treatment !== 'fossil')).at(-1);
        return ail(run, 'blooming', seed ? [seed.id] : []);
      }
      // An Ace is in full flower.
      if (card.treatment === 'fossil' || card.rank >= 14) return run;
      const enemy = enemyOf(run);
      const enemyHp = Math.min(stageTop(enemy, run.enemyHp), run.enemyHp + Math.round(enemy.maxHp * BLOOM_SHARE));
      return { ...run, enemyHp, hand: run.hand.map((c) => (c === card ? { ...c, rank: (c.rank + 1) as CardRank } : c)) };
    }
    case 'lock': return run.locked ? run : { ...run, locked: shuffle(scoringCurios(run), random).slice(0, PADLOCKS).map((r) => r.id) };
    default: return run;
  }
}

/** A boss's moves that are aimed at one card. */
const MARKS: ThreatId[] = ['snatch', 'petrify', 'root', 'maul', 'purify'];
/** The cards in hand such a move could be aimed at, the one it wants most first. */
function wants(run: RunState, threat: ThreatId): ArcanaCard[] {
  const fresh = run.hand.filter((c) => c.treatment !== 'fossil');
  const loose = fresh.filter((c) => !run.rooted?.includes(c.id));
  const alike = (c: CardSpec) => fresh.filter((x) => x.rank === c.rank).length;
  switch (threat) {
    // The Treant wants the card hardest to be rid of.
    case 'root': return byRank(loose).reverse();
    // The Bear breaks up the largest set, and the Seraph can't abide a changed card.
    case 'maul': return [...fresh].sort((a, b) => alike(b) - alike(a) || b.rank - a.rank);
    case 'purify': return byRank(run.hand.filter((c) => c.treatment));
    // The Titan wants the best card, as anyone does who only means to take it.
    default: {
      const best = byRank(loose.length ? loose : fresh);
      return best.length ? best : run.hand.filter((c) => !c.rubble);
    }
  }
}
/** What it has its eye on. In act III a boss wants two cards. */
const eyesOn = (run: RunState, threat: ThreatId): Pick<RunState, 'marked' | 'markedToo'> => {
  const [first, second] = wants(run, threat);
  return { marked: first?.id, markedToo: enemyOf(run).act >= GRIT_ACT ? second?.id : undefined };
};

/**
 * The opponent makes up its mind and says so. Nothing follows a last play, so it says nothing before one.
 * A boss whose move was put off means to do the same again, if there is still something to do it to.
 * From act II a boss turns over in a fury instead: its own move comes next, and no broken phase will put that off.
 */
function announce(run: RunState, fallback: () => number, putOff = false, broke = false): RunState {
  const enemy = enemyOf(run);
  const quiet: RunState = { ...run, threat: null, marked: undefined, markedToo: undefined, overdue: undefined, sight: undefined, called: undefined, accused: undefined, wanted: undefined, fed: undefined, doused: undefined, boarding: undefined };
  const trick = trickOf(run);
  // How it falls is settled by the last hand of all, so the Knight is never quiet about it.
  if (trick?.id === 'rise') return run.risen ? quiet : { ...quiet, threat: 'rise' };
  if (run.turnsLeft < 2) return quiet;
  if (trick) {
    // Once it has its Curio it is done, and one that wants a Curio nobody has does nothing.
    if (trick.onCurios && (run.hooked?.left === 0 || !(trick.id === 'hook' ? scoringCurios(run) : trick.id === 'snuff' ? (run.hushed ? [run.hushed] : scoringCurios(run)) : trick.id === 'lock' ? run.locked ?? [] : trick.id === 'lend' ? [run.loan].filter(Boolean) : run.relics).length)) return quiet;
    if (trick.id === 'call') {
      // Never what she has just heard, so one hand can't answer her all night.
      const calls = CALLS.filter((kind) => kind !== run.called && kind !== run.lastFightHand);
      return { ...quiet, threat: 'call', called: oneOf(calls, sideRandom(run, 'CALL', fallback)) };
    }
    if (trick.id === 'blades' && !run.blades?.length) return quiet;
    if (trick.id === 'offer') {
      // Only what the hand can give, and something new each time if it can.
      const seen = [...new Set(run.hand.filter(hasElement).map((c) => c.element))];
      const fresh = seen.filter((el) => el !== run.wanted);
      const open = petrifiable(run);
      if (!seen.length || !open.length) return quiet;
      const pick = sideRandom(run, 'OFFER', fallback);
      return { ...quiet, threat: 'offer', wanted: oneOf(fresh.length ? fresh : seen, pick), marked: oneOf(open, pick).id };
    }
    if (trick.id === 'ferry') {
      if (run.aboard) return { ...quiet, threat: 'moor' };
      const open = shuffle(run.hand, sideRandom(run, 'FERRY', fallback)).slice(0, Math.max(0, Math.min(ABOARD, run.hand.length - CAGE_LEAVES))).map((c) => c.id);
      return open.length ? { ...quiet, threat: 'ferry', boarding: open } : quiet;
    }
    // Something still in its silk has to hatch, even if there is nothing else to wrap.
    if (trick.id === 'cocoon') {
      const [best] = byRank(run.hand.filter((c) => c.treatment !== 'fossil' && !ailingIds(run, 'cocooned').includes(c.id)));
      return best || ailingIds(run, 'cocooned').length ? { ...quiet, threat: 'cocoon', marked: best?.id } : quiet;
    }
    if (trick.id === 'accuse') {
      // Ice doesn't burn, and Frost is what puts the fires out.
      const burning = ailingIds(run, 'burning');
      const seen = [...new Set(run.hand.filter((c) => hasElement(c) && c.element !== 'frost' && !burning.includes(c.id)).map((c) => c.element))];
      return seen.length || burning.length ? { ...quiet, threat: 'accuse', accused: seen.length ? oneOf(seen, sideRandom(run, 'ACCUSE', fallback)) : undefined } : quiet;
    }
    if (trick.id === 'aim') {
      // The biggest set is worth the most to it, and of those the highest.
      const alike = (c: ArcanaCard) => run.hand.filter((x) => x.treatment !== 'fossil' && x.rank === c.rank).length;
      const target = run.hand.filter((c) => c.treatment !== 'fossil').sort((a, b) => alike(b) - alike(a) || b.rank - a.rank)[0];
      return target ? { ...quiet, threat: 'aim', sight: target.rank } : quiet;
    }
    const aim: Partial<Record<ThreatId, () => ArcanaCard[]>> = { cage: () => cageable(run), brand: () => brandable(run), duel: () => byRank(run.hand), spear: () => byRank(run.hand), bite: () => byRank(run.hand), hunt: () => byRank(run.hand), saw: () => sawable(run), sting: () => stingable(run),
      gnaw: () => byRank(run.hand.filter(hasElement)) };
    if (trick.id === 'regrow' && run.alight) return { ...quiet, threat: 'smolder' };
    // With a full belly it only waits, and Frost still empties it.
    if (trick.id === 'gulp') return { ...quiet, threat: 'gulp', marked: (run.swallowed?.length ?? 0) < BELLY ? prized(run) : undefined };
    const marked = aim[trick.id]?.()[0]?.id;
    return aim[trick.id] && !marked ? quiet : { ...quiet, threat: trick.id, marked };
  }
  // Without an ability yet, an act's first enemy does something only from act III, and only once.
  if (!enemy.isBoss && !enemy.second && (enemy.act < 2 || run.lastFightHand)) return quiet;
  const fresh = run.hand.filter((c) => c.treatment !== 'fossil');
  const loose = fresh.filter((c) => !run.rooted?.includes(c.id));
  // Only a Curio that can go off is worth heating.
  const live = run.relics.filter((r) => r.id !== run.hushed && (r.evaluate || r.retrigger));
  // What each boss's own move could be done to. With nothing there, it does something else.
  const prey: Partial<Record<ThreatId, unknown[]>> = {
    petrify: fresh, root: loose, heat: live, maul: fresh,
    thirst: run.hand.filter(isFaceCard), purify: run.hand.filter((c) => c.treatment),
  };
  const can = (id: ThreatId) => prey[id]?.length !== 0 && !(putOff && THREATS[id].answers) &&
    (id !== 'steal' || run.gold > 0) && (id !== 'sap' || run.discardsLeft > 0) && (id !== 'hush' || (run.relics.length > 1 && !run.hushed));
  const fury = broke && enemy.isBoss && enemy.act >= FURY_ACT
    ? THREAT_LIST.find((t) => t.by === enemy.id && !t.ability && prey[t.id]?.length !== 0) : undefined;
  // A move the hand itself sets off lands whatever breaks, and says so in its rule.
  if (fury ? !fury.answers : putOff) quiet.overdue = true;
  const again = !fury && putOff && run.threat && can(run.threat) ? run.threat : fury && fury.id === run.threat ? fury.id : null;
  // It keeps its eye on the same thing while that is still there.
  const keepPool = again === 'heat' ? live : again === 'purify' ? run.hand.filter((c) => c.treatment) : again === 'root' ? loose : fresh;
  if (again && run.marked && keepPool.some((x) => x.id === run.marked)) {
    const markedToo = run.markedToo && keepPool.some((x) => x.id === run.markedToo) ? run.markedToo
      : enemy.act >= GRIT_ACT && MARKS.includes(again) ? wants(run, again).find((x) => x.id !== run.marked)?.id : undefined;
    return { ...quiet, threat: again, marked: run.marked, markedToo };
  }
  // A ravenous one never does anything else.
  const own = THREAT_LIST.find((t) => t.by === enemy.id && (t.id !== run.threat || hasTrait(enemy, 'ravenous')) && can(t.id));
  const able = own ? [own] : THREAT_LIST.filter((t) => !t.by && (!t.boss || enemy.isBoss) && t.id !== run.threat && can(t.id));
  // Against a player with nothing else to take, it can only do the same again.
  const last = run.threat && can(run.threat) ? run.threat : null;
  const threat = fury?.id ?? again ?? (able.length ? oneOf(able, sideRandom(run, 'THREAT', fallback)).id : last);
  if (!threat) return quiet;
  if (threat === 'heat') return { ...quiet, threat, marked: oneOf(live, sideRandom(run, 'HEAT', fallback)).id };
  if (!MARKS.includes(threat)) return { ...quiet, threat };
  // With nothing in hand there is no card to mark.
  const eyes = eyesOn(run, threat);
  return eyes.marked ? { ...quiet, threat, ...eyes } : quiet;
}

type Landed = { heated: boolean; broke: boolean; played: ArcanaCard[]; kept: ArcanaCard[] } & Aftermath;
/** Does what it said it would, once the hand has been drawn back up. The run comes back as it was if there was nothing to do it to. */
function carryOut(run: RunState, random: () => number, landed: Landed): RunState {
  const first = strike(run, random, landed);
  if (!run.markedToo) return first;
  const aim = { ...first, marked: run.markedToo };
  const both = strike(aim, random, landed);
  return both === aim ? first : both;
}
function strike(run: RunState, random: () => number, { heated, broke, played, ...hand }: Landed): RunState {
  const { kept } = hand;
  switch (run.threat) {
    case 'steal': return run.gold > 0 ? { ...run, gold: Math.max(0, run.gold - STEAL_GOLD) } : run;
    case 'sap': return run.discardsLeft > 0 ? { ...run, discardsLeft: run.discardsLeft - 1 } : run;
    case 'hush': return run.relics[0] ? { ...run, hushed: run.relics[0].id } : run;
    case 'snatch': {
      const taken = run.hand.find((c) => c.id === run.marked);
      return taken ? toss(run, [taken.id]) : run;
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
      // A fresh phase has nothing to heal, and one that held has had its due, so there it takes the cards.
      if (broke) {
        const drunk = kept.filter(isFaceCard).map((c) => c.id);
        return drunk.length ? toss(run, drunk) : run;
      }
      const enemy = enemyOf(run);
      const enemyHp = Math.min(stageTop(enemy, run.enemyHp), run.enemyHp + Math.round(enemy.maxHp * THIRST_SHARE) * kept.filter(isFaceCard).length);
      return enemyHp > run.enemyHp ? { ...run, enemyHp } : run;
    }
    case 'freeze': {
      const element = sharedElement(played);
      if (!element) return run;
      const taken = kept.filter((c) => c.treatment === 'chimera' || (hasElement(c) && c.element === element)).map((c) => c.id);
      return taken.length ? toss(run, taken) : run;
    }
    case 'maul': {
      const held = run.hand.find((c) => c.id === run.marked);
      if (!held || run.deckSize <= 1) return run;
      const torn = reviseCards(run, bury(run, run.template.filter((c) => c.uid !== held.uid)), [{ kind: 'remove', uid: held.uid }], random);
      return { ...torn, runStats: { ...torn.runStats, cardsLost: (torn.runStats.cardsLost ?? 0) + 1 } };
    }
    case 'purify': {
      const held = run.hand.find((c) => c.id === run.marked);
      const card = held && run.template.find((c) => c.uid === held.uid);
      if (!card?.treatment) return run;
      const clean: CardSpec = { ...card, treatment: undefined, cracked: undefined };
      return reviseCards(run, run.template.map((c) => (c === card ? clean : c)), [{ kind: 'revise', uid: card.uid, card: clean }], random);
    }
    case 'hook': case 'smother': case 'ignite': case 'cage': case 'web': case 'brand':
    case 'ice': case 'camouflage': case 'duel': case 'tangle': case 'cocoon': case 'gale':
    case 'spores': case 'regrow': case 'smolder': case 'gulp': case 'gnaw': case 'ferry': case 'stoke':
    case 'bite': case 'wed': case 'snuff': case 'hunt':
    case 'saw': case 'aim': case 'net':
    case 'tithe': case 'accuse': case 'stain': case 'crumble':
    case 'burrow': case 'offer': case 'sting': case 'blades': case 'gaze': case 'bloom':
      return useTrick(run, run.threat, random, hand);
    case 'call':
      return heedsCall(run, run.lastFightHand) ? { ...run, discardsLeft: run.discardsLeft + 1 }
        : run.discardsLeft > 0 ? { ...run, discardsLeft: run.discardsLeft - 1 } : run;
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

/** How many cards the hand is drawn up to. The Ferryman's passengers keep their places. */
const seats = (run: RunState) => Math.max(1, fightRulesOf(run).handSize - (run.aboard?.length ?? 0));

/** Fills the hand, reshuffling played/discarded cards from this fight under the pile if it runs short. */
function refill(run: RunState, random: () => number, target = seats(run)): RunState {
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
      const extra = buildFightDeck(missing, run.deck, random);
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
  const delta = run.discardPile !== undefined
    ? (hand.length + deck.length + discard.length) - (run.hand.length + run.drawPile.length + run.discardPile.length)
    : sizeChange(changes);
  return {
    ...run,
    template,
    hand,
    drawPile: deck,
    ...(run.discardPile !== undefined ? { discardPile: discard } : {}),
    deckSize: Math.max(0, run.deckSize + delta),
  };
}

/** Whether this hand scores a higher card than the one the Duelist laid down. A card up the sleeve counts as the Ace it scores as. */
export function beatsDuel(run: RunState, cards: ArcanaCard[], score: Pick<ScoreBreakdown, 'scoringIds' | 'scoringCurios'>): boolean {
  if (run.threat !== 'duel') return false;
  const sleeve = score.scoringCurios.includes('gamblers-sleeve');
  return asPlayed(cards, run.relics, silenced(run)).some((c) => score.scoringIds.includes(c.id) && c.treatment !== 'fossil' && (sleeve ? 14 : c.rank) > (run.duel ?? 0));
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

/** Curios whose worth grows with the run or the fight, and not with the cards played. */
const FIGHT_COUNTERS = ['mourning-locket', 'bloodstone-ring', 'tally-stick'];

/**
 * Where a Curio that keeps count stands now, in plain words, so nobody has to keep the count for it.
 * Nothing for a Curio that depends only on the cards played.
 */
export function curioStanding(run: RunState, relic: Relic): string | null {
  const fighting = run.phase === 'playing';
  if (relic.id === 'gilded-coinpurse') {
    const buying = !run.relics.some((r) => r.id === relic.id) && !run.crate?.items;
    const gold = Math.max(0, run.gold - (buying ? relic.cost : 0));
    return `Extra interest: {g:$${Math.floor(gold / 5)}}`;
  }
  if (relic.id === 'gilded-egg') {
    return `Now sells for $${sellValue(relic, run)}`;
  }
  if (relic.id === 'thornwood-idol' && run.deck !== 'nacre' && run.relics.some((r) => r.id === relic.id)) {
    return `In your deck: ${run.template.filter((c) => hasElement(c) && c.element === 'nature').length} {e:nature}`;
  }
  if (relic.id === 'mirror-frame') {
    const idx = run.relics.findIndex((r) => r.id === 'mirror-frame');
    if (idx < 0) return null;
    const right = scoringTarget(run.relics, idx, silenced(run));
    return right ? `Copying ${right.name}` : 'Place to the left of a scoring Curio';
  }
  if (relic.evaluate && (RUN_COUNTERS.includes(relic.id) || (fighting && FIGHT_COUNTERS.includes(relic.id)))) {
    const patternKey = relic.id === 'tally-stick' ? run.lastFightHand
      : relic.id === 'elemental-chalice' ? 'flush' : 'straight';
    const on = relic.id === 'tally-stick' && patternKey ? ` on ${POKER_HAND_DEFS[patternKey].name}` : '';
    const result = relic.evaluate({
      patternKey,
      lastHand: run.lastFightHand,
      handStreak: run.fightStreak,
      runHands: run.runStats.hands,
      resistedScored: run.runStats.resistedScored ?? 0,
      shatters: run.runStats.shatters ?? 0,
      discardedFaces: run.discardedFaces ?? 0,
      weakHits: run.weakHits ?? 0,
      reagentsUsed: run.runStats.reagentsUsed ?? 0,
      finalPlayWins: run.runStats.finalPlayWins ?? 0,
      treatmentsAbsorbed: run.runStats.treatmentsAbsorbed ?? 0,
    } as ScoringContext);
    if (!result.triggered) return 'Adds nothing now';
    if (result.xMult) return `Now {r:×${result.xMult} Mult}${on}`;
    return result.addPower ? `Now {b:+${result.addPower} Power}` : `Now {r:+${result.addMult} Mult}${on}`;
  }
  if (relic.id === 'bone-garden' && run.relics.some((r) => r.id === relic.id)) {
    return `Fossils in your deck: ${run.template.filter((c) => c.treatment === 'fossil').length}`;
  }
  if (!fighting) return null;
  if (relic.id === 'alchemist-flask') return `Hand size: ${fightRulesOf(run).handSize}`;
  if (relic.id === 'sundial' && run.fightDiscards) return 'Off until next fight';
  if (relic.id === 'herbarium' && run.pressed) return 'Used this fight';
  if (relic.id === 'glaziers-kiln' && run.fightDiscards) return 'Used this fight';
  if (relic.id === 'lingering-censer' && run.lingering) return `Holding ${ELEMENTS[run.lingering].name}`;
  return null;
}

/** What playing these cards now would score. */
export function scoreCards(run: RunState, cards: ArcanaCard[]): ScoreBreakdown | null {
  if (cards.some((c) => c.rubble)) return null;
  const fight = fightRulesOf(run);
  const playedIds = new Set(cards.map((c) => c.id));
  return evaluatePokerScore({
    selectedCards: cards,
    heldCards: run.hand.filter((c) => !playedIds.has(c.id)),
    relics: run.relics,
    patternLevels: run.pokerLevels,
    enemy: enemyOf(run),
    discardsLeft: run.discardsLeft,
    turnsLeft: run.turnsLeft,
    gold: run.gold,
    multScale: rulesOf(run).multScale,
    bitterResistance: fight.bitterResistance,
    deckSize: Math.min(run.deckSize, run.template.length),
    lastHand: run.lastFightHand,
    handStreak: run.fightStreak,
    fightHands: handsPlayed(run),
    fightDiscards: run.fightDiscards,
    resistedScored: run.runStats.resistedScored,
    shatters: run.runStats.shatters,
    weakHits: run.weakHits,
    discardedFaces: run.discardedFaces,
    lingering: run.lingering,
    reagentsUsed: run.runStats.reagentsUsed ?? 0,
    finalPlayWins: run.runStats.finalPlayWins ?? 0,
    treatmentsAbsorbed: run.runStats.treatmentsAbsorbed ?? 0,
    runHands: run.runStats.hands,
    hushed: silenced(run),
    heated: run.threat === 'heat' ? run.marked : undefined,
  });
}

/** Changes a fight never takes back, whatever is done to the enemy. */
const LASTING: readonly Ailment[] = ['branded', 'snowed', 'embraced', 'gnawed', 'stained'];

/** The cards that score, as the opponent meets them: what a Curio makes of them counts against its tricks too. */
export const scoringOf = (run: RunState, cards: ArcanaCard[], score: ScoreBreakdown | null) =>
  asPlayed(cards, run.relics, silenced(run)).filter((c) => score?.scoringIds.includes(c.id));

export interface Play extends Move {
  cards: ArcanaCard[];
  score: ScoreBreakdown;
  /** What the hand hit for. A stage can end before all of it lands. */
  dealt: number;
  /** Health it left. */
  hpAfter: number;
  healed: number;
  /** It ended a stage, which stops what a normal enemy was about to do and puts most of a boss's moves off once. */
  broke: boolean;
  /** It stood its ground, and the last of this stage is left. */
  held: boolean;
  /** What the opponent did once the hand had landed. */
  acted: ThreatId | null;
  /** Cards its trait changed or dropped into the hand as well. */
  bore: boolean;
  /** The enemy's own trick, undone by the element that foils it. */
  foiled: ThreatId | null;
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
    cards.length <= 5 && run.phase === 'playing' && run.enemyHp > 0 && run.turnsLeft > 0 && !isUnder(run) && canPlay(run, ids)
      ? scoreCards(run, cards)
      : null;
  if (!score) return null;
  const enemy = enemyOf(run);
  const scoring = scoringOf(run, cards, score);
  const { elements, chimeras } = elementsOf(scoring);

  const dealt = damageDealt(enemy, score.finalDamage, score.heated);
  const floor = stageFloor(enemy, run.enemyHp);
  const grit = standsGround(run, cards, score);
  const hpAfter = healthAfter(enemy, run.enemyHp, dealt, grit);
  const trick = trickOf(run);
  // The Knight falls and stands again, unless Arcane lays him to rest.
  const rose = hpAfter === 0 && trick?.id === 'rise' && !run.risen && !chimeras && !elements.includes('arcane');
  const held = grit && hpAfter === gritMark(enemy, run.enemyHp);
  const isLethal = hpAfter === 0 && !rose;
  const broke = !isLethal && !rose && hpAfter <= floor;
  const healed = rose ? Math.round(enemy.maxHp * RISE_SHARE) : isLethal || broke || held ? 0 : Math.min(stageTop(enemy, hpAfter) - hpAfter, mendingHeal(enemy, elements));
  const isFinal = !run.endless && run.encounterIndex >= run.encounters.length - 1;
  const turnsLeft = run.turnsLeft - 1;
  const isStraight = score.patternKey === 'straight' || score.patternKey === 'straight_flush';
  const isFlush = isFlushHand(score.patternKey);
  const bestDamage = Math.max(run.runStats.bestDamage ?? 0, dealt);
  const shatteredCount = score.cardSteps.filter((s) => s.crystal === 'shatter').length;
  const crystalHits = score.cardSteps.filter((s) => s.crystal).length;
  const nextFlushes = (run.flushesThisFight ?? 0) + (isFlush ? 1 : 0);
  const nextHands = { ...run.runStats.hands, [score.patternKey]: (run.runStats.hands?.[score.patternKey] ?? 0) + 1 };
  const playedFlush = flushCount(nextHands) > 0;
  const playedStraight = Boolean((nextHands.straight ?? 0) + (nextHands.straight_flush ?? 0) > 0);
  const isFirstPlay = !handsPlayed(run).length;
  const owns = (id: string) => !names(silenced(run), id) && run.relics.some((r) => r.id === id);

  const crystalResult = crystalChanges(
    run.template,
    score.cardSteps.flatMap((s) =>
      s.crystal ? [{ uid: cards.find((c) => c.id === s.id)!.uid, crystal: s.crystal }] : []
    )
  );
  let template = bury(run, crystalResult.template);
  const changes: DeckChange[] = [...crystalResult.changes];

  // Essence Extractor consumes the treatment that scored, before new ones are applied.
  const absorbedNow = score.absorbedUids?.length ?? 0;
  if (absorbedNow) {
    template = template.map((card) => {
      if (!score.absorbedUids?.includes(card.uid)) return card;
      const stripped = { ...card, treatment: undefined, cracked: undefined };
      changes.push({ kind: 'revise', uid: card.uid, card: stripped });
      return stripped;
    });
  }
  // Overgrowth Idol's Nature takes hold for good.
  const overgrown = run.hand.find((c) => c.id === score.overgrown);
  const wild = overgrown && template.find((c) => c.uid === overgrown.uid);
  if (wild) {
    const grown: CardSpec = { ...wild, element: 'nature', infused: true };
    template = template.map((c) => (c === wild ? grown : c));
    changes.push({ kind: 'revise', uid: wild.uid, card: grown, dyed: true });
  }
  // A rooted card that didn't score is pulled back, unless this hand tore the roots out.
  const stuck = broke || isLethal ? [] : cards.filter((c) => run.rooted?.includes(c.id) && !score.scoringIds.includes(c.id));
  const spent = cards.filter((c) => !stuck.includes(c));
  const remainingHand = run.hand.filter((c) => !spent.includes(c));

  if (isLethal) {
    // Wax Seal: winning with a Solo Play adds a copy to the deck.
    if (cards.length === 1 && owns('wax-seal')) {
      const original = template.find((c) => c.uid === cards[0]?.uid);
      if (original) {
        const copy = { ...original, uid: nextUid(template) };
        template = [...template, copy];
        changes.push({ kind: 'add', card: copy, from: original.uid });
      }
    }
    // Silver Thimble: winning a fight turns your highest held untreated card into a Talisman, so nothing is lost.
    if (owns('silver-thimble')) {
      const candidate = [...remainingHand]
        .filter((c) => !c.treatment)
        .sort((a, b) => b.rank - a.rank)[0];
      const original = candidate && template.find((c) => c.uid === candidate.uid);
      if (original) {
        const threaded: CardSpec = { ...original, treatment: 'talisman', cracked: undefined };
        template = template.map((c) => (c === original ? threaded : c));
        changes.push({ kind: 'revise', uid: original.uid, card: threaded });
      }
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
    // Turned Coin (the third Omen): a boss hardens to the element that broke it, even one it was weak to.
    const turned = hardened(now, turnsTo(run, scoring));
    encounters = encounters.map((e, i) => (i === run.encounterIndex ? { ...e, ...turned } : e));
  }

  // Scribe's Pins level the winning hand once per held pin.
  const scribePins = isLethal ? remainingHand.filter((c) => c.pin === 'silver').length : 0;
  const studied = isLethal && owns('scholars-quill');
  const levels = scribePins + Number(studied);
  const pokerLevels = levels ? raiseHand(run, score.patternKey, levels) : run.pokerLevels;

  const nextAbsorbed = (run.runStats.treatmentsAbsorbed ?? 0) + absorbedNow;

  let next = reviseCards(
    {
      ...run,
      encounters,
      pokerLevels,
      hand: remainingHand,
      ...(run.discardPile !== undefined ? { discardPile: [...run.discardPile, ...spent] } : {}),
    },
    template,
    changes,
    random
  );
  // Kept cards after play-time revisions (e.g. Overgrowth Idol dyeing a held card Nature).
  const keptAfter = next.hand;
  next = {
    ...next,
    enemyHp: hpAfter + healed,
    turnsLeft,
    discardsLeft: next.discardsLeft + Number(broke && !bloodMoon(enemy, run.omen)),
    weakHits: (run.weakHits ?? 0) + score.weakHits,
    gold: run.gold + score.goldEarned,
    runStats: {
      ...run.runStats,
      straights: run.runStats.straights + (isStraight ? 1 : 0),
      lastHand: score.patternKey,
      streak: run.runStats.lastHand === score.patternKey ? (run.runStats.streak ?? 0) + 1 : 1,
      bestDamage,
      hands: nextHands,
      cardsLost: (run.runStats.cardsLost ?? 0) + shatteredCount,
      resistedScored: (run.runStats.resistedScored ?? 0) + score.resistHits,
      shatters: (run.runStats.shatters ?? 0) + shatteredCount,
      crystalsTriggered: (run.runStats.crystalsTriggered ?? 0) + crystalHits,
      finalPlayWins: (run.runStats.finalPlayWins ?? 0) + (isLethal && turnsLeft === 0 && enemy.isBoss ? 1 : 0),
      treatmentsAbsorbed: nextAbsorbed,
    },
    lastFightHand: score.patternKey,
    fightStreak: run.lastFightHand === score.patternKey ? (run.fightStreak ?? 0) + 1 : 1,
    fightHands: [...new Set([...handsPlayed(run), score.patternKey])],
    flushesThisFight: nextFlushes,
    lingering: undefined,
    phase: isLethal ? (isFinal ? 'victory' : 'playing') : turnsLeft <= 0 ? 'defeat' : 'playing',
  };
  if (next.phase === 'victory' || next.phase === 'defeat') {
    next[next.phase === 'victory' ? 'winningHand' : 'losingHand'] = {
      kind: score.patternKey,
      damage: dealt,
      cards: cards.map(({ id: _id, ...card }) => card),
    };
  }
  let acted: ThreatId | null = rose ? 'rise' : null;
  const answered = Boolean(trick?.foil && !run.alight && (chimeras > 0 || elements.includes(trick.foil)));
  // A Curio already carried off stays gone.
  const gone = run.hooked?.left === 0;
  const undoable = Boolean(trick?.id === 'regrow' || run.swallowed?.length || run.ailing?.ids.some((id) => next.hand.some((c) => c.id === id)) || (run.hooked && !gone));
  const heeded = heedsCall(run, score.patternKey);
  const repelled = run.threat === 'bite' && (chimeras > 0 || elements.includes(enemy.weakness));
  const parried = beatsDuel(run, cards, score) || heeded || repelled || pleases(run, scoring);
  const accused = trick?.id === 'accuse' && accusedOf(run, next.hand).length > 0;
  const disarmed = Boolean(run.blades?.length) && !bladesAfter(run, scoring).length;
  const foiled = !isLethal && !broke && (disarmed || (answered && (undoable || accused)) || (parried && (!repelled || next.hand.some((c) => c.id === run.marked)))) ? trick!.id : null;
  let mended = 0;
  let bore = false;
  if (!isLethal) {
    const rooted = broke ? [] : (run.rooted ?? []).filter((id) => next.hand.some((c) => c.id === id));
    next = { ...next, hushed: gone ? run.hushed : undefined, rooted: rooted.length ? rooted : undefined };
    if (run.ailing) {
      const freed = (broke || answered) && !LASTING.includes(run.ailing.kind);
      next = ail(next, run.ailing.kind, freed ? [] : ailingIds(next, run.ailing.kind));
    }
    if (run.hooked && !gone && (broke || answered)) next = { ...next, hooked: undefined };
    if (trick?.id === 'regrow' && answered) next = { ...next, alight: true };
    // A broken stage sends the Angel back to where it stood.
    if (broke && run.steps) next = { ...next, steps: undefined };
    if (broke && run.locked) next = { ...next, locked: [] };
    // Before the hand is drawn up, so cards come in where the stones were.
    if (broke) next = { ...returnLoan(next), hand: next.hand.filter((c) => !c.rubble) };
    if (rose) next = { ...next, risen: true };
    if (run.blades) next = { ...next, blades: bladesAfter(run, scoring) };
  }
  if (!isLethal && turnsLeft > 0) {
    // The boat is in, so its cards come back on top of a full hand.
    const landed = run.aboard && (broke || run.threat === 'moor') ? run.aboard : undefined;
    if (landed) {
      next = { ...next, aboard: undefined };
      if (!broke) acted = 'moor';
    }
    next = refill(next, random);
    if (landed) next = { ...next, hand: [...next.hand, ...landed] };
    // What the toad held comes back on top of a full hand.
    if (run.swallowed && (broke || answered)) next = { ...next, hand: [...next.hand, ...run.swallowed], swallowed: undefined };
    const fed = feed(next);
    const provoked = Boolean(run.threat && THREATS[run.threat].answers);
    // A hand she called for has been sung, whatever else it did.
    const stopped = (broke && !run.overdue && !bloodMoon(enemy, run.omen) && !(enemy.isBoss && enemy.act >= GRIT_ACT) && !provoked && !heeded) || answered;
    const after = stopped ? fed : carryOut(fed, random, { heated: score.heated, played: cards, scored: scoring, kept: keptAfter, pulled: draggedBy(run, cards.map((c) => c.id)), parried, broke: broke || held, was: run.hushed });
    // The duel, the Serpent, the net and the weddings go on whether or not a card was lost, and only a loss is worth saying. Nor is a moth that stays put.
    const spared = run.threat === 'snuff' ? !run.hushed || after.hushed === run.hushed
      : (run.threat === 'duel' || run.threat === 'bite' || run.threat === 'wed' || run.threat === 'net' || run.threat === 'tithe' || (run.threat === 'bloom' && !ailingIds(fed, 'blooming').length)) && fed.hand.every((c) => after.hand.some((x) => x.id === c.id));
    if (after !== fed && !parried && !spared) acted = run.threat ?? null;
    mended = after.enemyHp - next.enemyHp;
    // A shatter can leave only the cards the threat just discarded.
    const borne = bearDown(after, keptAfter, broke, random);
    bore = borne !== after;
    const playable = borne.hand.length ? borne : refill(borne, random, 1);
    next = announce(playable, random, stopped && Boolean(enemy.isBoss && run.threat), broke);
  } else {
    next = { ...next, threat: null, marked: undefined, markedToo: undefined, overdue: undefined };
    if (next.phase === 'defeat') next = returnLoan(next);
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
    chimeras: scoring.filter((c) => c.treatment === 'chimera').length,
    heldTalismans: new Set(score.heldSteps.map((s) => s.id)).size,
    damage: dealt,
    deck: run.deck,
    flushAndStraight: playedFlush && playedStraight,
    flushesThisFight: nextFlushes,
    echoScored: scoring.filter((c) => c.pin === 'brass').length,
    scoringFaces: scoring.filter(isFaceCard).length,
    weakHits: score.weakHits,
    treatedScored: scoring.filter((c) => Boolean(c.treatment)).length,
    heldFaces: remainingHand.filter(isFaceCard).length,
    neighbors: score.patternKey === 'two_pair' && areNeighbors(scoring),
    humble: isHumble(cards),
  }];
  if (score.goldEarned || changes.length || levels > 0) {
    // The cards pay before the enemy can steal. Record what the player held then.
    events.push(holdings({ ...next, gold: run.gold + score.goldEarned }));
  }
  /** What the ledger keeps of a run that this hand ended. */
  const ending = {
    finalHand: score.patternKey,
    deck: run.deck,
    omen: run.omen,
    act: enemy.act + 1,
    bestDamage,
    seed: run.seed,
    ...(run.challenge ? { challenge: run.challenge } : {}),
  };
  if (isLethal) {
    events.push({
      type: 'fight-won',
      tier: enemy.tier,
      second: Boolean(enemy.second),
      enemyId: enemy.id,
      goldOnWin: next.gold,
      act: enemy.act + 1,
      lethalCards: cards.length,
      firstPlay: isFirstPlay,
      playsLeft: turnsLeft,
      discardsLeft: run.discardsLeft,
      lethalKind: score.patternKey,
      lethalElements: distinctElements(elements, chimeras),
      lethalScored: scoring.length,
      lethalTwos: scoring.filter((c) => c.rank === 2 && c.treatment !== 'fossil').length,
      lethalAces: scoring.filter((c) => c.rank === 14 && c.treatment !== 'fossil').length,
      discarded: run.discarded,
      heldFaces: next.hand.filter(isFaceCard).length,
      heldAces: next.hand.filter((c) => c.rank === 14 && c.treatment !== 'fossil').length,
    });
    if (isFinal) events.push({ type: 'run-won', ...ending, curios: run.relics.map((r) => r.id) });
  } else if (turnsLeft <= 0) {
    events.push({ type: 'run-lost', ...ending, endless: run.endless });
  }
  return { run: next, events, cards, score, dealt, hpAfter, healed: healed + mended, broke, held, acted, bore, foiled, isLethal };
}

/** A hand is never left empty. */
const fedOr = (run: RunState, random: () => number) => (run.hand.length ? run : refill(run, random, 1));

/** What a normal enemy does about a discard, once the hand is full again: the heron strikes, and the statue steps closer. */
function startle(run: RunState, random: () => number): RunState {
  const fed = (left: RunState) => fedOr(left, random);
  // The owl's eyes move to the next best card, and the saw with them.
  if (run.threat === 'offer') {
    const open = petrifiable(run);
    return { ...run, marked: run.fed || !open.length ? undefined : open.some((c) => c.id === run.marked) ? run.marked : oneOf(open, random).id };
  }
  if (run.threat === 'sting') {
    const marked = stingable(run)[0]?.id;
    return marked ? { ...run, marked } : { ...run, threat: null, marked: undefined };
  }
  if (run.threat === 'hunt') return { ...run, marked: prized(run) };
  // In Act III a boss that loses sight of its card looks for the next.
  const boss = enemyOf(run);
  if (boss.isBoss && boss.act >= GRIT_ACT && run.threat && MARKS.includes(run.threat) && aimedAt(run).some((id) => !run.hand.some((c) => c.id === id))) return { ...run, ...eyesOn(run, run.threat) };
  if (run.threat === 'saw') {
    const marked = sawable(run)[0]?.id;
    return marked ? { ...run, marked } : { ...run, threat: null, marked: undefined };
  }
  if (run.threat === 'creep') {
    const steps = (run.steps ?? 0) + 1;
    return steps < ANGEL_STEPS ? { ...run, steps } : fed(toss({ ...run, steps: undefined }, run.hand.filter(isFaceCard).map((c) => c.id)));
  }
  if (run.threat !== 'spear') return run;
  const struck = run.hand.some((c) => c.id === run.marked) ? toss(run, [run.marked!]) : run;
  const left = fed(struck);
  return { ...left, marked: prized(left) };
}

/** Each Discard blows on the furnace, and a spark lands on a card that was Held. Frost thrown in puts every fire out until the next play. */
function stoke(run: RunState, cards: ArcanaCard[], held: ArcanaCard[], random: () => number): RunState {
  if (run.threat !== 'stoke') return run;
  const { elements, chimeras } = elementsOf(cards);
  if (chimeras || elements.includes('frost')) return ail({ ...run, threat: null, doused: true }, 'burning', []);
  const lit = ailingIds(run, 'burning');
  const dry = flammable(held.filter((c) => !lit.includes(c.id) && run.hand.some((h) => h.id === c.id)));
  return dry.length ? ail(run, 'burning', [...lit, oneOf(dry, random).id]) : run;
}

/** Pays the Toll-Keeper for one of his locks. */
export function openLock(run: RunState, curio: string): Move {
  if (!run.locked?.includes(curio) || run.gold < TOLL || run.phase !== 'playing' || run.enemyHp <= 0) return refused(run);
  const locked = run.locked.filter((id) => id !== curio);
  const next: RunState = { ...run, gold: run.gold - TOLL, locked, threat: locked.length ? run.threat : null };
  return { run: next, events: [holdings(next)] };
}

/** What Coin Carp pays for a Pair, a coin for each card. */
export const CARP_GOLD = 2;

export function discardCards(run: RunState, ids: string[], explicitRandom?: () => number): Move {
  const { random, save } = resolveRng(run, explicitRandom);
  const stuck = boundIds(run);
  const cards = pick(run, ids).filter((c) => !run.rooted?.includes(c.id) && !stuck.includes(c.id));
  if (!cards.length || cards.length > 5 || run.discardsLeft <= 0 || run.phase !== 'playing' || run.enemyHp <= 0) {
    return refused(run);
  }
  // Stones go back on the ground. They count for nothing, and never come round again.
  const real = cards.filter((c) => !c.rubble);
  let encounters = run.encounters;
  const owns = (id: string) => run.relics.some((r) => r.id === id && !names(silenced(run), id));
  const fightDiscards = (run.fightDiscards ?? 0) + 1;
  const fan = cards.length === 5 && owns('winnowing-fan');
  // The hound has it back before anything can be done with it, and before the hand is drawn up.
  const fetched = run.threat === 'fetch' ? oneOf(cards, random) : null;
  const back = fetched && drawnCopy(fetched, random);
  const cutCard = cards.length === 1 && real.length === 1 && !fetched && owns('carving-knife') && run.deckSize > 1 ? cards[0]! : null;

  // Glazier's Kiln takes the best card thrown away. A treated card keeps what it has.
  const [fired] = fightDiscards === 1 && owns('glaziers-kiln')
    ? cards.filter((c) => !c.treatment && c !== cutCard).sort((a, b) => b.rank - a.rank) : [];
  const spec = fired && run.template.find((c) => c.uid === fired.uid);

  const discarded = sharedElement(real);
  if (discarded && owns('weathervane')) {
    const { weakness, resistance } = enemyOf(run);
    // Turned against its own resistance, it takes on the old weakness, so the two never match.
    const turned = { weakness: discarded, resistance: resistance === discarded ? weakness : resistance };
    encounters = encounters.map((e, i) => (i === run.encounterIndex ? { ...e, ...turned } : e));
  }
  // Field Press waits for room, so a full satchel doesn't waste it.
  const pressed = Boolean(discarded) && owns('herbarium') && !run.pressed && run.satchel.length < rulesOf(run).satchelSize;
  // Coin Carp takes a Pair, or anything with one in it, once a Discard.
  const masked = owns('harlequin-mask');
  const ranks = real.filter((c) => c.treatment !== 'fossil').map((c) => matchRank(c, masked));
  const carp = owns('minting-die') && new Set(ranks).size < ranks.length;
  const baseNext: RunState = {
    ...run,
    encounters,
    fightDiscards,
    discardedFaces: (run.discardedFaces ?? 0) + cards.filter(isFaceCard).length,
    turnsLeft: run.turnsLeft + Number(owns('clockwork-key') && run.discardsLeft === 1),
    hand: run.hand.flatMap((c) => (c === fetched ? [back!] : cards.includes(c) ? [] : [c])),
    ...(run.discardPile !== undefined ? { discardPile: [...run.discardPile, ...(cutCard ? [] : real.filter((c) => c !== fetched))] } : {}),
    discardsLeft: run.discardsLeft - 1,
    // It comes up to see what fell.
    under: undefined,
    ...(pleases(run, cards) ? { fed: true } : {}),
    // A royal meal keeps a ravenous one busy through the next play.
    ...(feeds(run, cards) ? { fed: true, threat: null, marked: undefined, markedToo: undefined, overdue: undefined } : {}),
    discarded: run.discarded + real.length,
    lingering: discarded,
    gold: run.gold + cards.filter((c) => c.pin === 'copper').length * COPPER_GOLD + (carp ? CARP_GOLD : 0),
    ...(pressed && discarded ? { pressed: true, satchel: [...run.satchel, SALTS_OF[discarded]] } : {}),
    ...(cutCard ? { runStats: { ...run.runStats, cardsLost: (run.runStats.cardsLost ?? 0) + 1 } } : {}),
  };
  const glazed: CardSpec | undefined = spec && { ...spec, treatment: 'crystal', cracked: undefined };
  const kept = glazed
    ? reviseCards(baseNext, run.template.map((c) => (c === spec ? glazed : c)), [{ kind: 'revise', uid: glazed.uid, card: glazed }], random)
    : baseNext;
  const trimmed = cutCard
    ? reviseCards(kept, bury(kept, kept.template.filter((c) => c.uid !== cutCard.uid)), [{ kind: 'remove', uid: cutCard.uid }], random)
    : kept;
  const drawn = refill(trimmed, random, Math.max(seats(trimmed), fan ? run.hand.length + 1 : 0));
  // Whatever was tied to a discarded card goes after it.
  const pulled = draggedBy(run, cards.map((c) => c.id));
  const loose = pulled.length && run.ailing ? fedOr(ail(toss(drawn, pulled), run.ailing.kind, []), random) : drawn;
  const stirred = stoke(startle(back ? ail(loose, 'chewed', [back.id]) : loose, random), cards, run.hand.filter((c) => !cards.includes(c)), random);
  // An opponent is quiet before a last play. A Play won back means another follows, so it makes up its mind after all.
  const next = save(run.turnsLeft < 2 && stirred.turnsLeft >= 2 ? announce(stirred, random) : stirred);
  const events: ProgressEvent[] = [{
    type: 'discard', count: real.length, discardedThisFight: next.discarded, oneElement: Boolean(next.lingering),
  }];
  if (cutCard || glazed || next.gold !== run.gold) events.push(holdings(next));
  return { run: next, events };
}

/** Uses a carried reagent on cards in hand, in the order they were chosen. Burned cards aren't replaced until the next draw. */
export function applyFromSatchel(run: RunState, slot: number, ids: string[], explicitRandom?: () => number): Move {
  const { random, save } = resolveRng(run, explicitRandom);
  const carried = run.satchel[slot];
  const reagent = carried && REAGENTS[carried];
  if (!reagent || run.phase !== 'playing' || run.enemyHp <= 0) return refused(run);
  const uniqueIds = Array.from(new Set(ids));
  const cards = uniqueIds.flatMap((id) => run.hand.filter((c) => c.id === id && !c.rubble && canApply(reagent, c, run.deck)));
  // Cards can be gone for the fight and still be in the permanent deck.
  const targets = reagent.effect.kind === 'burn' ? cards.slice(0, Math.max(0, run.deckSize - 1)) : cards;
  const { template, changes } = applyReagent(run.template, reagent, targets.map((c) => c.uid), run.deck, () => true);
  if (!changes.length) return refused(run);
  const burned = changes.filter((c) => c.kind === 'remove').length;
  const revised = easeAilment(reviseCards(run, bury(run, template), changes, random));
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

