import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { acquireLayout } from '../scripts/layout-lock.mjs';
import { changedFiles, plan } from '../scripts/layout-plan.mjs';
import { summarize } from '../scripts/layout-timings.mjs';

const sizes = Array.from({ length: 34 }, (_, n) => `${320 + n}x568`);
const scenes = ['title', 'shop', 'first_shop', 'crate', 'fight', 'lost', 'end', 'end_many'];
const shop = 'src/components/ShopPanel.tsx';
const select = (args, files = [shop], ci = false) => plan(args, sizes, scenes, ci, () => files);

test('iteration narrows known changes, unions scenes, and errs on the side of coverage', () => {
  const result = select({});
  assert.equal(result.sizes.length, 3);
  assert.deepEqual(result.scenes, ['shop', 'first_shop', 'crate']);
  assert.deepEqual(select({}, [shop, 'src/styles/end-screen.css', 'README.md', '.claude/worktrees/sibling/']).scenes, [...result.scenes, 'lost', 'end', 'end_many']);
  for (const files of [[], ['src/App.tsx'], [shop, 'src/new.ts'], ['src/styles/tokens.css']]) {
    assert.deepEqual(select({}, files).scenes, scenes);
  }
  assert.deepEqual(select({ only: 'title' }).scenes, ['title']);
  assert.deepEqual(select({ size: '390x844' }).scenes, scenes);
});

test('precommit and CI cover every scene even for isolated changes', () => {
  const check = select({ check: undefined });
  assert.equal(new Set(check.sizes).size, 6);
  assert.deepEqual(check.scenes, scenes);
  assert.throws(() => select({ check: undefined, only: 'title' }));
  assert.throws(() => select({ quick: undefined, part: '1/4' }));
  assert.throws(() => select({ part: '0/4' }));
  assert.throws(() => select({ part: '5/4' }));
  assert.deepEqual(select({ full: undefined }).sizes, sizes);
  assert.throws(() => select({ quick: undefined }, [shop], true));
  assert.throws(() => select({ part: '1/4', only: 'shop' }, [shop], true));
  assert.deepEqual(select({}, [shop], true).sizes, sizes);
  const parts = [1, 2, 3, 4].map(n => select({ part: n + '/4' }, [shop], true));
  for (const part of parts) assert.deepEqual(part.scenes, scenes);
  // Between them the parts play every scene at every size, once each, and none has much more to do than another.
  const plays = parts.flatMap(p => p.work.map(({ size, scene }) => `${size} ${scene}`));
  assert.deepEqual(plays.toSorted(), sizes.flatMap(size => scenes.map(scene => `${size} ${scene}`)).toSorted());
  const fights = parts.map(p => p.work.filter(({ scene }) => scene === 'fight').length);
  assert.ok(Math.max(...fights) - Math.min(...fights) <= 1, fights.join());
});

function scratch(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'curiosa-layout-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test('scene selection considers branch commits, index, edits and untracked files', t => {
  const cwd = scratch(t);
  const git = (args, input) => execFileSync('git', ['-c', 'core.hooksPath=/dev/null', ...args], { cwd, input });
  const write = name => fs.writeFileSync(path.join(cwd, name), name);
  git(['init', '-q', '-b', 'fixture']);
  // Build both commits in one process. The index and worktree below are real Git state.
  const commit = (ref, files, parent) => [
    'commit refs/' + ref,
    'committer Test <test@example.invalid> 1 +0000',
    'data 0',
    ...(parent ? ['from refs/' + parent] : []),
    ...files.flatMap(name => ['M 100644 inline ' + name, 'data ' + Buffer.byteLength(name), name]),
    '',
  ].join('\n');
  const main = 'remotes/origin/main';
  git(['fast-import', '--quiet'], commit(main, ['edited', 'renamed']) + commit('heads/fixture', ['branch'], main) + 'done\n');
  git(['reset', '--hard', 'HEAD']);
  write('staged');
  fs.renameSync(path.join(cwd, 'renamed'), path.join(cwd, 'new name'));
  git(['add', '-A']);
  fs.appendFileSync(path.join(cwd, 'edited'), 'change');
  write('untracked');
  write('two\nlines');
  assert.deepEqual(changedFiles(cwd).sort(), ['branch', 'edited', 'new name', 'renamed', 'staged', 'two\nlines', 'untracked']);
});

test('a second runner waits until the browser slot is released', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const file = path.join(scratch(t), 'lock');
  const release = await acquireLayout(file);
  let waited = false;
  const next = acquireLayout(file, () => { waited = true; });
  assert.ok(waited);
  release();
  t.mock.timers.runAll();
  (await next)();
});

test('waiting layout runs go in the order they came, past a crashed one', async t => {
  const file = path.join(scratch(t), 'lock.sqlite');
  const queue = `${file}.queue`;
  const release = await acquireLayout(file);
  // Left behind by a crash: earlier than everyone, and held by no one.
  fs.writeFileSync(path.join(queue, '000000000000001-1-1.ticket'), '');
  const order = [];
  const runs = [];
  for (const name of ['first', 'second', 'third']) {
    runs.push(acquireLayout(file, () => {}).then(done => { order.push(name); done(); }));
    await new Promise(resolve => setTimeout(resolve, 5));
  }
  release();
  await Promise.all(runs);
  assert.deepEqual(order, ['first', 'second', 'third']);
  assert.deepEqual(fs.readdirSync(queue), []);
});

test('timings rank costly scenes and flag large changes only on comparable samples', () => {
  const rows = summarize([{ scene: 'shop', size: 'a', ms: 600 }, { scene: 'shop', size: 'b', ms: 800 },
    { scene: 'title', size: 'a', ms: 300 }], { shop: { a: 300, b: 300 } });
  assert.equal(rows[0].mean, 700);
  assert.equal(rows[0].slowest.size, 'b');
  assert.match(rows[0].warning, /300ms/);
  assert.equal(rows[1].warning, '');
});
