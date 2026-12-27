// Audits artwork in src/assets/ against Curiosa's Dec 16-17 Golden Anchors
// (fire-6, nature-6, lone-wolf, elemental-chalice, pyre-heart) to catch style drift:
//   - faceted / busy upper skies (high edge density in top 30%)
//   - black-ink comic / RPG outlines (near-black pixels on strong edges)
//   - diorama clutter (high overall edge density)
//   - palette sprawl (high hue entropy across saturated pixels)
//
// Usage:
//   npm run audit:art                              audit all curios & endings
//   npm run audit:art -- --all                     audit every category
//   npm run audit:art -- src/assets/curios/foo.webp   check specific file(s)
//   npm run audit:art -- --board                   also write review/art-board.html

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const ASSETS = path.join(ROOT, 'src/assets');

const ANCHORS = [
  'src/assets/cards/fire-6.webp',
  'src/assets/cards/nature-6.webp',
  'src/assets/curios/lone-wolf.webp',
  'src/assets/curios/elemental-chalice.webp',
  'src/assets/curios/pyre-heart.webp',
];

const rawArgs = process.argv.slice(2);
const flags = new Set(rawArgs.filter((a) => a.startsWith('--')));
const explicit = rawArgs.filter((a) => !a.startsWith('--'));
const includeAll = flags.has('--all');
const writeBoard = flags.has('--board');

function listWebps(dir) {
  const full = path.join(ASSETS, dir);
  if (!fs.existsSync(full)) return [];
  return fs
    .readdirSync(full)
    .filter((f) => f.endsWith('.webp'))
    .sort()
    .map((f) => path.join('src/assets', dir, f));
}

const targets = explicit.length
  ? explicit.map((p) => (path.isAbsolute(p) ? path.relative(ROOT, p) : p))
  : includeAll
    ? ['curios', 'cards', 'endings', 'enemies', 'reagents', 'tomes', 'omens', 'events'].flatMap(listWebps)
    : ['curios', 'endings'].flatMap(listWebps);

const allFiles = [...new Set([...ANCHORS, ...targets])];

const PY = `
import json, math, sys
from PIL import Image

def analyze(path):
    img = Image.open(path).convert('RGB')
    w = 200
    h = max(1, round(img.height * w / img.width))
    img = img.resize((w, h), Image.Resampling.BILINEAR)
    px = img.load()
    lum = [[0.299*px[x,y][0] + 0.587*px[x,y][1] + 0.114*px[x,y][2] for x in range(w)] for y in range(h)]

    sky_h = max(2, int(h * 0.30))
    sky_grad = 0.0
    sky_n = 0
    total_grad = 0.0
    total_n = 0
    strong_edges = 0
    dark_edges = 0
    hue_bins = [0] * 12
    sat_n = 0

    for y in range(1, h - 1):
        row = lum[y]
        up = lum[y - 1]
        dn = lum[y + 1]
        for x in range(1, w - 1):
            gx = abs(row[x + 1] - row[x - 1])
            gy = abs(dn[x] - up[x])
            g = (gx + gy) * 0.5
            total_grad += g
            total_n += 1
            if y < sky_h:
                sky_grad += g
                sky_n += 1
            if g > 28:
                strong_edges += 1
                if row[x] < 46:
                    dark_edges += 1
            r, gr, b = px[x, y]
            mx = max(r, gr, b)
            mn = min(r, gr, b)
            d = mx - mn
            if mx > 35 and d > 35:
                if mx == r:
                    hue = ((gr - b) / d) % 6
                elif mx == gr:
                    hue = (b - r) / d + 2
                else:
                    hue = (r - gr) / d + 4
                hue_bins[int(hue * 2) % 12] += 1
                sat_n += 1

    entropy = 0.0
    if sat_n > 0:
        for c in hue_bins:
            if c > 0:
                p = c / sat_n
                entropy -= p * math.log2(p)

    return {
        'sky': round(sky_grad / max(1, sky_n), 2),
        'busy': round(total_grad / max(1, total_n), 2),
        'ink': round((dark_edges / max(1, strong_edges)) * 100, 1),
        'hues': round(entropy, 2),
    }

out = {}
for rel in sys.argv[1:]:
    try:
        out[rel] = analyze(rel)
    except Exception as e:
        out[rel] = {'error': str(e)}
print(json.dumps(out))
`;

const raw = execFileSync('python3', ['-c', PY, ...allFiles], { cwd: ROOT, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
const stats = JSON.parse(raw);

// Compute Golden Anchor baseline (max across the 5 canonical Dec 16-17 references).
const anchorStats = ANCHORS.map((a) => stats[a]).filter((s) => s && !s.error);
const base = {
  sky: Math.max(...anchorStats.map((s) => s.sky)),
  busy: Math.max(...anchorStats.map((s) => s.busy)),
  ink: Math.max(...anchorStats.map((s) => s.ink)),
  hues: Math.max(...anchorStats.map((s) => s.hues)),
};

function score(s) {
  const flags = [];
  let drift = 0;
  if (s.sky > base.sky * 1.35) {
    flags.push('busy-sky');
    drift += (s.sky / base.sky - 1) * 35;
  }
  if (s.busy > base.busy * 1.25) {
    flags.push('cluttered');
    drift += (s.busy / base.busy - 1) * 40;
  }
  if (s.ink > base.ink * 1.45) {
    flags.push('ink-outline');
    drift += (s.ink / base.ink - 1) * 30;
  }
  if (s.hues > base.hues * 1.18) {
    flags.push('hue-sprawl');
    drift += (s.hues / base.hues - 1) * 25;
  }
  return { drift: Math.round(drift), flags };
}

console.log(`Golden Anchor ceilings (5 Dec 16-17 refs): sky<=${base.sky}  busy<=${base.busy}  ink<=${base.ink}%  hues<=${base.hues}\n`);

const rows = targets
  .map((rel) => {
    const s = stats[rel];
    if (!s || s.error) return { rel, error: s?.error ?? 'missing', drift: 999, flags: ['error'] };
    return { rel, ...s, ...score(s) };
  })
  .sort((a, b) => b.drift - a.drift);

const flagged = rows.filter((r) => r.flags.length > 0);
const shown = explicit.length ? rows : flagged.slice(0, 35);

for (const r of shown) {
  const status = r.flags.length ? `DRIFT(${r.drift})` : 'OK';
  console.log(
    `${status.padEnd(11)} ${r.rel.padEnd(46)} sky=${String(r.sky ?? '-').padStart(5)} busy=${String(r.busy ?? '-').padStart(5)} ink=${String(r.ink ?? '-').padStart(4)}% hues=${String(r.hues ?? '-').padStart(4)}  ${r.flags.join(', ')}`
  );
}

console.log(`\nAudited ${rows.length} image(s): ${flagged.length} flagged for drift, ${rows.length - flagged.length} within Golden Anchor bounds.`);

if (writeBoard) {
  const dir = path.join(ROOT, 'review');
  fs.mkdirSync(dir, { recursive: true });
  const tile = (rel, note = '') => `
    <figure style="margin:0;width:110px;text-align:center;font:11px/1.3 system-ui;color:#f6f2e9">
      <img src="../${rel}" style="width:96px;height:128px;object-fit:cover;border-radius:8px;display:block;margin:0 auto 4px;box-shadow:0 4px 12px #0008" />
      <figcaption>${path.basename(rel, '.webp')}<br><span style="color:#ffb27d">${note}</span></figcaption>
    </figure>`;
  const html = `<!doctype html><meta charset="utf-8"><title>Curiosa Art Drift Board</title>
<body style="background:#0c1714;color:#f6f2e9;font-family:system-ui;padding:24px">
<h2>Golden Anchors (Dec 16-17 Standard)</h2>
<div style="display:flex;flex-wrap:wrap;gap:14px;padding-bottom:20px;border-bottom:1px solid #ffffff22">${ANCHORS.map((a) => tile(a, 'anchor')).join('')}</div>
<h2>Flagged for Drift (${flagged.length})</h2>
<div style="display:flex;flex-wrap:wrap;gap:14px">${flagged.map((r) => tile(r.rel, `${r.drift}: ${r.flags.join(', ')}`)).join('')}</div>
</body>`;
  fs.writeFileSync(path.join(dir, 'art-board.html'), html);
  console.log('Wrote review/art-board.html');
}

if (explicit.length && flagged.length) process.exit(1);
