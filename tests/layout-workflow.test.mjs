import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { layoutCache } from '../scripts/layout-cache.mjs';
import { stable } from '../scripts/layout-page.mjs';
import { changedFiles, consumers, everyPlay, leftToCI, plan, seconds } from '../scripts/layout-plan.mjs';
import { summarize } from '../scripts/layout-timings.mjs';

const sizes = Array.from({ length: 34 }, (_, n) => `${320 + n}x568`);
const scenes = ['title', 'shop', 'shop_few', 'bench', 'first_shop', 'crate', 'crate_long', 'fight', 'lost', 'lost_many', 'lost_bare', 'end', 'end_many', 'end_mixed'];
const shop = 'src/components/ShopPanel.tsx';
const select = (args, files = [shop], ci = false) => plan(args, sizes, scenes, ci, () => files);

test('a pass here plays only named scenes, on two small screens unless told otherwise', () => {
  assert.deepEqual(select({ only: 'title,shop' }).scenes, ['title', 'shop']);
  assert.deepEqual(select({ only: 'title' }).sizes, ['320x540', '667x375']);
  assert.deepEqual(select({ only: 'title', size: '390x844' }).sizes, ['390x844']);
  assert.throws(() => select({ only: 'nowhere' }), /Invalid/);
  for (const args of [{}, { only: undefined }, { size: '390x844' }, { cutout: undefined }]) assert.throws(() => select(args), /CI plays/);
});

test('without named scenes it says where the changes show, and never guesses at shared ones', () => {
  const hint = (files) => leftToCI({}, () => files).split('\n')[1];
  const shops = 'shop, shop_few, bench, first_shop, crate, crate_long';
  assert.equal(hint([shop]), `These changes show in: ${shops}`);
  assert.equal(hint([shop, 'src/styles/end-screen.css', 'README.md', '.claude/worktrees/sibling/']),
    `These changes show in: ${shops}, end, end_many, end_mixed, lost, lost_many, lost_bare`);
  for (const files of [[], ['src/App.tsx'], [shop, 'src/new.ts'], ['src/styles/tokens.css']]) assert.match(hint(files), /any scene/);
});

test('CI covers every scene even for isolated changes, and only CI does', () => {
  for (const args of [{ check: undefined }, { full: undefined }, { table: undefined }, { part: '1/4' }]) {
    assert.throws(() => select({ ...args, only: 'shop' }), /CI plays/);
  }
  assert.throws(() => select({ quick: undefined, part: '1/4' }, [shop], true));
  assert.throws(() => select({ part: '0/4' }, [shop], true));
  assert.throws(() => select({ part: '5/4' }, [shop], true));
  assert.deepEqual(select({ full: undefined }, [shop], true).sizes, sizes);
  // Apple's screens have three sizes of their own to iterate on, and CI plays them all.
  assert.deepEqual(select({ cutout: undefined, only: 'shop' }).sizes, ['375x812', '812x375', '744x1133']);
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

test('the parts CI plays cover every core scene at every size and variant scenes at representative breakpoints, once each', () => {
  const ci = fs.readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8');
  const pieces = ci.match(/part: \[([^\]]+\/8)\]/)[1].split(', ');
  const apple = ['375x812', '812x375'];
  const parts = pieces.map((piece) => everyPlay(sizes, apple, scenes, piece));
  const name = ({ size, scene, as }) => `${size} ${as} ${scene}`;
  const wanted = [['', sizes], ['large', ['320x540', '360x780', '768x1024', '1280x600']], ['cutout', apple]]
    .flatMap(([as, list]) => list.flatMap((size) => scenes.map((scene) => name({ size, scene, as }))));
  const played = parts.flat().map(name);
  assert.equal(played.length, wanted.length);
  assert.deepEqual(new Set(played), new Set(wanted));
  const tiered = pieces.flatMap((piece) => everyPlay(['320x540', '390x844', '740x340', '768x1024', '1280x600', '1920x1080'], apple, ['fight', 'mire-toad'], piece, new Set(['mire-toad'])));
  assert.equal(tiered.filter((p) => p.scene === 'fight').length, 6 + 4 + 2);
  assert.equal(tiered.filter((p) => p.scene === 'mire-toad').length, 5 + 1 + 1);
  for (const piece of ['0/4', '5/4', 'x', '1/9999']) assert.throws(() => everyPlay(sizes, apple, scenes, piece));
  assert.throws(() => select({ every: undefined }), /CI plays/);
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
  const block = layout.slice(layout.indexOf('const IDLE_BOSSES ='), layout.indexOf('/* ---- The browser ---- */'));
  const defined = new Set([
    ...[...block.matchAll(/^\s{2}([a-z][a-z0-9_]*)\s*:/gm)].map((m) => m[1]),
    ...[...block.matchAll(/\['([a-z][a-z0-9-]*)',\s*'\./g)].map((m) => m[1]),
    ...[...block.matchAll(/\['(salt|alchemist|dice|duelist|[a-z][a-z0-9_]*)',\s*'[a-z-]+'\]/g)].map((m) => m[1]),
    ...[...block.matchAll(/'(stone-titan|seraph|iron-bear|blood-countess|forge-golem|frostwarden|blight-treant)'/g)].map((m) => `idle-${m[1]}`),
    ...['blood-countess', 'frostwarden', 'iron-bear', 'stone-titan'].map((id) => `trait-${id}`),
    ...[...block.matchAll(/\['(steal|sap)',/g)].map((m) => `threat-${m[1]}`),
  ]);
  const referenced = new Set([...[...consumers.values()].flat(), ...Object.keys(seconds)]);
  const unknown = [...referenced].filter((scene) => !defined.has(scene));
  assert.deepEqual(unknown, [], `layout-plan references undefined scene(s): ${unknown.join(', ')}`);
});

test('layout reuse requires a passing viewport with identical build, fixtures, browser and selection', t => {
  const root = scratch(t);
  const files = ['dist/index.html', 'dist/assets/table.css', 'src/game/run.ts', 'scripts/layout.mjs',
    'scripts/layout-page.mjs', 'scripts/layout-cache.mjs', 'scripts/plain-art.mjs', 'chrome'];
  for (const file of files) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), 'original');
  }
  const cache = (options = {}) => layoutCache(path.join(root, 'chrome'),
    { base: '/', large: false, ...options }, root);
  const size = '390x844';
  assert.equal(cache().read(size, 'shop'), 0);
  cache().write(size, { shop: 7 });
  assert.equal(cache().read(size, 'shop'), 7);
  assert.equal(cache().read(size, 'fight'), 0);
  cache().write(size, { fight: 6 });
  assert.equal(cache().read(size, 'shop'), 7);
  assert.equal(cache().read('844x390', 'shop'), 0);
  for (const options of [{ large: true }, { base: '/Curiosa/' }, { art: true }, { cutout: true }]) {
    assert.equal(cache(options).read(size, 'shop'), 0);
  }
  for (const file of files) {
    fs.appendFileSync(path.join(root, file), ' changed');
    assert.equal(cache().read(size, 'shop'), 0, file);
    fs.writeFileSync(path.join(root, file), 'original');
  }
  cache().write(size, { shop: 7 });
  cache().write(size, { shop: 0 });
  assert.equal(cache().read(size, 'shop'), 0);
});

/** A page that draws a frame every `ms`, with one button where `x` puts it on each, and what is animating then. */
function fakePage(t, ms, x, animations = () => []) {
  let now = 0, frame = 0;
  const button = { getBoundingClientRect: () => ({ x: x(frame), y: 0, width: 10, height: 10 }) };
  const fakes = {
    window: {},
    document: { querySelector: () => null, querySelectorAll: () => [button], getAnimations: () => animations(frame), fonts: { status: 'loaded' } },
    performance: { now: () => now },
    requestAnimationFrame: (draw) => { now += ms; frame++; queueMicrotask(draw); },
  };
  for (const [name, value] of Object.entries(fakes)) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => { if (before) Object.defineProperty(globalThis, name, before); else delete globalThis[name]; });
  }
  return () => now;
}

test('a screen that comes to rest passes however slowly it is drawn', async (t) => {
  fakePage(t, 1100, (frame) => Math.min(frame, 3));
  assert.equal(await stable(), true);
});

test('a layout that keeps moving still fails, promptly where frames are quick and before timeout when slow', async (t) => {
  const fast = fakePage(t, 16, (frame) => frame);
  await assert.rejects(stable(), /never settled in \d+ frames/);
  assert.ok(fast() < 3100);

  const slow = fakePage(t, 1100, (frame) => frame);
  await assert.rejects(stable(), /never settled/);
  assert.ok(slow() < 30000);
});

test('a card still on its way into the hand is waited for, though it is drawn in one place', async (t) => {
  const glide = (endTime) => ({ playState: 'running', effect: {
    getComputedTiming: () => ({ endTime }), getKeyframes: () => [{ translate: '40px' }], target: { closest: () => ({}) } } });
  const now = fakePage(t, 100, () => 0, (frame) => [glide(Infinity), ...(frame < 8 ? [glide(300)] : [])]);
  assert.equal(await stable(), true);
  assert.ok(now() >= 900, `passed after ${now()}ms, before the card had landed`);
});
