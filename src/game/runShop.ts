import { oneOf } from './list.ts';
import { CHALLENGE_BY_ID } from './challenges.ts';
import { CHARTERS, pickActCharter } from './charters.ts';
import { companions, ELEMENT_LIST, ELEMENTS, pickRandomShopRelics } from './data.ts';
import { DECK_BY_ID, nextUid, shuffle } from './decks.ts';
import { createEndlessAct, createRival, raiseStakes, RIVAL_GOLD } from './enemies.ts';
import { ALCHEMIST_GILD_COST, CINDER_GOLD, CRUCIBLE_GOLD, DUEL_HEALTH, EVENTS, favoredHand, favoredHandWith, givenCurio, LESSON_COST, NOTES_GOLD, pickEvent, POLISH_COST, rareCurios, SALT_PINCH_COST, SMALL_WAGER, SPAR_COST, TAILOR_SLEEVE_COST, unpolishedCurio } from './events.ts';
import { CRATE_FINISH, FINISHES, pickFinish, SHELF_FINISH, slotsUsed, withFinish } from './finishes.ts';
import { playsByLevel, POKER_HAND_ORDER, raisedNames } from './pokerEngine.ts';
import {
  applyReagent, canApply, type DeckChange, type ReagentId, REAGENTS,
  STARTING_REAGENTS, stockApothecary, stockSpecimen, stockTrophy, trophyOf,
} from './reagents.ts';
import { createRng, seedToState } from './rng.ts';
import { actName, omenFalls, ROMAN, runRules } from './rules.ts';
import type {
  CardSpec, CharterId, Enemy, HandKind, Relic, SkipReward,
} from './types.ts';
import {
  catalogue, enemyOf, holdings, interestFor, isCrateOpen, raiseHand, refused, resolveRng, rulesOf, sellValue, sideRandom,
  stakesGold,
  type Crate, type CrateKind, type Move, type RunState, type ShopUnlocks, type TomeOffer,
} from './runState.ts';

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

/** After an act's first fight. A boss always brings someone, and the second fight leaves a trophy instead. */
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
 * A choice of two for the next fight, unless it is a boss. The second has the stakes raised, and beating the first makes a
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

/** What an act's first fight can be passed by for. The other two can't be. */
function offerSkip(run: RunState, unlocked: ShopUnlocks, fallback: () => number): SkipReward | null {
  const next = run.encounters[run.encounterIndex + 1];
  if (!next || next.isBoss || next.second) return null;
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

/** Passes by the next fight and the shop after it. The goods here stay as they are, and the act's second fight comes next. */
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
  const wonTrophy = beaten.second && unlocked.mechanics.includes('apothecary');
  const event = !chartersOpen || wonTrophy || (!bossCache && sideRandom(prepared, 'EVENT', random)() >= EVENT_CHANCE)
    ? null
    : pickEvent({ ...prepared, gold: prepared.gold + totalPayout }, bossCache, sideRandom(prepared, 'WHO', random));
  const secondWager = Boolean(prepared.wageredFight && beaten.second);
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
      pinned: Boolean(secondWager || (bossCache && rules.guaranteedSpecimen)),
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
    // A choice of opponent waits, as the Apothecary does, until an act's second fight has been won.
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

const countOf = (cards: unknown[]) => (cards.length === 1 ? '1 card is' : `${cards.length} cards are`);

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
  let outcome = 'Nothing changed.';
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
      outcome = `${countOf(picked)} now ${ELEMENTS[el].name}.`;
    } else {
      discardPenalty += 1;
      outcome = `${countOf(picked)} now ${ELEMENTS[el].name}. You have 1 fewer discard in every fight.`;
    }
  } else if (id === 'aether-vellum') {
    if (choice === 1) {
      gold -= TAILOR_SLEEVE_COST;
      handSizeMod += 1;
      outcome = '+1 Hand size in every fight.';
    } else {
      extraCurioSlots += 1;
      handSizeMod -= 1;
      outcome = 'You can carry 1 more Curio. Hand size −1 in every fight.';
    }
  } else if (id === 'crucible') {
    const count = choice === 1 ? 1 : 3;
    const pay = choice === 1 ? CINDER_GOLD : CRUCIBLE_GOLD;
    const victims = shuffle(sample, random).slice(0, Math.min(count, Math.max(0, template.length - 1)));
    const victimUids = new Set(victims.map((c) => c.uid));
    template = template.filter((c) => !victimUids.has(c.uid));
    cardsLost += victimUids.size;
    gold += pay;
    outcome = `${countOf(victims)} burned. You gain $${pay}.`;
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
      outcome = `${countOf(picked)} now Gilded.`;
    } else {
      const eligible = sample.filter((c) => c.treatment !== 'fossil');
      if (eligible.length > 0) {
        const targetRank = oneOf(eligible, random).rank;
        const targetUids = new Set(eligible.map((c) => c.uid));
        outcome = `${countOf(eligible)} now one rank.`;
        template = template.map((c) => (targetUids.has(c.uid) ? { ...c, rank: targetRank } : c));
        nextSample = fullSample.map((c) => (targetUids.has(c.uid) ? { ...c, rank: targetRank } : c));
      }
      gold = 0;
      if (run.gold > 0) outcome = `${outcome} You lose $${run.gold}.`.trim();
    }
  } else if (id === 'dice-table') {
    const stake = choice === 1 ? SMALL_WAGER : Math.floor(run.gold / 2);
    const won = random() < 0.5;
    gold += won ? stake : -stake;
    outcome = won ? `You win $${stake}.` : `You lose $${stake}.`;
  } else if (id === 'collector') {
    if (choice === 1) {
      const target = unpolishedCurio(run)!;
      const finish = random() < 0.5 ? 'lustrous' : 'radiant';
      gold -= POLISH_COST;
      relics = run.relics.map((r) => (r === target ? { ...r, finish } : r));
      outcome = `${target.name} is now ${FINISHES[finish].name}.`;
    } else {
      const given = givenCurio(run)!;
      const rares = rareCurios(run, unlocked.curios);
      const found = rares[Math.floor(random() * rares.length)];
      // What the Egg had gained goes with it, as when it is sold.
      if (given.id === 'gilded-egg') eggBonus = 0;
      // With no rare one left to give, the Collector pays well instead.
      if (!found) gold += CRUCIBLE_GOLD;
      relics = found ? run.relics.map((r) => (r === given ? found : r)) : run.relics.filter((r) => r !== given);
      outcome = found ? `You gave up ${given.name} and got ${found.name}.` : `You gave up ${given.name}. No rare Curios are left, so you gain $${CRUCIBLE_GOLD}.`;
    }
  } else if (id === 'duelist') {
    if (choice === 1) {
      raise(1);
      gold -= SPAR_COST;
      outcome = `${favoredHandWith(run, 'is', 'are')} now level ${pokerLevels[hand]}.`;
    } else {
      raise(2);
      ({ encounters, rival } = warnNext(run));
      outcome = `${favoredHandWith(run, 'is', 'are')} now level ${pokerLevels[hand]}. Your next opponent has ${Math.round((DUEL_HEALTH - 1) * 100)}% more health.`;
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

/** Takes one of the changes a trophy offers, on cards from those laid out. It is a prize and not a reagent used. */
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
