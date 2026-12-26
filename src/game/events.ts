import { RELIC_POOL } from './data.ts';
import { POKER_HAND_DEFS } from './pokerEngine.ts';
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

/** The hand this run has leaned on most, or a Pair before it has played any. */
export function favoredHand(run: RunState): HandKind {
  const played = Object.entries(run.runStats.hands ?? {}) as [HandKind, number][];
  return played.sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'pair';
}
/** The first Curio that could be given up. One that takes no slot would leave no room for what replaces it. */
export const givenCurio = (run: RunState) =>
  run.relics.find((r) => r.rarity !== 'rare' && r.finish !== 'weightless' && !run.boundCurios?.includes(r.id));

const nameOf = (run: RunState) => POKER_HAND_DEFS[favoredHand(run)].name;
const levels = (run: RunState, by: number) => `${nameOf(run)} gains ${by === 1 ? 'a level' : `${by} levels`}.`;

/** Short meetings on the way to the shop. Each asks for something real in return, and any can be passed by. */
export const EVENTS: Record<EventId, EventDef> = {
  'philosophers-salt': {
    id: 'philosophers-salt', name: 'The Salt Merchant', boss: true, cards: true,
    scene: 'Five cards on the scales.',
    choices: () => [{ label: 'Salt the Cards', rule: '5 cards share 1 random element. -1 {k:Discard}.' }],
  },
  'aether-vellum': {
    id: 'aether-vellum', name: 'The Pale Tailor', boss: true,
    scene: 'Another pocket, narrower sleeves.',
    choices: () => [{ label: 'Have It Sewn', rule: '+1 {k:Curio} slot. -1 Hand size.' }],
  },
  crucible: {
    id: 'crucible', name: 'The Furnace', boss: true, cards: true,
    scene: 'Coin for what burns.',
    choices: () => [{ label: 'Feed the Fire', rule: `{g:+$${CRUCIBLE_GOLD}}. {k:Burn} 3 random cards.` }],
  },
  transmutation: {
    id: 'transmutation', name: 'The Alchemist', boss: true, cards: true,
    scene: 'Five cards into one rank.',
    choices: (run) => [{ label: 'Light the Flask', rule: `All 5 match 1 rank. Lose all gold${run.gold > 0 ? ` ({g:$${run.gold}})` : ''}.` }],
  },
  'dice-table': {
    id: 'dice-table', name: 'The Dice Table',
    scene: 'Even odds on half your purse.',
    able: (run) => run.gold >= 8,
    choices: (run) => [{ label: 'Roll', rule: `50% win or lose {g:$${Math.floor(run.gold / 2)}}.` }],
  },
  collector: {
    id: 'collector', name: 'The Old Collector',
    scene: 'A trade for something rare.',
    able: (run) => Boolean(givenCurio(run)),
    choices: (run) => [{ label: 'Trade Curio', rule: `Trade {k:${givenCurio(run)?.name ?? 'Curio'}} for a random rare {k:Curio}.`, closed: !givenCurio(run) }],
  },
  duelist: {
    id: 'duelist', name: 'The Duelist',
    scene: 'A lesson for a harder fight.',
    able: (run) => Boolean(run.encounters[run.encounterIndex + 1] && !run.encounters[run.encounterIndex + 1].isBoss),
    choices: (run) => [{ label: 'Learn the Hand', rule: `${levels(run, 2)} Next foe +${Math.round((DUEL_HEALTH - 1) * 100)}% HP.` }],
  },
  library: {
    id: 'library', name: 'The Night Library',
    scene: 'Study or sell your notes.',
    choices: (run) => [
      { label: 'Study', rule: `{g:-$${LESSON_COST}}. ${levels(run, 1)}`, closed: run.gold < LESSON_COST },
      { label: 'Sell Notes', rule: `{g:+$${NOTES_GOLD}}. ${nameOf(run)} -1 level.`, closed: (run.pokerLevels[favoredHand(run)] ?? 1) < 2 },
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
