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
  /** The Curio whose picture stands for it. */
  portrait: string;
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
/** The first Curio that could be given up. */
export const givenCurio = (run: RunState) => run.relics.find((r) => r.rarity !== 'rare' && !run.boundCurios?.includes(r.id));

const nameOf = (run: RunState) => POKER_HAND_DEFS[favoredHand(run)].name;
const levels = (run: RunState, by: number) => `${nameOf(run)} gains ${by === 1 ? 'a level' : `${by} levels`}.`;

/** Short meetings on the way to the shop. Each asks for something real in return, and any can be passed by. */
export const EVENTS: Record<EventId, EventDef> = {
  'philosophers-salt': {
    id: 'philosophers-salt', name: 'The Salt Merchant', portrait: 'lingering-censer', boss: true, cards: true,
    scene: 'Five of your cards lie on the scales. “All of one element,” says the merchant, “but it takes a steady hand from you.”',
    choices: () => [{ label: 'Salt the Cards', rule: 'All five become one random element. Lose 1 Discard in every fight.' }],
  },
  'aether-vellum': {
    id: 'aether-vellum', name: 'The Pale Tailor', portrait: 'mirror-frame', boss: true,
    scene: 'The tailor will sew another pocket into your coat. The cloth has to come from your sleeves.',
    choices: () => [{ label: 'Have It Sewn', rule: 'Carry 1 more Curio. Hand size −1.' }],
  },
  crucible: {
    id: 'crucible', name: 'The Furnace', portrait: 'cinder-urn', boss: true, cards: true,
    scene: 'The keeper pays for what burns well, and won’t say which cards those are.',
    choices: () => [{ label: 'Feed the Fire', rule: `Burn 3 of these cards at random. Gain $${CRUCIBLE_GOLD}.` }],
  },
  transmutation: {
    id: 'transmutation', name: 'The Alchemist', portrait: 'alchemists-mortar', boss: true, cards: true,
    scene: 'Five cards go into the flask and come out alike. Gold is what makes it boil.',
    choices: (run) => [{ label: 'Light the Flask', rule: `All five take the rank of one of them. Lose all your gold${run.gold > 0 ? `, $${run.gold}` : ''}.` }],
  },
  'dice-table': {
    id: 'dice-table', name: 'The Dice Table', portrait: 'minting-die',
    scene: 'Two dice and an empty chair. The stranger has been waiting for someone with coin.',
    able: (run) => run.gold >= 8,
    choices: (run) => [{ label: 'Roll', rule: `Even odds to win $${Math.floor(run.gold / 2)} or lose it.` }],
  },
  collector: {
    id: 'collector', name: 'The Old Collector', portrait: 'collectors-loupe',
    scene: 'The collector looks past your best things and points at one.',
    able: (run) => Boolean(givenCurio(run)),
    choices: (run) => [{ label: 'Hand It Over', rule: `Give up ${givenCurio(run)?.name} for a random rare Curio.` }],
  },
  duelist: {
    id: 'duelist', name: 'The Duelist', portrait: 'hunters-ledger',
    scene: 'The duelist will teach you a hand, then warn whoever you meet next.',
    able: (run) => Boolean(run.encounters[run.encounterIndex + 1] && !run.encounters[run.encounterIndex + 1].isBoss),
    choices: (run) => [{ label: 'Learn the Hand', rule: `${levels(run, 2)} Your next opponent has ${Math.round((DUEL_HEALTH - 1) * 100)}% more health.` }],
  },
  library: {
    id: 'library', name: 'The Night Library', portrait: 'scholars-quill',
    scene: 'One lamp is lit. The librarian buys notes as gladly as they lend books.',
    choices: (run) => [
      { label: 'Read Until Dawn', rule: `Pay $${LESSON_COST}. ${levels(run, 1)}`, closed: run.gold < LESSON_COST },
      { label: 'Sell Your Notes', rule: `${nameOf(run)} loses a level. Gain $${NOTES_GOLD}.`, closed: (run.pokerLevels[favoredHand(run)] ?? 1) < 2 },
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

/** Rare Curios the run doesn't hold. The Collector can pay with any the player has found. */
export const rareCurios = (run: RunState, unlocked: string[]) =>
  RELIC_POOL.filter((r) => r.rarity === 'rare' && unlocked.includes(r.id) && !run.relics.some((o) => o.id === r.id));
