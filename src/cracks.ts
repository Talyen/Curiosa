import { prefersReducedMotion, released } from './motion';
import { scatter } from './sparks';

/** Where the blow landed, as a share of the card. The cracks run out from it. */
const STRUCK = [0.47, 0.54] as const;
/** When the card gives way after the blow, in milliseconds at normal speed. A boss holds together longer. */
export const breaksAt = (boss: boolean) => (boss ? 560 : 340);

type Point = [number, number];
interface Edge { line: Point[]; reach: number }

/** What is left of a shape on the near side of the line halfway between two points. */
function nearer(shape: Point[], [ax, ay]: Point, [bx, by]: Point): Point[] {
  const [nx, ny] = [bx - ax, by - ay];
  const limit = (bx * bx + by * by - ax * ax - ay * ay) / 2;
  const kept: Point[] = [];
  shape.forEach((p, i) => {
    const q = shape[(i + 1) % shape.length]!;
    const [dp, dq] = [p[0] * nx + p[1] * ny - limit, q[0] * nx + q[1] * ny - limit];
    if (dp <= 0) kept.push(p);
    if (dp * dq < 0) kept.push([p[0] + ((q[0] - p[0]) * dp) / (dp - dq), p[1] + ((q[1] - p[1]) * dp) / (dp - dq)]);
  });
  return kept;
}

/** Where the card would part: into splinters where it was struck, and slabs toward the frame. */
function cracksOf(width: number, height: number, rings: number[], random: () => number) {
  const center: Point = [width * STRUCK[0], height * STRUCK[1]];
  const seeds = rings.flatMap((count, ring) => Array.from({ length: count }, (_, i): Point => {
    const angle = ((i + 0.5 * ring + 0.7 * random()) / count) * 2 * Math.PI;
    const out = [0.1, 0.36, 0.78][ring]! * (0.82 + 0.4 * random());
    return [center[0] + Math.cos(angle) * out * width * 0.56, center[1] + Math.sin(angle) * out * height * 0.56];
  }));
  const frame: Point[] = [[0, 0], [width, 0], [width, height], [0, height]];
  const onFrame = ([x, y]: Point, [u, v]: Point) =>
    (x < 0.1 && u < 0.1) || (y < 0.1 && v < 0.1) || (x > width - 0.1 && u > width - 0.1) || (y > height - 0.1 && v > height - 0.1);
  const cracks = new Map<string, Edge>();
  const name = ([x, y]: Point) => `${Math.round(x)},${Math.round(y)}`;
  /** Two pieces share a crack, which is drawn once. */
  const crack = (a: Point, b: Point): void => {
    if (onFrame(a, b)) return;
    const [from, to] = [name(a), name(b)];
    const turned = from > to;
    const key = turned ? `${to} ${from}` : `${from} ${to}`;
    if (cracks.has(key)) return;
    const [p, q] = turned ? [b, a] : [a, b];
    const [dx, dy] = [q[0] - p[0], q[1] - p[1]];
    const bends = Math.hypot(dx, dy) > width * 0.08 ? [0.3, 0.68] : [0.5];
    const line = [p, ...bends.map((t): Point => {
      const off = (random() - 0.5) * 0.17;
      return [p[0] + dx * t - dy * off, p[1] + dy * t + dx * off];
    }), q];
    cracks.set(key, { line, reach: Math.hypot(((p[0] + q[0]) / 2 - center[0]) / width, ((p[1] + q[1]) / 2 - center[1]) / height) });
  };
  for (const seed of seeds) {
    const cell = seeds.reduce((shape, other) => (other === seed ? shape : nearer(shape, seed, other)), frame);
    cell.forEach((p, i) => crack(p, cell[(i + 1) % cell.length]!));
  }
  return [...cracks.values()].sort((a, b) => a.reach - b.reach);
}

const line = (points: Point[]) => `M${points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}`;

/** Cracks run outward in steps, wide where the blow fell and fine at the frame, with light behind them. */
function drawCracks(cracks: Edge[], width: number, height: number, size: number) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  const steps = 5;
  const groups = Array.from({ length: steps }, (_, step) => {
    const d = cracks.slice(Math.floor((step * cracks.length) / steps), Math.floor(((step + 1) * cracks.length) / steps)).map((c) => line(c.line)).join('');
    const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    const wide = (3.4 - step * 0.55) * size;
    for (const [kind, w] of [['glow', wide * 4], ['gap', wide * 1.9], ['hot', wide * 0.8]] as const) {
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', d);
      path.setAttribute('class', `crack-${kind}`);
      path.style.strokeWidth = `${w.toFixed(2)}`;
      group.append(path);
    }
    svg.append(group);
    return group;
  });
  return { svg, groups };
}

/**
 * How far past the end of a stage a blow went, up to 1. The picture cracks where it will break in the end, from the point
 * struck outward, and keeps the cracks once their light has gone. The cracks are only seen. What carries over is in the health bar.
 */
export function crackAhead(host: HTMLElement, { art, over, pace }: { art: string; over: number; pace: number }): void {
  const [width, height] = [host.offsetWidth, host.offsetHeight];
  if (!width || over <= 0) return;
  const cracks = cracksOf(width, height, [5, 9, 11], scatter(art.length + 17));
  const { svg, groups } = drawCracks(cracks, width, height, width / 1100);
  // The last ones reach the frame, and are left for the blow that ends it.
  const shown = groups.slice(0, Math.min(4, 1 + Math.floor(over * 3.5)));
  svg.replaceChildren(...shown);
  host.replaceChildren(svg);
  if (prefersReducedMotion()) return;
  shown.forEach((group, i) => {
    released(group.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 40 * pace, delay: (60 + 45 * i) * pace, fill: 'backwards' }));
    for (const lit of group.querySelectorAll('.crack-hot, .crack-glow')) {
      released(lit.animate([{ opacity: 0.95, easing: 'ease-in' }, { opacity: 0 }], { duration: 900 * pace, delay: (60 + 45 * i) * pace, fill: 'backwards' }));
    }
  });
}
