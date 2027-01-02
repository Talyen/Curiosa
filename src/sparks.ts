import type { ElementType } from './game/types';
import { prefersReducedMotion } from './motion';

/** The share of an opponent's health a hit has to take before anything flies off. */
const FELT = 0.18;
const STEPS = 9;

/** How the pieces of each element leave: how fast gravity takes them (up is negative), how far they sway, and how much they turn. Thorns already hold the frame, so few leaves fly. */
const DEBRIS: Record<ElementType | 'none', { fall: number; sway: number; turn: number; life: number; few?: number }> = {
  fire: { fall: -150, sway: 16, turn: 40, life: 900 },
  frost: { fall: 420, sway: 0, turn: 420, life: 700 },
  nature: { fall: 130, sway: 26, turn: 300, life: 1000, few: 0.35 },
  arcane: { fall: -20, sway: 8, turn: 90, life: 850 },
  none: { fall: 260, sway: 4, turn: 200, life: 700 },
};

/** The same scatter for the same hit, so it never looks different on a replay. */
export function scatter(seed: number) {
  let s = (seed * 48271 + 11) % 2147483647;
  return () => (s = (s * 48271) % 2147483647) / 2147483647;
}

/**
 * What a hit throws off the opponent. Streaks leave white-hot, slow in the air and arc down as they cool, and pieces of
 * the element that struck hang behind them: embers, ice, leaves or stars. `weight` is the share of health it took,
 * and `held` is how long a heavy blow hangs before anything but the rays moves.
 */
export function throwSparks(host: HTMLElement, { weight, element, final, pace, held = 0 }: { weight: number; element: ElementType | null; final: boolean; pace: number; held?: number }): void {
  const power = final ? Math.max(0.6, weight) : weight;
  if (power < FELT || prefersReducedMotion()) return;
  const { width, height } = host.getBoundingClientRect();
  const size = Math.min(1.15, Math.max(0.6, width / 460));
  const random = scatter(Math.round(weight * 1000) + 7 + 97 * (element?.length ?? 0) + (element?.charCodeAt(0) ?? 0));
  const between = (low: number, high: number) => low + (high - low) * random();

  const fling = (className: string, frames: Keyframe[], duration: number, delay = 0) => {
    const el = document.createElement('i');
    el.className = className;
    host.append(el);
    const trip = el.animate(frames, { duration: duration * pace, delay: delay * pace, easing: 'linear', fill: 'both' });
    trip.onfinish = trip.oncancel = () => el.remove();
  };

  // Rays flash out of the point it struck.
  const rays = Math.round(4 + 4 * power);
  for (let i = 0; i < rays; i++) {
    const turn = (i / rays) * 360 + between(-14, 14);
    const long = between(0.55, 1) * (0.75 + 0.5 * power) * size;
    fling('hit-ray', [
      { transform: `rotate(${turn}deg) scale(0.15, 1)`, opacity: 0.95 },
      { transform: `rotate(${turn}deg) scale(${long}, 0.8)`, opacity: 0.9, offset: 0.35, easing: 'ease-out' },
      { transform: `rotate(${turn}deg) scale(${long * 1.12}, 0)`, opacity: 0 },
    ], 210 + 90 * power);
  }

  const streaks = Math.round(12 + 26 * power);
  for (let i = 0; i < streaks; i++) {
    // The blow comes from below, so more of them go up. Most are short and quick, and a few go far.
    const angle = -Math.PI / 2 + (random() + random() - 1) * Math.PI * 1.15;
    const speed = (between(0.35, 1) ** 1.6 * 1500 + 420) * (0.6 + 0.6 * power) * size;
    const life = between(0.36, 0.78);
    const drag = 4.2;
    const thick = between(0.6, 1.5);
    const start = between(0.2, 0.5);
    const frames = Array.from({ length: STEPS }, (_, n): Keyframe => {
      const t = (n / (STEPS - 1)) * life;
      const slowed = Math.exp(-drag * t);
      const gone = (speed * (1 - slowed)) / drag;
      const x = Math.cos(angle) * (width * start + gone);
      const y = Math.sin(angle) * (height * start + gone) + 620 * t * t;
      const [vx, vy] = [Math.cos(angle) * speed * slowed, Math.sin(angle) * speed * slowed + 1240 * t];
      const fast = Math.min(1, Math.hypot(vx, vy) / 1300);
      const left = 1 - n / (STEPS - 1);
      return {
        transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${Math.atan2(vy, vx).toFixed(3)}rad) scale(${(0.12 + fast * 1.1).toFixed(3)}, ${(thick * (0.35 + 0.65 * left)).toFixed(3)})`,
        opacity: Math.min(1, left * 2.2),
      };
    });
    fling('hit-streak', frames, life * 1000, held + between(0, 25));
  }

  const { fall, sway, turn, life: hangs, few = 1 } = DEBRIS[element ?? 'none'];
  const pieces = Math.round((8 + 18 * power) * few);
  for (let i = 0; i < pieces; i++) {
    const angle = -Math.PI / 2 + (random() + random() - 1) * Math.PI * 1.3;
    const speed = between(220, 900) * (0.65 + 0.5 * power) * size;
    const life = (hangs / 1000) * between(0.65, 1.1);
    const big = (0.65 + random() ** 2 * 1.35) * size * (few < 1 ? 0.7 : 1);
    const start = between(0.25, 0.5);
    const [spin, phase] = [between(-1, 1) * turn, random() * 6];
    const frames = Array.from({ length: STEPS }, (_, n): Keyframe => {
      const t = (n / (STEPS - 1)) * life;
      const gone = (speed * (1 - Math.exp(-3.4 * t))) / 3.4;
      const left = 1 - n / (STEPS - 1);
      const x = Math.cos(angle) * (width * start + gone) + Math.sin(phase + t * 7) * sway * t;
      const y = Math.sin(angle) * (height * start + gone) + fall * t * t;
      // Stars twinkle and embers gutter. The rest only shrink.
      const lit = element === 'arcane' || element === 'fire' ? 0.7 + 0.3 * Math.sin(phase + n * 2.1) : 1;
      return {
        transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${(phase * 57 + spin * t).toFixed(1)}deg) scale(${(big * lit * (0.35 + 0.65 * Math.sqrt(left))).toFixed(3)})`,
        opacity: Math.min(1, left * 1.8),
      };
    });
    fling('hit-piece', frames, life * 1000, held + between(0, 60));
  }
}
