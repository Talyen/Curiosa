import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { changedFiles, consumers, elsewhere, everyPlay, plan, seconds } from '../scripts/layout-plan.mjs';
import { summarize } from '../scripts/layout-timings.mjs';

const sizes = Array.from({ length: 34 }, (_, n) => `${320 + n}x568`);
const scenes = ['title', 'shop', 'bench', 'first_shop', 'crate', 'crate_long', 'fight', 'lost', 'lost_many', 'lost_bare', 'end', 'end_many', 'end_mixed'];
const shop = 'src/components/ShopPanel.tsx';
const select = (args, files = [shop], ci = false) => plan(args, sizes, scenes, ci, () => files);

test('iteration narrows known changes, unions scenes, and errs on the side of coverage', () => {
  const result = select({});
  assert.equal(result.sizes.length, 4);
  assert.deepEqual(result.scenes, ['shop', 'bench', 'first_shop', 'crate', 'crate_long']);
  assert.deepEqual(select({}, [shop, 'src/styles/end-screen.css', 'README.md', '.claude/worktrees/sibling/']).scenes, [...result.scenes, 'lost', 'lost_many', 'lost_bare', 'end', 'end_many', 'end_mixed']);
  for (const files of [[], ['src/App.tsx'], [shop, 'src/new.ts'], ['src/styles/tokens.css']]) {
    assert.deepEqual(select({}, files).scenes, scenes);
  }
  assert.deepEqual(select({ only: 'title' }).scenes, ['title']);
  assert.deepEqual(select({ size: '390x844' }).scenes, scenes);
});

test('CI covers every scene even for isolated changes, and only CI does', () => {
  assert.throws(() => select({ check: undefined }), /CI plays/);
  assert.throws(() => select({ full: undefined }), /CI plays/);
  assert.throws(() => select({ quick: undefined, part: '1/4' }));
  assert.throws(() => select({ part: '0/4' }));
  assert.throws(() => select({ part: '5/4' }));
  assert.deepEqual(select({ full: undefined }, [shop], true).sizes, sizes);
  // Apple's screens have three sizes of their own to iterate on, and CI plays them all.
  assert.deepEqual(select({ cutout: undefined }).sizes, ['375x812', '812x375', '744x1133']);
  assert.deepEqual(select({ cutout: undefined }, [shop], true).sizes, sizes);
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

test('the parts CI plays cover every scene at every size, enlarged and on Apple screens, once each', () => {
  const ci = fs.readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8');
  const pieces = ci.match(/part: \[([^\]]+\/12)\]/)[1].split(', ');
  const apple = ['375x812', '812x375'];
  const parts = pieces.map((piece) => everyPlay(sizes, apple, scenes, piece));
  const name = ({ size, scene, as }) => `${size} ${as} ${scene}`;
  const wanted = [['', sizes], ['large', ['320x540', '360x780', '768x1024', '1280x600']], ['cutout', apple]]
    .flatMap(([as, sizes]) => sizes.flatMap((size) => scenes.map((scene) => name({ size, scene, as }))));
  const played = parts.flat().map(name);
  assert.equal(played.length, wanted.length);
  assert.deepEqual(new Set(played), new Set(wanted));
  for (const piece of ['0/4', '5/4', 'x', '1/9999']) assert.throws(() => everyPlay(sizes, apple, scenes, piece));
  assert.throws(() => select({ every: undefined }), /CI plays/);
});

test('a change to the table can be played at every size, on its own scenes', () => {
  const table = select({ table: undefined });
  assert.deepEqual(table.sizes, sizes);
  assert.deepEqual(table.scenes, ['shop', 'fight', 'lost', 'lost_many', 'lost_bare']);
  assert.deepEqual(select({ table: undefined, cutout: undefined }).sizes, sizes);
  assert.throws(() => select({ table: undefined }, [shop], true));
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

test('timings rank costly scenes and flag large changes only on comparable samples', () => {
  const rows = summarize([{ scene: 'shop', size: 'a', ms: 600 }, { scene: 'shop', size: 'b', ms: 800 },
    { scene: 'title', size: 'a', ms: 300 }], { shop: { a: 300, b: 300 } });
  assert.equal(rows[0].mean, 700);
  assert.equal(rows[0].slowest.size, 'b');
  assert.match(rows[0].warning, /300ms/);
  assert.equal(rows[1].warning, '');
});

test('layout plan only references existing source files and defined scenes', () => {
  const root = new URL('../', import.meta.url);
  for (const file of consumers.keys()) {
    assert.ok(fs.existsSync(new URL(file, root)), `layout-plan maps missing file: ${file}`);
  }
  const layout = fs.readFileSync(new URL('scripts/layout.mjs', root), 'utf8');
  const block = layout.slice(layout.indexOf('const SCENES = {'), layout.indexOf('/* ---- The browser ---- */'));
  const defined = new Set([
    ...[...block.matchAll(/^\s{2}([a-z][a-z0-9_]*)\s*:/gm)].map((m) => m[1]),
    ...[...block.matchAll(/\['([a-z][a-z0-9-]*)',\s*'\./g)].map((m) => m[1]),
    ...[...block.matchAll(/\['(salt|alchemist|dice|duelist|[a-z][a-z0-9_]*)',\s*'[a-z-]+'\]/g)].map((m) => m[1]),
    ...[...block.matchAll(/'(stone-titan|seraph|iron-bear|blood-countess|forge-golem|frostwarden|blight-treant)'/g)].map((m) => `idle-${m[1]}`),
    ...[...block.matchAll(/\['(brace|braced|mend|steal|sap)',/g)].map((m) => `threat-${m[1]}`),
  ]);
  const referenced = new Set([...[...consumers.values()].flat(), ...elsewhere, ...Object.keys(seconds)]);
  const unknown = [...referenced].filter((scene) => !defined.has(scene));
  assert.deepEqual(unknown, [], `layout-plan references undefined scene(s): ${unknown.join(', ')}`);
});
