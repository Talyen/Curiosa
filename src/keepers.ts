import places from './assets/keepers/layers.json';
import type { KeeperCue } from './keeper';
import { keeperByKey } from './preload';

export const keeperLayer = (layer: string) => keeperByKey[`./assets/keepers/magpie-${layer}.webp`] ?? '';
/** Where one layer lies in its painting, as percentages: left, top, width and height. */
export const keeperPlace = (layer: string) =>
  (places.magpie as unknown as Record<string, [number, number, number, number]>)[layer] ?? [0, 0, 100, 100] as const;

/** One movement: where it stands at each share of the way. Lengths are in the painting's own 1600 by 1200. */
export interface Act {
  ms: number;
  late?: number;
  /** [share of the way, x, y, turn, scale, opacity] */
  steps: [number, number, number, number, number?, number?][];
}

export interface Part {
  /** Its picture. A part without one only carries others. */
  layer?: string;
  /** The point it turns about, in the painting's own pixels. */
  pivot?: [number, number];
  /** How it answers what the player is looking at: how many degrees it turns, and how large it grows. */
  look?: [number, number?];
  /** The name of what it does when nothing happens, in keepers.css. */
  idle?: string;
  /** Seconds it runs behind the others that idle the same way. */
  behind?: number;
  /** How strong it is between answers, where that is not fully. */
  rest?: number;
  /** Kept inside this circle: middle and radius. */
  within?: [number, number, number];
  /** How many specks of dust drift here, and where: left, top, width and height. */
  motes?: number;
  area?: [number, number, number, number];
  acts?: Partial<Record<KeeperCue, Act>>;
  parts?: Part[];
}

const jolt = (late: number, x: number, y: number): Act => ({ ms: 520, late, steps: [[0, 0, 0, 0], [0.22, x, y, 0, 1.13], [0.5, -x * 0.2, 0, 0, 0.99], [0.72, x * 0.25, y * 0.25, 0, 1.03], [1, 0, 0, 0]] });
const drawer = (layer: string, pivot: [number, number], late: number): Part => ({
  layer, pivot, acts: { reroll: jolt(late, 7, 9), greet: jolt(500 + late, 3, 4) },
});

const flare = (size: number): Act => ({ ms: 1100, steps: [[0, 0, 0, 0], [0.25, 0, 0, 0, size], [1, 0, 0, 0]] });
/** Turns about the neck only, so his head never comes off his shoulders. */
const tip = (ms: number, first: number, then: number): Act => ({ ms, steps: [[0, 0, 0, 0], [0.32, 0, 0, first], [0.66, 0, 0, then], [1, 0, 0, 0]] });
/** Brightens or dims from `rest` to `peak`, holds and goes back. */
const shine = (ms: number, rest: number, peak: number, late = 0): Act => ({ ms, late, steps: [[0, 0, 0, 0, 1, rest], [0.22, 0, 0, 0, 1, peak], [0.55, 0, 0, 0, 1, peak], [1, 0, 0, 0, 1, rest]] });

/** The lamp's light on his face, his chest and the room. It flares at a sale, gutters at a reroll and sinks when the purse is short. */
const lit = (layer: string): Part => ({ layer, idle: 'lamp', rest: 0.75, acts: {
  greet: { ...shine(1800, 0.75, 1), late: 300 }, buy: shine(1500, 0.75, 1.1), sell: shine(1700, 0.75, 1),
  reroll: { ms: 1300, steps: [[0, 0, 0, 0, 1, 0.75], [0.1, 0, 0, 0, 1, 0.1], [0.22, 0, 0, 0, 1, 0.6], [0.34, 0, 0, 0, 1, 0.15], [0.62, 0, 0, 0, 1, 1], [1, 0, 0, 0, 1, 0.75]] },
  refuse: shine(1500, 0.75, 0.08),
} });
/** The window's light along his back. */
const cool = (layer: string): Part => ({ layer, idle: 'window' });

/** Real lids. The one behind the glass comes down over the eye, and the far eye shuts with it. */
const lidded = (steps: [at: number, shut: number][], ms: number, late = 0): [Act, Act] => [
  { ms, late, steps: steps.map(([at, shut]) => [at, 0, shut * 90, 0]) },
  { ms, late, steps: steps.map(([at, shut]) => [at, 0, 0, 0, 1, shut > 0.55 ? 1 : 0]) },
];
/** One quick blink, as he does on his own. */
const blink = (late = 0) => lidded([[0, 0], [0.35, 1], [0.5, 1], [1, 0]], 280, late);
const LIDS = {
  greet: blink(700),
  buy: blink(),
  sell: lidded([[0, 0], [0.2, 0.42], [0.8, 0.42], [1, 0]], 1500),
  reroll: lidded([[0, 0], [0.16, 1], [0.34, 0], [0.5, 1], [0.7, 0], [1, 0]], 620),
  refuse: lidded([[0, 0], [0.16, 0.5], [0.82, 0.5], [1, 0]], 1300),
};
const each = (n: 0 | 1) => Object.fromEntries(Object.entries(LIDS).map(([cue, pair]) => [cue, pair[n]])) as Part['acts'];

/** A shine that crosses his feathers from the crown to the wing tip, and again when he has made a sale. */
const sheen = (n: number): Part[] => [
  { layer: `sheen-${n}`, idle: 'sheen', behind: -n * 0.34 },
  { layer: `sheen-${n}`, rest: 0, acts: { greet: shine(900, 0, 1, 400 + n * 110), buy: shine(700, 0, 1, n * 90), sell: shine(900, 0, 0.8, n * 120), reroll: shine(620, 0, 1, (6 - n) * 70) } },
];

/** His eye keeps its place in its socket. The pupil widens at goods, and the lids lie over the lamplight, so a shut eye never shows through. */
const EYE: Part[] = [
  { layer: 'iris' },
  { layer: 'pupil', pivot: [740, 275], look: [0, 1.16], acts: { sell: { ms: 1500, steps: [[0, 0, 0, 0], [0.25, 0, 0, 0, 1.3], [0.75, 0, 0, 0, 1.3], [1, 0, 0, 0]] }, refuse: flare(0.8) } },
  // One lid for his own blinks and one for his answers, so two at once never carry it past the eye.
  { within: [741, 277, 40], parts: [{ layer: 'lid', idle: 'lid' }, { layer: 'lid', idle: 'raised', acts: each(0) }] },
  { layer: 'shut', idle: 'shut' }, { layer: 'shut', rest: 0, acts: each(1) },
];

/** Where he looks from, as shares of the painting. */
export const KEEPER_EYE = [0.46, 0.25] as const;

/** The Magpie hardly moves: he breathes, blinks, and tips his head a little from the neck. The light, his feathers and the dust do the rest. */
export const MAGPIE: Part[] = [
  { layer: 'room' },
  lit('lit-room'),
  drawer('drawer-a', [150, 180], 0), drawer('drawer-b', [290, 430], 90), drawer('drawer-c', [500, 640], 180),
  { layer: 'flame', pivot: [230, 748], idle: 'flame', acts: { buy: flare(1.4), reroll: flare(0.75) } },
  { motes: 14, area: [180, 250, 620, 620] },
  { idle: 'breath', pivot: [1000, 1040], parts: [
    { layer: 'body' },
    ...[3, 4, 5, 6].flatMap(sheen), cool('cool-body'), lit('lit-body'),
    { idle: 'head', pivot: [860, 560], look: [1.2], acts: {
      greet: { ...tip(1200, -1.8, 0), late: 500 }, buy: tip(1000, -2, 0.4), sell: tip(1400, -2.2, -2.2), reroll: tip(1100, 1.8, 1.4), refuse: tip(900, 1.4, -1.2),
    }, parts: [{ layer: 'head' }, ...[0, 1, 2].flatMap(sheen), cool('cool-head'), lit('lit-head'), ...EYE] },
  ] },
];
