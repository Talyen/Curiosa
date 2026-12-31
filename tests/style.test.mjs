import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { auditPreloadCoverage, scanDir, undefinedVariables } from '../scripts/style-audit.mjs';

test('src/ contains no banned punctuation (middle dots, em dashes, inline bullets)', () => {
  const violations = scanDir(path.resolve('src'));
  assert.equal(
    violations.length,
    0,
    `Found banned punctuation:\n${violations.map((v) => `  ${v.file}:${v.line} [${v.rule}] ${v.text}`).join('\n')}`
  );
});

test('both audits still fail the build from a folder with a space in its name', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'curiosa audit '));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  for (const folder of ['scripts', 'src/assets']) fs.mkdirSync(path.join(root, folder), { recursive: true });
  fs.writeFileSync(path.join(root, 'src/preload.ts'), "export const label = 'one \u2014 two';\n");
  fs.writeFileSync(path.join(root, 'src/table.css'), '.card { transition: width 1s; }\n');
  await Promise.all(['style-audit.mjs', 'motion-audit.mjs'].map((name) => {
    fs.copyFileSync(path.resolve('scripts', name), path.join(root, 'scripts', name));
    return new Promise((resolve) => execFile(process.execPath, [path.join('scripts', name)], { cwd: root, encoding: 'utf8' }, (error, _stdout, stderr) => {
      assert.equal(error?.code, 1, name);
      assert.match(stderr, /audit failed with 1 violation/);
      resolve();
    }));
  }));
});

test('src/preload.ts covers every WebP directory in src/assets/', () => {
  const missing = auditPreloadCoverage();
  assert.deepEqual(missing, [], `Missing preload globs in src/preload.ts for: ${missing.join(', ')}`);
});

test('every CSS variable a style reads is set somewhere', (t) => {
  assert.deepEqual(undefinedVariables(path.resolve('src')), []);
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'curiosa-vars-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.writeFileSync(path.join(root, 'a.css'), '.a { --set: 1; opacity: var(--set); color: var(--gone); width: var(--maybe, 1px); rotate: var(--turn) }');
  fs.writeFileSync(path.join(root, 'a.tsx'), "const style = { '--turn': '1deg' };");
  assert.deepEqual(undefinedVariables(root), ['a.css: --gone']);
});

test('no stylesheet sets a registered property to something it cannot hold', () => {
  const root = path.resolve('src');
  const sheets = fs.readdirSync(root, { recursive: true }).filter((file) => String(file).endsWith('.css'))
    .map((file) => [String(file), fs.readFileSync(path.join(root, String(file)), 'utf8')]);
  for (const [home, css] of sheets) {
    for (const [, name] of css.matchAll(/@property (--[\w-]+)/g)) {
      const users = sheets.filter(([file, other]) => file !== home && new RegExp(`${name}\\s*:`).test(other)).map(([file]) => file);
      assert.deepEqual(users, [], `${name} is registered in ${home}, so setting it elsewhere quietly loses the value`);
    }
  }
});
