import { at, oneOf } from './list.ts';
import { CHALLENGE_BY_ID } from './challenges.ts';
import { distinctElements, ELEMENT_LIST, ELEMENTS, isKindred, RELIC_POOL } from './data.ts';
import { buildFightDeck, createDeckTemplate, drawnCopy, nextUid, shuffle } from './decks.ts';
import { createEncounters, raiseStakes } from './enemies.ts';
import { evaluatePokerScore, isCourt, POKER_HAND_DEFS, scoringTarget } from './pokerEngine.ts';
import type { ProgressEvent } from './progress.ts';
import {
  applyReagent, canApply, crystalChanges, type DeckChange, type ReagentId, REAGENTS,
  reviseFight, STARTING_REAGENTS,
} from './reagents.ts';
import { createRng, generateSeed, normalizeSeed, seedAttunement, seedToState } from './rng.ts';
import { fightRules, runRules } from './rules.ts';
import { fitStages, MEND_SHARE, ROOT_SHARE, THIRST_SHARE, STEAL_GOLD, stageFloor, stageTop, THREAT_LIST } from './threats.ts';
import { damageDealt, hasTrait, isFaceCard, mendingHeal } from './traits.ts';
import { COPPER_GOLD, elementsOf } from './treatments.ts';
import type {
  ArcanaCard, CardSpec, ChallengeId, DeckId, ElementType, HandKind, Relic, ScoreBreakdown, ScoringContext, ThreatId,
} from './types.ts';
import {
  bossesBeaten, challengeCurios, DAILY_POOL, earnsStageDiscard, enemyOf, fightRulesOf,
  holdings, raiseHand, refused, resolveRng, rulesOf, sellValue, sideRandom, sizeChange,
  type Move, type RunState,
} from './runState.ts';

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


function announce(run: RunState, fallback: () => number, putOff = false): RunState {
  const enemy = enemyOf(run);
  const quiet: RunState = { ...run, threat: null, marked: undefined, overdue: undefined };
  // A first run meets this at its bosses. The rest join in along with traits, and an act's first enemy only from act III, and only once.
  if ((!enemy.isBoss && !run.traits) || run.turnsLeft < 2) return quiet;
  if (!enemy.isBoss && !enemy.second && (enemy.act < 2 || run.turnsLeft < fightRulesOf(run).plays)) return quiet;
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
      bossesBeaten: bossesBeaten(beaten),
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
    bossesBeaten: bossesBeaten(run),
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
  /** It ended a stage, which stops what a normal enemy was about to do and puts a boss's move off once. */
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
      second: Boolean(enemy.second),
      enemyId: enemy.id,
      enemyTraits: enemy.traits,
      wagered: Boolean(run.wageredFight),
      goldOnWin: next.gold,
      act: enemy.act + 1,
      lethalCards: cards.length,
      lethalAllResisted: elementsOf(cards).elements.filter((e) => e === enemy.resistance).length === cards.length,
      firstPlay: run.turnsLeft === fightRulesOf(run).plays,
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

