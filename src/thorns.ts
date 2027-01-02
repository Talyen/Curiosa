import { prefersReducedMotion } from './motion';

type Point = [number, number, number]; // where it is, and which way it heads
interface Thorn { at: number; side: 1 | -1; size: number }
interface Stem { points: Point[]; wide: number; born: number; grown: number; thorns: Thorn[] }

const STEP = 0.008;
/** x, y and heading at the frame, length, how it bends first and then, and how tightly the tip curls. In frame heights. */
type Seed = [x: number, y: number, heading: number, length: number, bend: number, then: number, curl: number, born: number];

function grow([x, y, heading, length, bend, then, curl, born]: Seed, wide: number): Stem {
  const points: Point[] = [[x, y, heading]];
  const steps = Math.round(length / STEP);
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const turn = bend * (1 - t) + then * Math.min(1, t * 1.6) + curl * Math.max(0, (t - 0.62) / 0.38) ** 1.7 + Math.sin(t * 15 + born * 90) * 1.3;
    heading += turn * STEP;
    x += Math.cos(heading) * STEP;
    y += Math.sin(heading) * STEP;
    points.push([x, y, heading]);
  }
  const thorns: Thorn[] = [];
  let side: 1 | -1 = born * 100 % 2 < 1 ? 1 : -1;
  for (let at = 0.07; at < length * 0.86; at += 0.064 * (0.85 + 0.3 * ((at * 97) % 1))) {
    side = side === 1 ? -1 : 1;
    thorns.push({ at, side, size: 0.046 * (1 - 0.5 * (at / length)) * (0.85 + 0.3 * ((at * 53) % 1)) });
  }
  return { points, wide, born, grown: 0.42, thorns };
}

function plant(w: number, reach: number): Stem[] {
  const seeds: Seed[] = [
    [-0.02, 0.62, 0.95, 0.72, -1.4, -1.2, -24, 0],
    [w + 0.02, 0.40, -2.15, 0.62, -1.3, -1.2, -24, 0.03],
    [0.30 * w, 1.03, -2.3, 0.66, 1.0, 1.9, 19, 0.08],
    [0.70 * w, -0.03, 0.85, 0.62, 1.0, 1.9, 19, 0.10],
    [w + 0.02, 0.97, -2.75, 0.62, 0.2, 0.9, 18, 0.05],
    [-0.02, 0.05, 0.38, 0.56, 0.2, 0.9, 18, 0.12],
  ];
  return seeds.map((s, i) => grow([s[0], s[1], s[2], s[3] * reach, s[4], s[5], s[6], s[7]], [0.031, 0.030, 0.021, 0.020, 0.024, 0.021][i]!));
}

const clamp = (t: number) => Math.min(1, Math.max(0, t));
const ease = (t: number) => 1 - (1 - t) ** 2.6;
const INK = '#0d1512';

/**
 * A hand of Nature: thorned stems creep in along the frame, curl, and draw back the way they came. The middle stays
 * clear for the face and the number. A light hit reaches less far.
 */
export function creep(host: HTMLElement, { picture, bite, pace }: { picture: HTMLImageElement | null; bite: number; pace: number }): void {
  if (prefersReducedMotion()) return;
  const [w, h] = [host.offsetWidth, host.offsetHeight];
  if (!h) return;
  const sharp = Math.min(2, window.devicePixelRatio || 1);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * sharp);
  canvas.height = Math.round(h * sharp);
  const ctx = canvas.getContext('2d')!;
  const u = canvas.height;
  const stems = plant(w / h, 0.55 + 0.45 * bite);
  const air = document.createElement('canvas');
  air.width = 8; air.height = 6;
  const lit = picture?.complete && picture.naturalWidth > 0;
  if (lit) air.getContext('2d')!.drawImage(picture, 0, 0, 8, 6);
  const began = performance.now();
  host.replaceChildren(canvas);

  /** The stem from its root to `run`, between two offsets across its width. */
  const ribbon = (s: Stem, run: number, from: number, to: number, color: string, dx = 0, dy = 0) => {
    const last = Math.min(s.points.length - 1, Math.ceil(run / STEP));
    if (last < 2) return;
    const length = (s.points.length - 1) * STEP;
    const half = (i: number) => s.wide / 2 * (1 - 0.5 * (i * STEP / length)) * Math.min(1, ((run - i * STEP) / 0.15 + 0.02)) ** 0.7;
    const side = (i: number, k: number) => {
      const [x, y, a] = s.points[i]!;
      const r = Math.max(0, half(i) || 0) * k;
      return [(x + dx - Math.sin(a) * r) * u, (y + dy + Math.cos(a) * r) * u] as const;
    };
    ctx.beginPath();
    for (let i = 0; i <= last; i += 2) ctx.lineTo(...side(i, from));
    for (let i = last; i >= 0; i -= 2) ctx.lineTo(...side(i, to));
    ctx.fillStyle = color;
    ctx.fill();
  };
  const thorn = (s: Stem, p: Thorn, run: number, shadow: boolean) => {
    const out = ease(clamp((run - p.at) / 0.11));
    if (out <= 0) return;
    const [x, y, a] = s.points[Math.round(p.at / STEP)]!;
    const off = s.wide * 0.3 * p.side;
    ctx.save();
    ctx.translate((x - Math.sin(a) * off + (shadow ? 0.005 : 0)) * u, (y + Math.cos(a) * off + (shadow ? 0.011 : 0)) * u);
    ctx.rotate(a);
    const k = p.size * u * out;
    ctx.scale(k, k * p.side);
    // Hooked back toward the root, with one lit face.
    const hook = (color: string) => { ctx.beginPath(); ctx.moveTo(-0.34, 0); ctx.quadraticCurveTo(-0.22, 0.5, -0.5, 1); ctx.quadraticCurveTo(0.22, 0.62, 0.36, 0); ctx.closePath(); ctx.fillStyle = color; ctx.fill(); };
    if (shadow) hook('rgb(4 10 10 / 0.5)');
    else {
      ctx.strokeStyle = INK; ctx.lineWidth = 0.2; ctx.lineJoin = 'round';
      hook('#6d3b35'); ctx.stroke(); hook('#7d4439');
      ctx.beginPath(); ctx.moveTo(-0.34, 0); ctx.quadraticCurveTo(-0.22, 0.5, -0.5, 1); ctx.quadraticCurveTo(0.0, 0.5, 0.02, 0); ctx.closePath(); ctx.fillStyle = '#c58a68'; ctx.fill();
    }
    ctx.restore();
  };
  const draw = () => {
    const t = (performance.now() - began) / (1300 * pace);
    if (t >= 1 || !host.isConnected) return canvas.remove();
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const runs = stems.map((s) => {
      const length = (s.points.length - 1) * STEP;
      const back = clamp((t - 0.64 - s.born * 0.5) / 0.30);
      return length * ease(clamp((t - s.born) / s.grown)) * (1 - back * back * (3 - 2 * back));
    });
    stems.forEach((s, i) => { ribbon(s, runs[i]!, -1.2, 1.2, 'rgb(4 10 10 / 0.5)', 0.005, 0.011); s.thorns.forEach((p) => thorn(s, p, runs[i]!, true)); });
    stems.forEach((s, i) => {
      s.thorns.forEach((p) => thorn(s, p, runs[i]!, false));
      ribbon(s, runs[i]!, -1.34, 1.34, INK);
      ribbon(s, runs[i]!, -0.95, 0.95, '#46583c');
      ribbon(s, runs[i]!, -0.95, -0.1, '#8c9666');
    });
    if (lit) {
      // The scene's own light falls on them.
      ctx.globalCompositeOperation = 'source-atop';
      ctx.globalAlpha = 0.22;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(air, 0, 0, canvas.width, canvas.height);
    }
    requestAnimationFrame(draw);
  };
  draw();
}
