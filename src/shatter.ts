import { prefersReducedMotion, released } from './motion';
import { scatter } from './sparks';

const STEPS = 16;
/** Where the blow landed, as a share of the card. The cracks run out from it. */
const STRUCK = [0.47, 0.54] as const;
/** The way the room's light falls, from the upper left. */
const LIGHT = [-0.5, -0.86] as const;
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

/** The card as pieces that fit together: splinters where it was struck, and slabs toward the frame. */
function pieces(width: number, height: number, rings: number[], random: () => number) {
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
  /** Two pieces share a crack, so both are given the same uneven line. */
  const crack = (a: Point, b: Point): Point[] => {
    if (onFrame(a, b)) return [a];
    const [from, to] = [name(a), name(b)];
    const turned = from > to;
    const key = turned ? `${to} ${from}` : `${from} ${to}`;
    let edge = cracks.get(key);
    if (!edge) {
      const [p, q] = turned ? [b, a] : [a, b];
      const [dx, dy] = [q[0] - p[0], q[1] - p[1]];
      const bends = Math.hypot(dx, dy) > width * 0.08 ? [0.3, 0.68] : [0.5];
      const line = [p, ...bends.map((t): Point => {
        const off = (random() - 0.5) * 0.17;
        return [p[0] + dx * t - dy * off, p[1] + dy * t + dx * off];
      }), q];
      edge = { line, reach: Math.hypot(((p[0] + q[0]) / 2 - center[0]) / width, ((p[1] + q[1]) / 2 - center[1]) / height) };
      cracks.set(key, edge);
    }
    return (turned ? [...edge.line].reverse() : edge.line).slice(0, -1);
  };
  const shapes = seeds.map((seed) => {
    const cell = seeds.reduce((shape, other) => (other === seed ? shape : nearer(shape, seed, other)), frame);
    return cell.flatMap((p, i) => crack(p, cell[(i + 1) % cell.length]!));
  }).filter((shape) => shape.length > 2);
  return { center, shapes, cracks: [...cracks.values()].sort((a, b) => a.reach - b.reach) };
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
  const { cracks } = pieces(width, height, [5, 9, 11], scatter(art.length + 17));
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

/** One piece as a solid thing: its broken side, its share of the painting, and an edge that takes the light. */
function paintPiece(canvas: HTMLCanvasElement, art: HTMLImageElement, shape: Point[], paint: DOMRectReadOnly, center: Point, look: { left: number; top: number; scale: number; thick: number; tilt: number; hot: string; side: string }) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const { left, top, scale, thick, tilt, hot, side } = look;
  ctx.setTransform(scale, 0, 0, scale, -left * scale, -top * scale);
  const outline = new Path2D(`${line(shape)}Z`);
  ctx.fillStyle = side;
  for (let depth = thick; depth > 0; depth -= 0.6) {
    ctx.save();
    ctx.translate(depth * 0.45, depth);
    ctx.fill(outline);
    ctx.restore();
  }
  ctx.save();
  ctx.clip(outline);
  // The painting fills its window as the card shows it.
  const cover = Math.max(paint.width / art.naturalWidth, paint.height / art.naturalHeight);
  const [w, h] = [art.naturalWidth * cover, art.naturalHeight * cover];
  ctx.fillStyle = side;
  ctx.fill(outline);
  ctx.save();
  ctx.beginPath();
  ctx.rect(paint.x, paint.y, paint.width, paint.height);
  ctx.clip();
  ctx.drawImage(art, paint.x + (paint.width - w) / 2, paint.y + (paint.height - h) / 2, w, h);
  ctx.restore();
  // Each lies at its own angle to the room.
  ctx.fillStyle = tilt > 0 ? `rgb(255 255 255 / ${tilt * 0.16})` : `rgb(0 0 0 / ${-tilt * 0.34})`;
  ctx.fill(outline);
  // The light it broke from still falls across it.
  const near = ctx.createRadialGradient(center[0], center[1], 0, center[0], center[1], paint.width * 0.42);
  near.addColorStop(0, hot);
  near.addColorStop(1, 'transparent');
  ctx.globalCompositeOperation = 'screen';
  ctx.globalAlpha = 0.6;
  ctx.fillStyle = near;
  ctx.fill(outline);
  ctx.globalCompositeOperation = 'source-over';
  // The edge is cut at a slant: bright where it faces the light, dark where it turns away.
  const area = shape.reduce((sum, [x, y], i) => sum + x * shape[(i + 1) % shape.length]![1] - shape[(i + 1) % shape.length]![0] * y, 0);
  shape.forEach(([x, y], i) => {
    const [u, v] = shape[(i + 1) % shape.length]!;
    const length = Math.hypot(u - x, v - y) || 1;
    const facing = (((v - y) * LIGHT[0] - (u - x) * LIGHT[1]) / length) * Math.sign(area);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(u, v);
    ctx.globalAlpha = 0.16 + 0.74 * Math.abs(facing);
    ctx.strokeStyle = facing > 0 ? 'rgb(255 250 236)' : 'rgb(0 0 0)';
    ctx.lineWidth = facing > 0 ? thick * 0.55 : thick * 0.8;
    ctx.stroke();
  });
  ctx.restore();
}

/**
 * A finishing blow breaks the opponent's card. Cracks run out from where it was struck, light swells behind them, and
 * the painting bursts into solid pieces. They slow as if the air were thick, turn in the light, then drop away. The card
 * itself is hidden as its pieces take its place, in responsive.css.
 */
export function shatter(host: HTMLElement, { art, picture, boss, over, pace }: { art: string; picture: Element | null; boss: boolean; over: number; pace: number }): void {
  if (prefersReducedMotion()) return;
  const [width, height] = [host.offsetWidth, host.offsetHeight];
  const card = host.getBoundingClientRect();
  if (!width || !card.width) return;
  const seen = picture?.getBoundingClientRect() ?? card;
  const by = width / card.width;
  const paint = new DOMRectReadOnly((seen.left - card.left) * by, (seen.top - card.top) * by, seen.width * by, seen.height * by);
  // The same break for the same opponent, so it can be checked frame by frame.
  const random = scatter(art.length + (boss ? 41 : 17));
  const { center, shapes, cracks } = pieces(width, height, boss ? [6, 11, 15] : [5, 9, 11], random);
  const gives = breaksAt(boss) * pace;
  const size = width / 480;
  const thick = 5 * Math.max(0.7, size);
  const [hot, side] = [getComputedStyle(host).color, '#17130f'];

  const { svg, groups } = drawCracks(cracks, width, height, size);
  groups.forEach((group, i) => group.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 40 * pace, delay: gives * (0.06 + 0.13 * i), fill: 'both' }));
  const owned: Element[] = [svg];
  const make = (name: string) => {
    const el = document.createElement('i');
    el.className = name;
    host.append(el);
    owned.push(el);
    return el;
  };
  const light = make('shatter-light');
  host.append(svg);
  const showing: Animation[] = [
    svg.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 90 * pace, delay: gives, fill: 'forwards' }),
    // It gathers behind the cracks before anything moves.
    released(light.animate(
      [{ opacity: 0, transform: 'scale(0.25)', easing: 'ease-in' }, { opacity: 0.5, transform: 'scale(0.5)', offset: 0.3, easing: 'ease-out' }, { opacity: 1, transform: 'scale(0.85)', offset: 0.4, easing: 'ease-out' }, { opacity: 0, transform: 'scale(1.35)' }],
      { duration: gives / 0.36, easing: 'linear' }
    )),
  ];

  const scale = Math.min(2, window.devicePixelRatio || 1);
  const pad = Math.ceil(thick * 1.6);
  const toPaint: (() => void)[] = [];
  const image = new Image();
  image.src = art;
  shapes.forEach((shape) => {
    const [xs, ys] = [shape.map(([x]) => x), shape.map(([, y]) => y)];
    const [left, top] = [Math.min(...xs) - pad, Math.min(...ys) - pad];
    const [wide, tall] = [Math.max(...xs) + pad - left, Math.max(...ys) + pad - top];
    const piece = make('shatter-piece');
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(wide * scale);
    canvas.height = Math.ceil(tall * scale);
    Object.assign(piece.style, { left: `${left}px`, top: `${top}px`, width: `${wide}px`, height: `${tall}px` });
    const glance = document.createElement('i');
    glance.style.clipPath = `polygon(${shape.map(([x, y]) => `${(x - left).toFixed(1)}px ${(y - top).toFixed(1)}px`).join(',')})`;
    piece.append(canvas, glance);
    const tilt = random() * 2 - 1;
    toPaint.push(() => paintPiece(canvas, image, shape, paint, center, { left, top, scale, thick, tilt, hot, side }));

    const [mx, my] = [xs.reduce((a, b) => a + b) / xs.length - center[0], ys.reduce((a, b) => a + b) / ys.length - center[1]];
    const far = Math.hypot(mx, my) || 1;
    // The farther out, the faster it goes, so the picture opens up evenly and never leaves a hole. Splinters also spray.
    const small = 1 - Math.min(1, (wide * tall) / (width * height * 0.09));
    const drag = 4.6;
    const open = (3.4 + 1.5 * random()) * (1 + 0.4 * over);
    const spray = (120 + 420 * random()) * small * size;
    const [vx, vy] = [mx * open + (mx / far) * spray, my * open + (my / far) * spray - (90 + 150 * random()) * size];
    const life = (boss ? 1.5 : 0.92) * (0.82 + 0.18 * random());
    const rise = 0.12 + (0.5 * random() + 0.35 * small) * (random() > 0.35 ? 1 : -0.4);
    const [spin, tip] = [(random() - 0.5) * (70 + 220 * small), (60 + 150 * random()) * (random() > 0.5 ? 1 : -1)];
    const [ax, ay] = [-(my / far), mx / far];
    const frames = Array.from({ length: STEPS }, (_, i): Keyframe => {
      const share = i / (STEPS - 1);
      const t = life * share;
      const out = (1 - Math.exp(-drag * t)) / drag;
      const turned = out * 2.2 + t * 0.35;
      const drop = 1500 * size * Math.max(0, t - life * 0.24) ** 2 * 0.72;
      return {
        transform: `perspective(${Math.round(900 * size + 300)}px) translate(${(vx * out).toFixed(1)}px, ${(vy * out + drop).toFixed(1)}px) scale(${(1 + rise * out * 3).toFixed(3)}) rotate3d(${ax.toFixed(2)}, ${ay.toFixed(2)}, 0, ${(tip * turned).toFixed(1)}deg) rotate(${(spin * turned).toFixed(1)}deg)`,
        opacity: Math.min(1, (1 - share) * 3),
      };
    });
    showing.push(piece.animate(frames, { duration: life * 1000 * pace, delay: gives, easing: 'linear', fill: 'forwards' }));
    // It flashes as its face turns through the light.
    const when = 0.16 + 0.34 * random();
    showing.push(released(glance.animate(
      [{ opacity: 0.22 * (1 - Math.min(1, far / (width * 0.6))) }, { opacity: 0, offset: 0.1 }, { opacity: 0, offset: when }, { opacity: 0.3 + 0.35 * random(), offset: when + 0.07 }, { opacity: 0, offset: when + 0.2 }, { opacity: 0 }],
      { duration: life * 1000 * pace, delay: gives, easing: 'linear' }
    )));
  });

  // Fine dust hangs in the light after the pieces have gone.
  for (let i = 0; i < (boss ? 34 : 20); i++) {
    const mote = make('shatter-mote');
    const angle = random() * 2 * Math.PI;
    const reach = (0.18 + 0.5 * random()) * width;
    const across = (1.5 + 3.5 * random() ** 2) * Math.max(0.8, size);
    Object.assign(mote.style, { left: `${center[0]}px`, top: `${center[1]}px`, width: `${across}px`, height: `${across}px` });
    const [x, y] = [Math.cos(angle) * reach, Math.sin(angle) * reach * 0.75];
    showing.push(released(mote.animate(
      [
        { opacity: 0, transform: 'translate(0px, 0px)', easing: 'cubic-bezier(0.1, 0.8, 0.3, 1)' },
        { opacity: 0.95, transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`, offset: 0.4, easing: 'ease-in-out' },
        { opacity: 0, transform: `translate(${(x * 1.08).toFixed(1)}px, ${(y - (14 + 34 * random()) * size).toFixed(1)}px)` },
      ],
      { duration: (boss ? 1700 : 980) * (0.7 + 0.3 * random()) * pace, delay: gives, easing: 'linear' }
    )));
  }

  // The pieces are painted a few at a time while the card still holds.
  const paintSome = () => {
    if (!host.isConnected) return;
    toPaint.splice(0, 5).forEach((paintOne) => paintOne());
    if (toPaint.length && host.isConnected) requestAnimationFrame(paintSome);
  };
  image.decode().then(paintSome, () => {});
  void Promise.allSettled(showing.map((a) => a.finished)).then(() => {
    owned.forEach((el) => el.remove());
  });
}
