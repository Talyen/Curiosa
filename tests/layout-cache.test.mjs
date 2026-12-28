import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { layoutCache } from '../scripts/layout-cache.mjs';

test('layout reuse requires a passing viewport with identical build, fixtures, browser and selection', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'curiosa-cache-test-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const files = ['dist/index.html', 'dist/assets/table.css', 'src/game/run.ts', 'scripts/layout.mjs',
    'scripts/layout-page.mjs', 'scripts/layout-cache.mjs', 'chrome'];
  for (const file of files) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), 'original');
  }
  const cache = (options = {}) => layoutCache(path.join(root, 'chrome'),
    { base: '/', scenes: ['shop'], large: false, ...options }, root);
  const size = '390x844';
  assert.equal(cache().read(size), 0);
  cache().write(size, 7);
  assert.equal(cache().read(size), 7);
  assert.equal(cache().read('844x390'), 0);
  for (const options of [{ large: true }, { scenes: ['shop', 'fight'] }, { base: '/Curiosa/' }]) {
    assert.equal(cache(options).read(size), 0);
  }
  for (const file of files) {
    fs.appendFileSync(path.join(root, file), ' changed');
    assert.equal(cache().read(size), 0, file);
    fs.writeFileSync(path.join(root, file), 'original');
  }
  cache().write(size, 7);
  cache().write(size, 0);
  assert.equal(cache().read(size), 0);
});
