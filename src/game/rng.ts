import { oneOf } from './list.ts';
import { ELEMENT_LIST } from './data.ts';
import type { DeckId, ElementType } from './types.ts';

/**
 * Deterministic PRNG for seeded runs (Mulberry32 + FNV-1a string hash).
 * Keeps seeds short, readable, and case-insensitive.
 */

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Generates an 8-character human-readable seed like "K7M4-Q2RX". */
export function generateSeed(random = Math.random): string {
  let out = '';
  for (let i = 0; i < 8; i++) {
    if (i === 4) out += '-';
    out += ALPHABET[Math.floor(random() * ALPHABET.length)];
  }
  return out;
}

/** Normalizes user-entered seeds so spacing and letter case don't matter. */
export function normalizeSeed(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 24);
}

/** Reads a seed typed by hand. One written like ours may leave out the hyphen. */
export function enteredSeed(raw: string): string {
  const seed = normalizeSeed(raw);
  const ours = seed.length === 8 && seed.split('').every((c) => ALPHABET.includes(c));
  return ours ? `${seed.slice(0, 4)}-${seed.slice(4)}` : seed;
}

/** Hashes a seed string to a non-zero 32-bit state. */
export function seedToState(seed: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h || 0x9e3779b9;
}

/** One Mulberry32 step, returning [float in [0, 1), next uint32 state]. */
function nextRandom(state: number): [number, number] {
  const next = (state + 0x6d2b79f5) >>> 0;
  let t = Math.imul(next ^ (next >>> 15), 1 | next);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return [value, next];
}

const DAILY_DECKS: DeckId[] = ['vellum', 'lodestone', 'reliquary', 'marginalia', 'nacre', 'iron', 'porcelain'];

/** The Lodestone Deck's element belongs to the seed, so a replayed or shared seed deals the same deck. */
export function seedAttunement(seed: string): ElementType {
  return oneOf(ELEMENT_LIST, createRng(seedToState(`${normalizeSeed(seed)}-LODESTONE`)).next);
}

export interface DailyDeal {
  dateKey: string;
  seed: string;
  deck: DeckId;
  omen: number;
}

/** The player's own calendar date, as YYYY-MM-DD. */
export const dateKeyOf = (date = new Date()) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

/** Deterministic daily run derived from the local calendar date. */
export function dailyDeal(date = new Date()): DailyDeal {
  const dateKey = dateKeyOf(date);
  const seed = `DAILY-${dateKey.replaceAll('-', '')}`;
  const rng = createRng(seedToState(seed));
  const deck = oneOf(DAILY_DECKS, rng.next);
  const omen = Math.floor(rng.next() * 3); // Omen 0, I, or II
  return { dateKey, seed, deck, omen };
}

/** Creates a stateful PRNG whose current uint32 state can be saved and resumed. */
export function createRng(initialState: number) {
  let state = initialState >>> 0;
  return {
    next: (): number => {
      const [val, nextState] = nextRandom(state);
      state = nextState;
      return val;
    },
    get state(): number {
      return state;
    },
  };
}
