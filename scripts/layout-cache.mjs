import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const project = fileURLToPath(new URL('../', import.meta.url));

/** One last passing result per scene, viewport and text mode. Never trust a timestamp
 * for the build: Vite rewrites identical files and developers switch branches. */
export function layoutCache(chrome, selection, root = project) {
  const directory = path.join(root, 'node_modules/.cache/curiosa-layout');
  const browser = fs.realpathSync(chrome);
  const { size, mtimeMs } = fs.statSync(browser);
  const hash = createHash('sha256');
  hash.update(JSON.stringify([browser, size, mtimeMs, os.release(), process.version, new Date().toDateString(), selection]));
  // The page runs dist, but fixture generation imports TypeScript directly.
  const files = fs.globSync(['scripts/{layout*,plain-art,chrome}.mjs', 'dist/**/*', 'src/**/*.ts'], { cwd: root });
  for (const file of files.sort()) {
    const full = path.join(root, file);
    if (!fs.statSync(full).isFile()) continue;
    const bytes = fs.readFileSync(full);
    hash.update(JSON.stringify([file, bytes.length])).update(bytes);
  }
  const key = hash.digest('hex');
  const result = viewport => path.join(directory, (selection.large ? 'large-' : '') + (selection.cutout ? 'cutout-' : '') + viewport);
  const entries = new Map();
  function counts(viewport) {
    if (!entries.has(viewport)) {
      let counts = {};
      try {
        const data = JSON.parse(fs.readFileSync(result(viewport), 'utf8'));
        if (data.key === key && data.counts && typeof data.counts === 'object') counts = data.counts;
      } catch { /* A missing or incomplete entry needs a fresh run. */ }
      entries.set(viewport, counts);
    }
    return entries.get(viewport);
  }
  return {
    read(viewport, scene) {
      const n = counts(viewport)[scene];
      return Number.isSafeInteger(n) && n > 0 ? n : 0;
    },
    write(viewport, results) {
      const updated = Object.assign(counts(viewport), results);
      try {
        fs.mkdirSync(directory, { recursive: true });
        fs.writeFileSync(result(viewport), JSON.stringify({ key, counts: updated }));
      } catch { /* Read-only checkouts can still run the suite. */ }
    },
  };
}
