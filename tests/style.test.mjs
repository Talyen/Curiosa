import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { auditPreloadCoverage, scanDir } from '../scripts/style-audit.mjs';

test('src/ contains no banned punctuation (middle dots, em dashes, inline bullets)', () => {
  const violations = scanDir(path.resolve('src'));
  assert.equal(
    violations.length,
    0,
    `Found banned punctuation:\n${violations.map((v) => `  ${v.file}:${v.line} [${v.rule}] ${v.text}`).join('\n')}`
  );
});

test('src/preload.ts covers every WebP directory in src/assets/', () => {
  const missing = auditPreloadCoverage();
  assert.deepEqual(missing, [], `Missing preload globs in src/preload.ts for: ${missing.join(', ')}`);
});
