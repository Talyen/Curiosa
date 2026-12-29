/**
 * How the count becomes the total, in milliseconds at normal speed. Mult strikes Power and Power itself climbs.
 * An affinity strikes it a second time. The strike on the opponent, the sounds and the picture all keep this time.
 */
export interface Climb {
  /** When each multiplier lands, and how long the number then takes to reach its new value. */
  hits: { at: number; count: number }[];
  /** When the total leaves for the opponent. */
  end: number;
}

const PLAIN: Climb = { hits: [{ at: 205, count: 420 }], end: 820 };
const AFFINITY: Climb = { hits: [{ at: 205, count: 250 }, { at: 475, count: 280 }], end: 980 };

/** How long the total stands when it doesn't move. */
export const STILL_MS = 340;

/** The played cards begin to turn over this long before the total leaves, so they close beneath it. */
export const FOLD_LEAD_MS = 340;

export const climbOf = (elementalMult: number) => (elementalMult === 1 ? PLAIN : AFFINITY);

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
