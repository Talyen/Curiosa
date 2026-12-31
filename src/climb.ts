/**
 * How the count becomes the total, in milliseconds at normal speed. Mult strikes Power and Power itself climbs.
 * An affinity strikes it a second time. The strike on the opponent, the sounds and the picture all keep this time.
 */
export interface Climb {
  /** When each multiplier lands, and how long the number then takes to reach its new value. */
  hits: { at: number; count: number }[];
  /** When an enormous total bursts, after it has closed. */
  surge?: number;
  /** When the total leaves for the opponent. */
  end: number;
}

const PLAIN: Climb = { hits: [{ at: 205, count: 420 }], end: 820 };
const AFFINITY: Climb = { hits: [{ at: 205, count: 250 }, { at: 475, count: 280 }], end: 980 };

/** How long the total stands when it doesn't move. */
export const STILL_MS = 340;

/** The played cards begin to turn over this long before the total leaves, so they close beneath it. */
export const FOLD_LEAD_MS = 340;

/** From here a total is enormous, and gets a moment more. It says how big the hand is, and never what it will do. */
const ENORMOUS = 100_000;

export function climbOf(elementalMult: number, total = 0): Climb {
  const climb = elementalMult === 1 ? PLAIN : AFFINITY;
  return total < ENORMOUS ? climb : { ...climb, surge: climb.end - 120, end: climb.end + 300 };
}

/** How big a total feels: 0 in the tens and 1 at ten thousand, then more slowly up to 1.5. */
export function reachOf(total: number) {
  const digits = Math.log10(Math.max(1, total));
  return digits <= 4 ? Math.max(0, (digits - 1.5) / 2.5) : Math.min(1.5, 1 + (digits - 4) * 0.3);
}

/** The share of its full time a small count takes. */
const BRISK = 0.55;

/**
 * How much of its full time a total gets, from the tens up to a thousand, where it has all of it. The climb and the
 * moment after the hit both keep it, so a weak hand is over quickly and a strong one stands out.
 */
export const tempoOf = (total: number) => BRISK + (1 - BRISK) * Math.min(1, reachOf(total) / reachOf(1000));

/** The hush before the last multiplier lands. A small total has next to none. */
export const hushOf = (total: number) => Math.round(170 * Math.min(1, reachOf(total)));

/** How large Power and Mult stand beside where they began. They keep the size they have reached until the hand is over. */
export const growthOf = (power: number, mult: number) => 1 + 0.75 * Math.min(1, reachOf(power * mult));

const TOP_NOTE = 8;

/**
 * Which note of the rising count a step rings. A long count spreads over the same notes instead of running out of them,
 * and the last multiplier (`climax`) is the only one to ring the top.
 */
export function noteOf(step: number, steps: number, climax: number) {
  if (step === climax) return steps <= TOP_NOTE ? Math.min(TOP_NOTE, step + 2) : TOP_NOTE;
  return steps <= TOP_NOTE ? step : Math.round((step * (TOP_NOTE - 1)) / (steps - 1));
}

/** Whether a step of the count is felt. A long count keeps its multipliers and every other step between them. */
export const isFelt = (step: number, steps: number, multiplies: boolean) => multiplies || steps <= TOP_NOTE || step % 2 === 0;

/** What the climbing number reads at a moment. `values` starts with Power, then has what each hit makes of it. */
export function climbValue({ hits }: Climb, values: number[], ms: number) {
  let shown = values[0]!;
  hits.forEach(({ at, count }, i) => {
    if (ms < at) return;
    const from = values[i]!;
    const t = Math.min(1, (ms - at) / count);
    shown = from + (values[i + 1]! - from) * (1 - (1 - t) ** 3);
  });
  return Math.round(shown);
}
