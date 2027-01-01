import { hasUseFor, RELIC_POOL } from './data.ts';
import { curioTitle, finishWord } from './finishes.ts';
import { levelOf, playsByLevel, raisedNames } from './pokerEngine.ts';
import type { RunState } from './run.ts';
import { GILDED_GOLD, hasElement } from './treatments.ts';
import type { CardSpec, EventId, HandKind } from './types.ts';

export interface EventChoice {
  label: string;
  rule: string;
  /** It can't be paid for, or there is nothing to do it to, so it isn't shown. */
  closed?: boolean;
}

export interface EventDef {
  id: EventId;
  name: string;
  /** Only a boss brings this one. */
  boss?: boolean;
  /** It acts on the five cards laid out. */
  cards?: boolean;
  /** Whether it has anything to offer this run. */
  able?: (run: RunState) => boolean;
  choices: (run: RunState) => EventChoice[];
}

export const DUEL_HEALTH = 1.4;
export const LESSON_COST = 5;
export const NOTES_GOLD = 9;
export const CRUCIBLE_GOLD = 12;
export const SALT_PINCH_COST = 4;
export const TAILOR_SLEEVE_COST = 7;
export const CINDER_GOLD = 5;
export const ALCHEMIST_GILD_COST = 5;
export const SMALL_WAGER = 3;
export const POLISH_COST = 5;
export const SPAR_COST = 4;

/** The hand this run has leaned on most, a secret one counting as the hand it shares a level with, or a Pair before it has played any. */
export function favoredHand(run: RunState): HandKind {
  const played = Object.entries(playsByLevel(run.runStats.hands)) as [HandKind, number][];
  return played.sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'pair';
}
/** The first Curio that could be given up. One that takes no slot would leave no room for what replaces it. */
export const givenCurio = (run: RunState) =>
  run.relics.find((r) => r.finish !== 'weightless' && !run.boundCurios?.includes(r.id));
const givenTitle = (run: RunState) => {
  const given = givenCurio(run);
  return given ? curioTitle(given) : 'a Curio';
};
/** The five cards laid out for someone met on the way. */
export const laidOut = (run: RunState) => (run.shopSample ?? []).slice(0, 5);
/** The Alchemist can't gild stone, or a card already Gilded. */
export const canGild = (c: CardSpec) => c.treatment !== 'fossil' && c.treatment !== 'gilded';
/** The first unfinished Curio the Collector can polish. */
export const unpolishedCurio = (run: RunState) => run.relics.find((r) => !r.finish);

const namesOf = (run: RunState) => raisedNames(favoredHand(run), run.runStats.hands);
/** The favored hand, with any secret one that rises with it, and the verb that agrees. */
export const favoredHandWith = (run: RunState, one: string, many: string) => `${namesOf(run).join(' and ')} ${namesOf(run).length > 1 ? many : one}`;
const levels = (run: RunState, by: number) => `${favoredHandWith(run, 'gains', 'gain')} ${by === 1 ? 'a level' : `${by} levels`}.`;

/** Short meetings on the way to the shop. Each asks for something real in return, and any can be passed by. */
export const EVENTS: Record<EventId, EventDef> = {
  'philosophers-salt': {
    id: 'philosophers-salt', name: 'The Salt Merchant', boss: true, cards: true,
    choices: (run) => [
      { label: 'Salt the Cards', rule: 'All five become one random element. Lose 1 discard in every fight.' },
      { label: 'Take a Pinch', rule: `Pay {g:$${SALT_PINCH_COST}}. Two of these cards become one random element.`, closed: run.gold < SALT_PINCH_COST || laidOut(run).filter(hasElement).length < 2 },
    ],
  },
  'aether-vellum': {
    id: 'aether-vellum', name: 'The Pale Tailor', boss: true,
    choices: (run) => [
      { label: 'Have It Sewn', rule: 'Carry 1 more Curio. Hand size −1 in every fight.' },
      { label: 'Let Out the Sleeves', rule: `Pay {g:$${TAILOR_SLEEVE_COST}}. +1 Hand size in every fight.`, closed: run.gold < TAILOR_SLEEVE_COST },
    ],
  },
  crucible: {
    id: 'crucible', name: 'The Furnace', boss: true, cards: true,
    choices: () => [
      { label: 'Feed the Fire', rule: `Burn 3 of these cards at random. Gain {g:$${CRUCIBLE_GOLD}}.` },
      { label: 'Skim the Cinders', rule: `Burn 1 of these cards at random. Gain {g:$${CINDER_GOLD}}.` },
    ],
  },
  transmutation: {
    id: 'transmutation', name: 'The Alchemist', boss: true, cards: true,
    choices: (run) => [
      { label: 'Light the Flask', rule: `All five take the rank of one of them. Lose all your gold${run.gold > 0 ? `, {g:$${run.gold}}` : ''}.` },
      { label: 'Gild the Rim', rule: `Pay {g:$${ALCHEMIST_GILD_COST}}. Gild 2 of these cards at random. They earn {g:$${GILDED_GOLD}} when scored.`, closed: run.gold < ALCHEMIST_GILD_COST || laidOut(run).filter(canGild).length < 2 },
    ],
  },
  'dice-table': {
    id: 'dice-table', name: 'The Dice Table',
    able: (run) => run.gold >= 8,
    choices: (run) => [
      { label: 'Roll', rule: `Even odds to win or lose {g:$${Math.floor(run.gold / 2)}}.` },
      { label: 'Small Wager', rule: `Even odds to win or lose {g:$${SMALL_WAGER}}.`, closed: run.gold < SMALL_WAGER },
    ],
  },
  collector: {
    id: 'collector', name: 'The Old Collector',
    able: (run) => Boolean(givenCurio(run)),
    choices: (run) => [
      { label: 'Hand It Over', rule: `Give up ${givenTitle(run)} for a random ${finishWord('lustrous')} or ${finishWord('radiant')} Curio.`, closed: !givenCurio(run) },
      { label: 'Appraise and Polish', rule: `Pay {g:$${POLISH_COST}}. Add ${finishWord('lustrous')} or ${finishWord('radiant')} to ${unpolishedCurio(run)?.name ?? 'a Curio'}.`, closed: run.gold < POLISH_COST || !unpolishedCurio(run) },
    ],
  },
  duelist: {
    id: 'duelist', name: 'The Duelist',
    able: (run) => run.encounters[run.encounterIndex + 1]?.isBoss === false,
    choices: (run) => [
      { label: 'Learn the Hand', rule: `${levels(run, 2)} Your next opponent has ${Math.round((DUEL_HEALTH - 1) * 100)}% more health.` },
      { label: 'Spar Lightly', rule: `Pay {g:$${SPAR_COST}}. ${levels(run, 1)}`, closed: run.gold < SPAR_COST },
    ],
  },
  library: {
    id: 'library', name: 'The Night Library',
    choices: (run) => [
      { label: 'Read Until Dawn', rule: `Pay {g:$${LESSON_COST}}. ${levels(run, 1)}`, closed: run.gold < LESSON_COST },
      { label: 'Sell Your Notes', rule: `${favoredHandWith(run, 'loses', 'lose')} a level. Gain {g:$${NOTES_GOLD}}.`, closed: levelOf(run.pokerLevels, favoredHand(run)) < 2 },
    ],
  },
};

export const EVENT_LIST = Object.values(EVENTS);

/** Which meeting comes next. Nobody is met with nothing to offer, and none twice in a run while there are others. */
export function pickEvent(run: RunState, boss: boolean, random: () => number): EventId | null {
  const able = EVENT_LIST.filter((e) => Boolean(e.boss) === boss && (e.able?.(run) ?? true) && e.choices(run).some((c) => !c.closed));
  const fresh = able.filter((e) => !run.met?.includes(e.id));
  const pool = fresh.length ? fresh : boss ? able : [];
  return pool[Math.floor(random() * pool.length)]?.id ?? null;
}

/** Curios the run doesn't hold and the shop isn't selling. The Collector can pay with any the player has found. */
export const collectorCurios = (run: RunState, unlocked: string[]) =>
  RELIC_POOL.filter((r) => unlocked.includes(r.id) && hasUseFor(r.id, run.template) && ![...run.relics, ...run.shopRelics].some((o) => o?.id === r.id));
