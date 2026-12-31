import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));

/** Every file a script loads, following its relative imports. */
function loaded(file, seen = new Set()) {
  if (seen.has(file)) return seen;
  seen.add(file);
  const source = fs.readFileSync(path.join(root, file), 'utf8');
  for (const [, from] of source.matchAll(/(?:from|import)\s*\(?\s*['"](\.[^'"]+)['"]/g)) {
    loaded(path.posix.join(path.posix.dirname(file), from), seen);
  }
  return seen;
}

const ci = () => fs.readFileSync(path.join(root, '.github/workflows/ci.yml'), 'utf8');

test('CI only ignores rule files the balance bot never loads', () => {
  const ignored = [...ci().matchAll(/'!(src\/game\/[^']+)'/g)].map(([, file]) => file);
  const files = loaded('scripts/balance.mjs');
  assert.ok(ignored.length && files.has('src/game/run.ts') && files.has('src/game/runCombat.ts'));
  for (const file of ignored) {
    assert.ok(fs.existsSync(path.join(root, file)), `${file} no longer exists`);
    assert.ok(!files.has(file), `The bot now loads ${file}, so CI must count it`);
  }
  for (const file of files) assert.match(file, /^(src\/game\/|scripts\/(balance|heavy-gate)\.mjs$)/, 'CI must also count this file');
});

test('CI build fingerprint covers every script loaded by downstream checks', () => {
  const block = ci().match(/print=\$\(find([\s\S]*?)-type f/)?.[1] ?? '';
  const fingerprinted = new Set([...block.matchAll(/scripts\/[\w.-]+/g)].map(([file]) => file));
  assert.ok(fingerprinted.size > 0, 'expected explicit downstream scripts in CI fingerprint');
  for (const file of fingerprinted) assert.ok(fs.existsSync(path.join(root, file)), `${file} no longer exists`);
  for (const entry of ['scripts/layout.mjs', 'scripts/perf.mjs', 'scripts/fouc-audit.mjs', 'scripts/balance.mjs']) {
    for (const file of loaded(entry)) {
      if (file.startsWith('scripts/')) assert.ok(fingerprinted.has(file), `${entry} loads ${file}, so CI must fingerprint it`);
    }
  }
});
