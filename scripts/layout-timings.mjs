import fs from 'node:fs';
import path from 'node:path';

// Compare the same scene at the same sizes. A busy host can skew these numbers,
// so slowdowns are leads for investigation, never a reason to fail a build.
export function summarize(samples, previous = {}) {
  const groups = new Map();
  for (const { scene, size, ms } of samples) {
    if (!groups.has(scene)) groups.set(scene, []);
    groups.get(scene).push({ size, ms });
  }
  return [...groups].map(([scene, runs]) => {
    const total = runs.reduce((sum, r) => sum + r.ms, 0);
    const prior = runs.map(r => previous[scene]?.[r.size]);
    const baseline = prior.every(Number.isFinite) ? prior.reduce((a, b) => a + b, 0) : 0;
    const mean = Math.round(total / runs.length);
    const slower = baseline && total > baseline * 1.5 && total - baseline > 250 * runs.length;
    return { scene, mean, samples: runs.length, slowest: runs.reduce((a, b) => a.ms > b.ms ? a : b),
      warning: slower ? ` (was ${Math.round(baseline / runs.length)}ms)` : '' };
  }).sort((a, b) => b.mean - a.mean);
}

export function report(samples, { large, tabs, shots, verbose, failed }) {
  if (!samples.length) return;
  const dir = 'review/layout-timings';
  const file = path.join(dir, `${large ? 'large' : 'normal'}-${tabs}${shots ? '-shots' : ''}.json`);
  let previous = {};
  try { previous = JSON.parse(fs.readFileSync(file, 'utf8')) ?? {}; } catch { /* First run */ }
  const rows = summarize(samples, previous);
  const line = r => `${r.scene} ${r.mean}ms${r.warning}`;
  console.log('Slowest scenes by mean time: ' + rows.slice(0, 3).map(line).join(', '));
  for (const r of rows) {
    if (verbose || process.env.CI || r.warning) console.log(`  ${line(r)} across ${r.samples} sizes, peak ${r.slowest.ms}ms at ${r.slowest.size}`);
  }
  if (failed || process.env.CI) return;
  try {
    for (const { scene, size, ms } of samples) (previous[scene] ??= {})[size] = ms;
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(file, JSON.stringify(previous, null, 2) + '\n');
  } catch (error) { console.warn('Could not save scene timings:', error.message); }
}
