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

test('motion-audit reads the last declaration of a rule, which needs no semicolon', () => {
  const rules = (css) => scanCssFile('virtual.css', css).map((v) => v.rule);
  assert.match(rules('.card { color: red; transition: opacity 1s, box-shadow 1s }').join(), /box-shadow/);
  assert.match(rules(`.card { animation: hop 1s ease-out }
    @keyframes hop { from { scale: 1 } 50% { scale: 2 } to { scale: 1 } }`).join(), /multi-stop/);
  assert.deepEqual(rules('.card { transition: opacity 1s }'), []);
});

test('motion-audit catches a script animation that keeps hold of its element', () => {
  const held = (code) => scanTsFile('virtual.ts', code).some((v) => v.rule.includes('never released'));
  assert.ok(held(`el.animate([{ scale: '1' }, { scale: '2' }], { duration: 200 });`));
  assert.ok(held(`released(a.animate([{ scale: '1' }], 200)); b.animate([{ scale: '1' }], 200);`));
  assert.ok(!held(`const a = released(ref.current?.animate([{ scale: '1' }, { scale: '2' }], { duration: 200 }));`));
  assert.ok(!held(`el.animate([{ scale: '1' }, { scale: '2' }], { duration: 200, fill: 'forwards' });`));
});
