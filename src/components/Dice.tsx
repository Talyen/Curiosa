import { type CSSProperties, useLayoutEffect, useRef, useState } from 'react';
import { haptic } from '../haptics';
import { prefersReducedMotion } from '../motion';
import bare from '../assets/events/dice-table-bare.webp';
import faces from '../assets/events/dice-faces.webp';
import './dice.css';

/** How long the dice take to give their answer, at normal speed. Yours comes to rest first. */
const ROLL_MS = [1350, 1750] as const;
export const DICE_MS = 1950;

type Turn = readonly [Vec, Vec, Vec];
type Vec = readonly [number, number, number];
interface Side {
  /** Which of the painted faces it wears, counted along the strip. */
  wears: number;
  /** How it lies on the die: what is right, down and outward on it. */
  lies: Turn;
}
/** The faces the painting shows, as they lie on it, and the ones it hides, so that opposite sides make seven. */
const seen = (one: number, two: number, three: number): Record<number, Side> => ({
  [one]: { wears: 0, lies: [[0, 1, 0], [1, 0, 0], [0, 0, -1]] },
  [two]: { wears: 0, lies: [[1, 0, 0], [0, 0, 1], [0, -1, 0]] },
  [three]: { wears: 0, lies: [[0, 0, 1], [0, 1, 0], [-1, 0, 0]] },
  [7 - one]: { wears: 0, lies: [[1, 0, 0], [0, 1, 0], [0, 0, 1]] },
  [7 - two]: { wears: 0, lies: [[0, 0, 1], [1, 0, 0], [0, 1, 0]] },
  [7 - three]: { wears: 0, lies: [[0, 1, 0], [0, 0, 1], [1, 0, 0]] },
});
const dressed = (sides: Record<number, Side>, one: number) =>
  Object.entries(sides).map(([pips, side]) => ({ pips: Number(pips), lies: side.lies, wears: pips === '1' ? one : Number(pips) - 1 }));

/** Each die as it hangs in the painting: where, how large, how it is turned, and the axis it is thrown about. All measured from the picture. */
const DICE = [
  { x: 42.36, y: 32.64, size: 0.0955, held: [[-0.1227, -0.8178, -0.5622], [-0.6648, 0.4883, -0.5653], [0.7369, 0.3044, -0.6036]] as Turn, sides: dressed(seen(5, 3, 1), 0), turns: 3 },
  { x: 58.05, y: 24.47, size: 0.0929, held: [[-0.2847, -0.7926, -0.5392], [-0.5563, 0.5947, -0.5804], [0.7807, 0.1347, -0.6103]] as Turn, sides: dressed(seen(1, 2, 4), 6), turns: -3 },
] as const;

const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const by = (m: Turn, v: Vec): Vec => [m[0][0] * v[0] + m[1][0] * v[1] + m[2][0] * v[2], m[0][1] * v[0] + m[1][1] * v[1] + m[2][1] * v[2], m[0][2] * v[0] + m[1][2] * v[1] + m[2][2] * v[2]];
const matrix = (m: Turn, at: Vec = [0, 0, 0]) => `matrix3d(${m.map((v) => `${v.join()},0`).join()},${at.join()},1)`;
/** A turn of so many radians about an axis. */
function spun([x, y, z]: Vec, angle: number, v: Vec): Vec {
  const c = Math.cos(angle), s = Math.sin(angle), d = dot([x, y, z], v) * (1 - c);
  return [v[0] * c + (y * v[2] - z * v[1]) * s + x * d, v[1] * c + (z * v[0] - x * v[2]) * s + y * d, v[2] * c + (x * v[1] - y * v[0]) * s + z * d];
}
/** Turned a little from square on, so the face that counts is plain and it is still a cube. */
const SHOWN: Turn = [[0.94, 0.09, -0.33], [0, 0.965, 0.262], [0.342, -0.246, 0.907]];
/** Where the light falls from. */
const LIGHT: Vec = [0.18, -0.5, 0.847];
const shadeOf = (out: Vec) => Math.max(0, Math.min(0.62, 0.5 - 0.62 * dot(out, LIGHT)));

/** The one turn that takes a die from how it hangs to showing this face. */
function wayTo(held: Turn, lies: Turn) {
  // Where each of the die's own axes ends up, then the turn between the two.
  const ends = ([[1, 0, 0], [0, 1, 0], [0, 0, 1]] as Vec[]).map((axis) => by(SHOWN, [dot(axis, lies[0]), dot(axis, lies[1]), dot(axis, lies[2])]));
  const d = (row: 0 | 1 | 2, col: 0 | 1 | 2) => ends.reduce((sum, end, i) => sum + end[row] * held[i]![col], 0);
  const angle = Math.acos(Math.max(-1, Math.min(1, (d(0, 0) + d(1, 1) + d(2, 2) - 1) / 2)));
  const raw: Vec = [d(2, 1) - d(1, 2), d(0, 2) - d(2, 0), d(1, 0) - d(0, 1)];
  const long = Math.hypot(...raw) || 1;
  return { axis: [raw[0] / long, raw[1] / long, raw[2] / long] as Vec, angle };
}

/** Two numbers that agree with who won. The rules settle that with a coin's odds, so there is never a draw. */
function thrown(won: boolean): [number, number] {
  const low = 1 + Math.floor(Math.random() * 5);
  const high = low + 1 + Math.floor(Math.random() * (6 - low));
  return won ? [high, low] : [low, high];
}

/** The dice table, with its painted dice as real ones that turn where they hang. Yours is over the empty chair. */
export function Dice({ won, pace }: { won: boolean | null; pace: number }) {
  const [numbers] = useState(() => [thrown(false), thrown(true)] as const);
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (won === null || !root.current) return;
    const still = prefersReducedMotion();
    const running: Animation[] = [];
    const timers: number[] = [];
    root.current.querySelectorAll<HTMLElement>('.die').forEach((el, n) => {
      const die = DICE[n]!;
      const side = die.sides.find(({ pips }) => pips === numbers[won ? 1 : 0][n])!;
      const { axis, angle } = wayTo(die.held, side.lies);
      const whole = angle + die.turns * Math.PI * 2;
      const timing = { duration: still ? 0 : ROLL_MS[n]! * pace, easing: 'cubic-bezier(0.2, 0.62, 0.2, 1)' } as const;
      const turn = (part: number) => `rotate3d(${axis.join()}, ${whole * part}rad)`;
      running.push(el.querySelector('.die-spin')!.animate([{ transform: turn(0) }, { transform: turn(1) }], { ...timing, fill: 'forwards' }));
      // Each face is lit by where it points, all the way round. The die that lost goes dim as it stops.
      const lost = won === (n === 1) ? 0.34 : 0;
      el.querySelectorAll('.die-face > i').forEach((shade, i) => {
        const out = by(die.held, die.sides[i]!.lies[2]);
        running.push(shade.animate(Array.from({ length: 41 }, (_, k) => ({ opacity: Math.min(0.8, shadeOf(spun(axis, whole * k / 40, out)) + lost * Math.max(0, k - 36) / 4) })), { ...timing, fill: 'forwards' }));
      });
      if (!still) {
        running.push(el.animate([
          { transform: 'none', easing: 'cubic-bezier(0.2, 0.7, 0.4, 1)' },
          { transform: 'translateY(-26%) scale(1.34)', offset: 0.34, easing: 'cubic-bezier(0.5, 0, 0.7, 0.5)' },
          { transform: 'translateY(4%) scale(1.12)', offset: 0.8, easing: 'ease-out' },
          { transform: 'scale(1.16)' },
        ], { duration: ROLL_MS[n]! * pace, fill: 'forwards' }));
        timers.push(window.setTimeout(() => haptic.tick(true), ROLL_MS[n]! * 0.8 * pace));
      }
      if (!lost) running.push(el.querySelector('.die-glow')!.animate([{ opacity: 0.35 }, { opacity: 1 }], { duration: still ? 0 : 320 * pace, delay: still ? 0 : ROLL_MS[1] * pace, fill: 'forwards' }));
    });
    return () => { timers.forEach(clearTimeout); running.forEach((a) => a.cancel()); };
    // They are thrown once, at the speed they began at.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [won]);

  return (
    <div ref={root} className="dice-scene" style={{ '--faces': `url("${faces}")` } as CSSProperties}>
      <img className="card-illustration" src={bare} alt="" decoding="sync" draggable={false} />
      {DICE.map((die, n) => (
        <div key={n} className="die" style={{ left: `${die.x}%`, top: `${die.y}%`, '--edge': die.size } as CSSProperties}>
          <i className="die-glow" />
          <div className="die-spin"><div className="die-body" style={{ transform: matrix(die.held) }}>
            {die.sides.map(({ pips, lies, wears }) => (
              <span key={pips} className="die-face" style={{ transform: `${matrix(lies)} translateZ(calc(var(--size) / 2))`, '--wears': wears } as CSSProperties}>
                <b /><i style={{ opacity: shadeOf(by(die.held, lies[2])) }} />
              </span>
            ))}
          </div></div>
        </div>
      ))}
    </div>
  );
}
