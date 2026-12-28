// Catches artwork that has drifted into one object on an empty background.
// It measures how much of a picture is flat, since that is what separated the
// owner's favorite early pictures (about 18% flat) from the later repaints that
// all looked alike (about 51%). It can't judge rings, facets, ink outlines or
// originality: use --board and look, as Docs/Artwork.md describes.
//
//   npm run audit:art                              every category
//   npm run audit:art -- src/assets/enemies/foo.webp   chosen files; fails if any is too plain
//   npm run audit:art -- --board [files]           also write review/art-board.html

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const ASSETS = path.join(ROOT, 'src/assets');
const MAX_FLAT = 40;

/** Pictures the owner marked as favorites in Google Flow. */
const FAVORITES = ['arcane-7', 'arcane-10', 'arcane-14', 'fire-13', 'frost-14', 'nature-8', 'nature-11', 'nature-13', 'nature-14']
  .map((name) => `src/assets/cards/${name}.webp`);

const args = process.argv.slice(2);
const explicit = args.filter((a) => !a.startsWith('--')).map((p) => path.relative(ROOT, path.resolve(p)));
const list = (dir) => fs.readdirSync(path.join(ASSETS, dir)).filter((f) => f.endsWith('.webp')).sort().map((f) => `src/assets/${dir}/${f}`);
const targets = explicit.length ? explicit : ['cards', 'curios', 'enemies', 'events', 'omens', 'reagents', 'tomes', 'endings'].flatMap(list);

// The share of 12-pixel blocks with almost no change in brightness, at a common size.
const PY = `
import json, sys
from PIL import Image

def flat(path):
    img = Image.open(path).convert('L')
    img = img.resize((192, round(192 * img.height / img.width)), Image.Resampling.BILINEAR)
    w, h = img.size
    px = img.load()
    blocks = [
        sum(abs(px[x + 1, y] - px[x, y]) + abs(px[x, y + 1] - px[x, y])
            for y in range(top, top + 12) for x in range(left, left + 12)) / 288
        for top in range(0, h - 12, 12) for left in range(0, w - 12, 12)
    ]
    return round(100 * sum(b < 2.2 for b in blocks) / len(blocks))

print(json.dumps({p: flat(p) for p in sys.argv[1:]}))
`;

const files = [...new Set([...FAVORITES, ...targets])];
const flat = JSON.parse(execFileSync('python3', ['-c', PY, ...files], { cwd: ROOT, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 }));
const median = (paths) => paths.map((p) => flat[p]).sort((a, b) => a - b)[paths.length >> 1];
const plain = targets.filter((p) => flat[p] > MAX_FLAT).sort((a, b) => flat[b] - flat[a]);

console.log(`Flat area: favorites ${median(FAVORITES)}%, these ${median(targets)}%, limit ${MAX_FLAT}%\n`);
for (const p of explicit.length ? targets : plain) console.log(`${flat[p] > MAX_FLAT ? 'PLAIN' : 'ok   '} ${String(flat[p]).padStart(3)}%  ${p}`);
console.log(`\n${plain.length} of ${targets.length} too plain.`);

if (args.includes('--board')) {
  const row = (title, paths) => `<h2>${title}</h2><div>${paths.map((p) => `<figure><img src="../${p}"><figcaption>${path.basename(p, '.webp')} ${flat[p]}%</figcaption></figure>`).join('')}</div>`;
  const groups = Object.groupBy(targets, (p) => path.basename(path.dirname(p)));
  fs.mkdirSync(path.join(ROOT, 'review'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, 'review/art-board.html'), `<!doctype html><meta charset="utf-8"><title>Curiosa art board</title>
<style>body{background:#0c1714;color:#f6f2e9;font:12px/1.3 system-ui;padding:24px}div{display:flex;flex-wrap:wrap;gap:12px}figure{margin:0}img{height:150px;border-radius:8px;display:block}</style>
${row('Favorites', FAVORITES)}${Object.entries(groups).map(([name, paths]) => row(name, paths)).join('')}`);
  console.log('Wrote review/art-board.html');
}

if (explicit.length && plain.length) process.exit(1);
