import assert from 'node:assert/strict';
import test, { mock } from 'node:test';
import { joinProfiles, openCloud } from '../src/cloud.ts';
import { applyEvent, newProfile, parseProfile } from '../src/game/progress.ts';

const PROFILE = 'curiosa.profile';
const RUN = 'curiosa.run';
const profile = (patch = {}, stats = {}) => ({ ...newProfile(), ...patch, stats: { ...newProfile().stats, ...stats } });
const settle = () => new Promise(setImmediate);

/** One place every device's platform keeps its text, telling the others when it changes. */
const cloudBox = (text = null) => ({ text, hears: new Set() });

/** A device with a page's storage. Only the open one holds the global, so each step says which device it is on. */
async function device(box, page = {}) {
  const kept = new Map(Object.entries(page).map(([key, value]) => [key, typeof value === 'string' ? value : JSON.stringify(value)]));
  const storage = {
    getItem: (key) => kept.get(key) ?? null,
    setItem: (key, value) => void kept.set(key, value),
    removeItem: (key) => void kept.delete(key),
  };
  const on = () => { globalThis.localStorage = storage; };
  let hear;
  let news = 0;
  let cloud;
  const self = {
    kept,
    get news() { return news; },
    read: (key) => JSON.parse(kept.get(key) ?? 'null'),
    async open() {
      on();
      cloud = await openCloud({
        read: async () => box.text,
        write: (text) => {
          box.text = text;
          for (const other of box.hears) if (other !== hear) other(text);
          on();
        },
        onChange: (fn) => { hear = (text) => { on(); fn(text); }; box.hears.add(hear); },
      }, { put: storage.setItem, drop: storage.removeItem }, () => { news += 1; });
      return self;
    },
    close() { box.hears.delete(hear); },
    save(key, value) {
      on();
      storage.setItem(key, JSON.stringify(value));
      cloud.touched(key);
    },
    end(key) {
      on();
      storage.removeItem(key);
      cloud.touched(key);
    },
    startOver(value) {
      on();
      cloud.startedOver();
      self.save(PROFILE, value);
    },
    flush() { on(); cloud.flush(); },
  };
  return self;
}

test.beforeEach(() => { mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_800_000_000_000 }); });
test.afterEach(() => { mock.timers.reset(); delete globalThis.localStorage; });
const later = () => mock.timers.tick(10_000);

test('saves from before the cloud go up, and a new device receives them', async () => {
  const box = cloudBox();
  const phone = await (await device(box, { [PROFILE]: profile({ omen: 3 }), [RUN]: { seed: 'A' } })).open();
  later();
  const tablet = await (await device(box)).open();
  assert.equal(tablet.read(PROFILE).omen, 3);
  assert.deepEqual(tablet.read(RUN), { seed: 'A' });
  assert.deepEqual(phone.read(RUN), { seed: 'A' });
});

test('two collections join, and neither loses anything', async () => {
  const box = cloudBox();
  await (await device(box, { [PROFILE]: profile({ curios: ['one'], omen: 1 }, { runs: 9, deckWins: { vellum: 2 } }) })).open();
  later();
  const b = await (await device(box, { [PROFILE]: profile({ curios: ['two'], omen: 2 }, { runs: 4, deckWins: { ember: 1 } }) })).open();
  const joined = b.read(PROFILE);
  assert.deepEqual(joined.curios.toSorted(), ['one', 'two']);
  assert.equal(joined.omen, 2);
  assert.equal(joined.stats.runs, 9);
  assert.deepEqual(joined.stats.deckWins, { vellum: 2, ember: 1 });
});

test('a win carried on past Act III stays one run, and two wins on one seed stay two', () => {
  const win = { won: true, seed: 'A', deck: 'vellum', omen: 0, act: 3, bestDamage: 500 };
  const history = (...runs) => profile({}, { history: runs });
  const joined = (newer, older) => joinProfiles(history(newer), history(older)).stats.history;
  const later = { ...win, act: 5, bestDamage: 900 };
  assert.deepEqual(joined(later, win), [later]);
  assert.equal(joined({ ...win, bestDamage: 900 }, win).length, 2);
  assert.equal(joined({ ...later, seed: 'B' }, win).length, 2);
});

test('the run played last is the one that stays, and an ended run stays ended', async () => {
  const box = cloudBox();
  const phone = await (await device(box)).open();
  const tablet = await (await device(box)).open();
  phone.save(RUN, { seed: 'A' });
  later(); later();
  assert.deepEqual(tablet.read(RUN), { seed: 'A' });
  assert.equal(tablet.news, 1);
  tablet.save(RUN, { seed: 'B' });
  later(); later();
  assert.deepEqual(phone.read(RUN), { seed: 'B' });
  phone.close();
  tablet.end(RUN);
  tablet.flush();
  // The phone was away, and still has the run when it opens again.
  const back = await (await device(box, Object.fromEntries(phone.kept))).open();
  assert.equal(back.read(RUN), null);
});

test('a run played while away beats an older one in the cloud', async () => {
  const box = cloudBox();
  const phone = await (await device(box)).open();
  phone.save(RUN, { seed: 'A' });
  phone.flush();
  const held = box.text;
  later();
  phone.save(RUN, { seed: 'A', hand: 2 });
  later();
  box.text = held;
  const back = await (await device(box, Object.fromEntries(phone.kept))).open();
  assert.deepEqual(back.read(RUN), { seed: 'A', hand: 2 });
  later();
  assert.equal(JSON.parse(box.text).saves[RUN].data.hand, 2);
});

test('erasing everything reaches a device that was away, and it cannot bring it back', async () => {
  const box = cloudBox();
  const phone = await (await device(box, { [PROFILE]: profile({ omen: 4 }), [RUN]: { seed: 'A' } })).open();
  later();
  const tablet = await (await device(box)).open();
  later();
  tablet.close();
  phone.startOver(newProfile());
  phone.end(RUN);
  later();
  const back = await (await device(box, Object.fromEntries(tablet.kept))).open();
  later();
  assert.equal(back.read(PROFILE).omen, 0);
  assert.equal(back.read(RUN), null);
  assert.equal(phone.read(PROFILE).omen, 0);
});

test('a device that never synced cannot erase what is in the cloud', async () => {
  const box = cloudBox();
  await (await device(box, { [PROFILE]: profile({ omen: 5 }) })).open();
  later();
  // Another account's saves were on this one, erased many times over.
  const other = await (await device(box, { [PROFILE]: newProfile(), 'curiosa.sync': { id: 'someone else', epoch: 9, at: { [PROFILE]: 9e15 } } })).open();
  later();
  assert.equal(other.read(PROFILE).omen, 5);
  assert.equal(JSON.parse(box.text).saves[PROFILE].data.omen, 5);
});

test('nothing is written until the platform answers, or over a later version’s save', async () => {
  const wrote = [];
  globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
  let answer;
  const slow = openCloud({ read: () => new Promise((resolve) => { answer = resolve; }), write: (text) => wrote.push(text) }, { put() {}, drop() {} }, () => {});
  mock.timers.tick(1000);
  const cloud = await slow;
  cloud.touched(RUN);
  later();
  assert.deepEqual(wrote, []);
  answer(JSON.stringify({ v: 2 }));
  await settle();
  cloud.touched(RUN);
  later();
  assert.deepEqual(wrote, []);
});

test('a save file that cannot be read gives way to the device’s own', async () => {
  const box = cloudBox('{"v":1,"id":');
  const a = await (await device(box, { [PROFILE]: profile({ omen: 2 }) })).open();
  later();
  assert.equal(a.read(PROFILE).omen, 2);
  assert.equal(JSON.parse(box.text).saves[PROFILE].data.omen, 2);
});

test('a joined profile keeps whole hands, honest streaks and each day once', () => {
  const run = (seed) => ({ deck: 'vellum', omen: 0, won: false, act: 1, bestDamage: 1, seed });
  const newer = profile({ curios: ['later-version'] }, {
    streak: 0, bestStreak: 4, bestHand: { damage: 10, kind: 'pair', deck: 'vellum' }, history: [run('c'), run('a')],
  });
  const older = profile({}, {
    streak: 4, bestStreak: 6, bestHand: { damage: 90, kind: 'flush', deck: 'ember' }, history: [run('b'), run('a')],
  });
  const { curios, stats } = joinProfiles(newer, older);
  assert.ok(curios.includes('later-version'));
  assert.equal(stats.streak, 0);
  assert.equal(stats.bestStreak, 6);
  assert.deepEqual(stats.bestHand, { damage: 90, kind: 'flush', deck: 'ember' });
  assert.deepEqual(stats.history.map((r) => r.seed), ['c', 'a', 'b']);
});

test('tables and finished runs join, unless one copy is from before they were kept', () => {
  const kept = (tables, stats) => ({ ...newProfile(), tables, stats: { ...newProfile().stats, ...stats } });
  const both = joinProfiles(kept(['oak'], { finished: 3 }), kept(['moth'], { finished: 7 }));
  assert.deepEqual([both.tables, both.stats.finished], [['oak', 'moth'], 7]);
  const { tables: _, stats: { finished: __, ...stats }, ...older } = kept([], { runs: 9, wins: 1 });
  for (const joined of [joinProfiles(kept(['velvet'], { finished: 1 }), { ...older, stats }), joinProfiles({ ...older, stats }, kept(['velvet'], { finished: 1 }))]) {
    const now = parseProfile(joined);
    assert.equal(now.stats.finished, 9);
    assert.ok(now.tables.includes('moth'), 'a table the older copy had earned');
  }
});

test('joining a real profile with itself changes nothing', () => {
  const played = applyEvent(newProfile(), { type: 'run-lost', deck: 'vellum', omen: 0, act: 2, bestDamage: 40, seed: 'x' }).profile;
  assert.deepEqual(parseProfile(joinProfiles(played, played)), parseProfile(played));
});
