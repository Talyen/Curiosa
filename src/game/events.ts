import { RELIC_POOL } from './data.ts';
import { levelOf, playsByLevel, raisedNames } from './pokerEngine.ts';
import type { RunState } from './run.ts';
import type { EventId, HandKind } from './types.ts';

export interface EventChoice {
  label: string;
  rule: string;
  /** It can't be paid for, or there is nothing to do it to. */
  closed?: boolean;
}

export interface EventDef {
  id: EventId;
  name: string;
  scene: string;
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
  run.relics.find((r) => r.rarity !== 'rare' && r.finish !== 'weightless' && !run.boundCurios?.includes(r.id));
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
    scene: 'Five of your cards lie on the scales. “All of one element,” says the merchant, “but it takes a steady hand from you.”',
    choices: (run) => [
      { label: 'Salt the Cards', rule: 'All five become one random element. Lose 1 discard in every fight.' },
      { label: 'Take a Pinch', rule: run.gold < SALT_PINCH_COST ? `Needs $${SALT_PINCH_COST}. Two of these cards become one random element.` : `Pay {g:$${SALT_PINCH_COST}}. Two of these cards become one random element.`, closed: run.gold < SALT_PINCH_COST },
    ],
  },
  'aether-vellum': {
    id: 'aether-vellum', name: 'The Pale Tailor', boss: true,
    scene: 'The tailor will sew another pocket into your coat. The cloth has to come from your sleeves.',
    choices: (run) => [
      { label: 'Have It Sewn', rule: 'Carry 1 more Curio. Hand size −1 in every fight.' },
      { label: 'Let Out the Sleeves', rule: run.gold < TAILOR_SLEEVE_COST ? `Needs $${TAILOR_SLEEVE_COST}. +1 Hand size in every fight.` : `Pay {g:$${TAILOR_SLEEVE_COST}}. +1 Hand size in every fight.`, closed: run.gold < TAILOR_SLEEVE_COST },
    ],
  },
  crucible: {
    id: 'crucible', name: 'The Furnace', boss: true, cards: true,
    scene: 'The keeper pays for what burns well, and won’t say which cards those are.',
    choices: () => [
      { label: 'Feed the Fire', rule: `Burn 3 of these cards at random. Gain {g:$${CRUCIBLE_GOLD}}.` },
      { label: 'Skim the Cinders', rule: `Burn 1 of these cards at random. Gain {g:$${CINDER_GOLD}}.` },
    ],
  },
  transmutation: {
    id: 'transmutation', name: 'The Alchemist', boss: true, cards: true,
    scene: 'Five cards go into the flask and come out alike. Gold is what makes it boil.',
    choices: (run) => [
      { label: 'Light the Flask', rule: `All five take the rank of one of them. Lose all your gold${run.gold > 0 ? `, {g:$${run.gold}}` : ''}.` },
      { label: 'Gild the Rim', rule: run.gold < ALCHEMIST_GILD_COST ? `Needs $${ALCHEMIST_GILD_COST}. Two of these cards become Gilded.` : `Pay {g:$${ALCHEMIST_GILD_COST}}. Two of these cards become Gilded.`, closed: run.gold < ALCHEMIST_GILD_COST },
    ],
  },
  'dice-table': {
    id: 'dice-table', name: 'The Dice Table',
    scene: 'Two dice and an empty chair. The stranger has been waiting for someone with coin.',
    able: (run) => run.gold >= 8,
    choices: (run) => [
      { label: 'Roll', rule: `Even odds to win or lose {g:$${Math.floor(run.gold / 2)}}.` },
      { label: 'Small Wager', rule: `Even odds to win or lose {g:$${SMALL_WAGER}}.`, closed: run.gold < SMALL_WAGER },
    ],
  },
  collector: {
    id: 'collector', name: 'The Old Collector',
    scene: 'The collector looks past your best things and points at one.',
    able: (run) => Boolean(givenCurio(run)),
    choices: (run) => [
      { label: 'Hand It Over', rule: `Give up ${givenCurio(run)?.name ?? 'a Curio'} for a random rare Curio.`, closed: !givenCurio(run) },
      { label: 'Appraise and Polish', rule: !unpolishedCurio(run) ? 'Needs an unfinished Curio.' : run.gold < POLISH_COST ? `Needs $${POLISH_COST}. Add Lustrous or Radiant to ${unpolishedCurio(run)!.name}.` : `Pay {g:$${POLISH_COST}}. Add Lustrous or Radiant to ${unpolishedCurio(run)!.name}.`, closed: run.gold < POLISH_COST || !unpolishedCurio(run) },
    ],
  },
  duelist: {
    id: 'duelist', name: 'The Duelist',
    scene: 'The duelist will teach you a hand, then warn whoever you meet next.',
    able: (run) => Boolean(run.encounters[run.encounterIndex + 1] && !run.encounters[run.encounterIndex + 1].isBoss),
    choices: (run) => [
      { label: 'Learn the Hand', rule: `${levels(run, 2)} Your next opponent has ${Math.round((DUEL_HEALTH - 1) * 100)}% more health.` },
      { label: 'Spar Lightly', rule: run.gold < SPAR_COST ? `Needs $${SPAR_COST}. ${levels(run, 1)}` : `Pay {g:$${SPAR_COST}}. ${levels(run, 1)}`, closed: run.gold < SPAR_COST },
    ],
  },
  library: {
    id: 'library', name: 'The Night Library',
    scene: 'One lamp is lit. The librarian buys notes as gladly as they lend books.',
    choices: (run) => [
      { label: 'Read Until Dawn', rule: run.gold < LESSON_COST ? `Needs $${LESSON_COST}. ${levels(run, 1)}` : `Pay {g:$${LESSON_COST}}. ${levels(run, 1)}`, closed: run.gold < LESSON_COST },
      { label: 'Sell Your Notes', rule: levelOf(run.pokerLevels, favoredHand(run)) < 2 ? 'Needs a hand raised above level 1.' : `${favoredHandWith(run, 'loses', 'lose')} a level. Gain {g:$${NOTES_GOLD}}.`, closed: levelOf(run.pokerLevels, favoredHand(run)) < 2 },
    ],
  },
};

export const EVENT_LIST = Object.values(EVENTS);

/** Which meeting comes next. None is met twice in a run while there are others. */
export function pickEvent(run: RunState, boss: boolean, random: () => number): EventId | null {
  const able = EVENT_LIST.filter((e) => Boolean(e.boss) === boss && (e.able?.(run) ?? true));
  const fresh = able.filter((e) => !run.met?.includes(e.id));
  const pool = fresh.length ? fresh : boss ? able : [];
  return pool[Math.floor(random() * pool.length)]?.id ?? null;
}

/** Rare Curios the run doesn't hold and the shop isn't selling. The Collector can pay with any the player has found. */
export const rareCurios = (run: RunState, unlocked: string[]) =>
  RELIC_POOL.filter((r) => r.rarity === 'rare' && unlocked.includes(r.id) && ![...run.relics, ...run.shopRelics].some((o) => o?.id === r.id));
