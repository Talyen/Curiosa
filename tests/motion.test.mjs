import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { auditMotion, scanCssFile, scanTsFile } from '../scripts/motion-audit.mjs';

test('src/ animations stay on compositor properties without mid-flight stalls', () => {
  const violations = auditMotion(path.resolve('src'));
  assert.equal(
    violations.length,
    0,
    `Found motion violations:\n${violations.map((v) => `  ${v.file}:${v.line} [${v.rule}] ${v.text}`).join('\n')}`
  );
});

test('motion-audit catches non-composited CSS/WAAPI properties and multi-stop ease-out stalls', () => {
  const cssViolations = scanCssFile(
    'virtual.css',
    `
    .card { transition: transform 200ms ease, box-shadow 200ms ease; }
    .flip { animation: badFlip 400ms var(--ease-out) both; }
    @keyframes badFlip {
      0% { transform: rotateY(0deg); }
      50% { transform: rotateY(90deg); filter: blur(4px); }
      100% { transform: rotateY(180deg); }
    }
    `
  );
  assert.ok(cssViolations.some((v) => v.rule.includes('box-shadow')));
  assert.ok(cssViolations.some((v) => v.rule.includes('filter')));
  assert.ok(cssViolations.some((v) => v.rule.includes('multi-stop')));

  const tsViolations = scanTsFile(
    'virtual.ts',
    `el.animate([{ height: '10px' }, { height: '20px' }], { duration: 200 });`
  );
  assert.ok(tsViolations.some((v) => v.rule.includes('height')));
});
