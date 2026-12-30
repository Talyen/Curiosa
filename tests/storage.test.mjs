import assert from 'node:assert/strict';
import test, { describe, beforeEach } from 'node:test';
import { clearRun, isSessionOnly, loadProfile, loadRun, logMove, logRun, playLogText, saveProfile, saveRun } from '../src/storage.ts';
import { newProfile } from '../src/game/progress.ts';
import { continueEndless, discardCards, moveCard, openShop, playCards, scoreCards, startFight } from '../src/game/run.ts';
import { begin, first, unlocked, win } from './run-fixtures.mjs';
import { curio } from './fixtures.mjs';

describe('local storage', () => {
  // Exercise the real JSON boundary without reading or overwriting a developer's saves.
  beforeEach(t => {
    const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    const items = new Map();
    const storage = {
      getItem: key => items.get(key) ?? null,
      setItem: (key, value) => items.set(key, String(value)),
      removeItem: key => items.delete(key),
    };
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage });
    t.after(() => {
      if (original) Object.defineProperty(globalThis, 'localStorage', original);
      else delete globalThis.localStorage;
    });
  });

  test('a regular loss and a Sandbox discard stay separate even on the same seed', () => {
    const run = { ...begin({ seed: 'SAME' }), enemyHp: 9999, turnsLeft: 1 };
    logRun(run, false);
    logRun(run, true);
    logMove(run, playCards(run, first(run)), false);
    logMove(run, discardCards(run, first(run)), true);
    const [sandbox, regular] = playLogText().split('\n\n');
    assert.match(regular, /Lost to/);
    assert.doesNotMatch(regular, /Discarded/);
    assert.match(sandbox, /Sandbox/);
    assert.match(sandbox, /Discarded/);
    assert.doesNotMatch(sandbox, /Lost to/);
  });

  test('rearranging cards leaves the play history untouched', () => {
    const run = begin();
    logRun(run, false);
    const accesses = [];
    localStorage.getItem = localStorage.setItem = key => accesses.push(key);
    logMove(run, moveCard(run, run.hand[0].id, 3), false);
    assert.deepEqual(accesses, []);
  });

  test('a Reliquary restart after a reload keeps its original gift and deal', () => {
    const run = begin({ seed: 'RESTART', deck: 'reliquary', traits: true });
    saveRun({ ...run, relics: [] }, false);
    const saved = loadRun(false);
    const restarted = begin(saved);
    assert.deepEqual(restarted.relics, run.relics);
    assert.deepEqual(restarted.encounters, run.encounters);
    assert.deepEqual(restarted.hand, run.hand);

    // Runs saved before the gifts were a fixed set drew from a longer list, which they still replay from.
    const older = begin({ seed: 'RESTART', deck: 'reliquary', traits: true, reliquaryPool: ['bloodstone-ring', 'harlequin-mask'] });
    assert.ok(['bloodstone-ring', 'harlequin-mask'].includes(older.relics[0].id));
    saveRun(older, false);
    assert.deepEqual(begin(loadRun(false)).relics, older.relics);
  });

  test('resuming mid-fight preserves the next deal, Curio effects and shop rolls', () => {
    const run = begin({ seed: 'RESUME', deck: 'nacre', traits: true });
    const played = discardCards(run, first(run, 3)).run;
    const current = { ...played, relics: [{ ...curio('lone-wolf'), finish: 'radiant' }] };
    saveRun(current, false);
    const resume = loadRun(false);
    const finish = state => {
      const hit = playCards({ ...state, enemyHp: 1 }, first(state));
      const shop = openShop(hit.run, unlocked).run;
      return {
        hand: state.hand, score: scoreCards(state, state.hand.slice(0, 1)),
        offers: shop.shopRelics.map(r => r.id), tomes: shop.shrineOffers,
        next: startFight(shop).hand,
      };
    };
    assert.deepEqual(finish(resume), finish(current));
  });

  test('new fight counters and deck-shaping tools survive a reload', () => {
    const run = { ...begin({ seed: 'THREAD' }), enemyHp: 9999, relics: ['clockwork-key', 'carving-knife', 'mourning-locket'].map(curio) };
    const once = discardCards(run, first(run, 3)).run;
    const twice = discardCards(once, first(once)).run;
    saveRun(twice, false);
    const resumed = loadRun(false);
    assert.equal(resumed.discardedFaces, twice.discardedFaces);
    const wound = discardCards(resumed, first(resumed)).run;
    assert.equal(wound.turnsLeft, 5);
    assert.equal(wound.template.length, 50);
  });

  test('a shop keeps sold slots, prices, finishes, and crate contents', () => {
    const shop = openShop(win(begin({ seed: 'SHOP' })).run, unlocked).run;
    const item = { ...curio('sundial'), cost: 13, finish: 'weightless' };
    saveRun({ ...shop, shopRelics: [null, item], crate: { cost: 5, items: [item] } }, false);
    const restored = loadRun(false);
    assert.equal(restored.phase, 'shop');
    assert.deepEqual(restored.shopRelics, [null, item]);
    assert.deepEqual(restored.crate.items, [item]);
  });

  test('a Sandbox loss clears its slot without overwriting the regular game', () => {
    const regular = begin({ seed: 'REGULAR' });
    const sandbox = begin({ seed: 'SANDBOX' });
    saveRun(regular, false);
    saveRun(sandbox, true);
    assert.equal(loadRun(true).seed, sandbox.seed);
    assert.equal(loadRun(false).seed, regular.seed);
    const defeat = playCards({ ...sandbox, enemyHp: 9999, turnsLeft: 1 }, first(sandbox)).run;
    saveRun(defeat, true);
    assert.equal(loadRun(true), null);
    assert.deepEqual(loadRun(false).hand, regular.hand);
  });

  test('a Daily Deal and the player\'s own run never end each other', () => {
    const own = begin({ seed: 'OWN' });
    const daily = begin({ seed: 'DAILY', dailyDate: '2026-12-27' });
    for (const sandbox of [false, true]) {
      saveRun(own, sandbox);
      saveRun(daily, sandbox);
      assert.equal(loadRun(sandbox).seed, 'OWN');
      assert.equal(loadRun(sandbox, true).seed, 'DAILY');
      saveRun({ ...daily, phase: 'defeat' }, sandbox);
      assert.equal(loadRun(sandbox, true), null);
      assert.equal(loadRun(sandbox).seed, 'OWN');
      saveRun(daily, sandbox);
      clearRun(sandbox);
      assert.equal(loadRun(sandbox), null);
      assert.equal(loadRun(sandbox, true).seed, 'DAILY');
    }
  });

  test('a Daily Deal from the shared save moves to its own, and never over another', () => {
    const daily = begin({ seed: 'OLD', dailyDate: '2026-12-26' });
    saveRun(daily, false);
    const raw = localStorage.getItem('curiosa.daily');
    localStorage.removeItem('curiosa.daily');
    localStorage.setItem('curiosa.run', raw);
    assert.equal(loadRun(false), null);
    assert.equal(loadRun(false, true).seed, 'OLD');
    assert.equal(localStorage.getItem('curiosa.run'), null);

    saveRun(begin({ seed: 'NEW', dailyDate: '2026-12-27' }), false);
    localStorage.setItem('curiosa.run', raw);
    assert.equal(loadRun(false), null);
    assert.equal(loadRun(false, true).seed, 'NEW');
    clearRun(false, true);
    assert.equal(loadRun(false, true), null, 'ending the current Daily must not revive the older one');
  });

  test('a Daily Deal that cannot be moved stays where it was', () => {
    saveRun(begin({ seed: 'FULL', dailyDate: '2026-12-26' }), false);
    const raw = localStorage.getItem('curiosa.daily');
    localStorage.removeItem('curiosa.daily');
    localStorage.setItem('curiosa.run', raw);
    const set = localStorage.setItem.bind(localStorage);
    localStorage.setItem = (key, value) => {
      if (key === 'curiosa.daily') throw new Error('quota exceeded');
      set(key, value);
    };
    assert.equal(loadRun(false, true)?.seed, 'FULL');
    saveRun(begin({ seed: 'OWN' }), false);
    assert.equal(isSessionOnly(false), true);
    clearRun(false);
    assert.equal(isSessionOnly(false), false);
    assert.equal(localStorage.getItem('curiosa.run'), raw);
    clearRun(false, true);
    assert.equal(loadRun(false, true), null);
  });

  test('a damaged regular save cannot hide a healthy Daily Deal', () => {
    saveRun(begin({ seed: 'DAILY', dailyDate: '2026-12-27' }), false);
    localStorage.setItem('curiosa.run', '{"dailyDate":');
    assert.equal(loadRun(false), null);
    assert.equal(loadRun(false, true)?.seed, 'DAILY');
  });

  test('victory resumes into Endless, defeat clears only the run', () => {
    const profile = { ...newProfile(), omen: 1 };
    saveProfile(profile);
    const run = begin({ seed: 'FINAL' });
    saveRun(win({ ...run, encounterIndex: 8 }).run, false);
    assert.equal(continueEndless(loadRun(false), unlocked).run.encounters.length, 12);
    const defeat = playCards({ ...run, enemyHp: 9999, turnsLeft: 1 }, first(run)).run;
    saveRun(defeat, false);
    assert.equal(loadRun(false), null);
    assert.deepEqual(loadProfile(), profile);
  });

  test('old saves merge secret levels, migrate bargains and drop retired inventory', () => {
    saveRun(begin(), false);
    const old = JSON.parse(localStorage.getItem('curiosa.run'));
    Object.assign(old, {
      phase: 'shop', shopPreparation: 'duelist', pokerLevels: { flush_house: 4, full_house: 2 },
      crate: { kind: 'tome', cost: 5, items: null, tomes: ['flush_house', 'pair'] },
      shrineOffers: [{ patternKey: 'flush_house', cost: 4 }], satchel: ['missing', 'whetstone'],
      relics: [{ id: 'missing' }], shopRelics: [{ id: 'missing' }, null],
    });
    localStorage.setItem('curiosa.run', JSON.stringify(old));
    const restored = loadRun(false);
    assert.equal(restored.event, 'duelist');
    assert.deepEqual(restored.pokerLevels, { full_house: 4 });
    assert.equal(restored.shrineOffers[0].patternKey, 'full_house');
    assert.deepEqual(restored.crate.tomes, ['full_house', 'pair']);
    assert.deepEqual(restored.satchel, ['whetstone']);
    assert.deepEqual(restored.relics, []);
    assert.deepEqual(restored.shopRelics, [null, null]);
  });

  test('a run saved when elites were a tier of their own carries on', () => {
    saveRun(begin(), false);
    const old = JSON.parse(localStorage.getItem('curiosa.run'));
    const { second: _second, ...rest } = old.encounters[1];
    old.encounters[1] = { ...rest, tier: 'elite' };
    localStorage.setItem('curiosa.run', JSON.stringify(old));
    const restored = loadRun(false);
    assert.deepEqual([restored.encounters[1].tier, restored.encounters[1].second], ['normal', true]);
    assert.equal(restored.encounters[0].second, undefined);
  });

  test('a run saved while choosing between two opponents goes back to its shop', () => {
    const shop = openShop(win(begin({ seed: 'CHOICE' })).run, unlocked).run;
    saveRun({ ...shop, event: null }, false);
    const old = JSON.parse(localStorage.getItem('curiosa.run'));
    Object.assign(old, { rival: { ...old.encounters[1], id: 'mire-toad' }, rivalChosen: true, choosingFight: true, skipReward: 'crate' });
    delete old.runStats.wagersWon;
    old.runStats.finalPlayWins = 3;
    localStorage.setItem('curiosa.run', JSON.stringify(old));
    const restored = loadRun(false);
    assert.equal(restored.phase, 'shop');
    for (const gone of ['rival', 'rivalChosen', 'choosingFight', 'skipReward']) assert.ok(!(gone in restored), gone);
    assert.equal(restored.runStats.wagersWon, 3, "Gambler's Mark keeps what it had gained");
    assert.ok(!('finalPlayWins' in restored.runStats));
    assert.equal(startFight(restored).encounters[1].id, shop.encounters[1].id);
  });

  test('unreadable and incompatible saves are ignored without destroying them', () => {
    saveRun(begin(), false);
    const valid = JSON.parse(localStorage.getItem('curiosa.run'));
    for (const change of [
      { version: 99 }, { encounters: [{ id: 'retired' }] }, { template: [{}] }, { phase: 'defeat' },
      { deck: 'constructor' }, { hand: [null] }, { drawPile: [{ ...valid.hand[0], rank: 20 }] },
      { discardPile: [{ ...valid.hand[0], element: 'unknown' }] }, { shrineOffers: [{ patternKey: 'retired' }] },
      { crate: { tomes: ['unknown'] } }, { specimen: { card: {} } }, { shopSample: [null] },
    ]) {
      const raw = JSON.stringify({ ...valid, ...change });
      localStorage.setItem('curiosa.run', raw);
      assert.equal(loadRun(false), null, JSON.stringify(change));
      assert.equal(localStorage.getItem('curiosa.run'), raw);
    }
    localStorage.setItem('curiosa.run', '{');
    localStorage.setItem('curiosa.profile', '{');
    assert.equal(loadRun(false), null);
    assert.deepEqual(loadProfile(), newProfile());
  });

  test('a failed write marks session-only progress until saving succeeds', () => {
    const run = begin({ seed: 'RETRY' });
    const set = localStorage.setItem.bind(localStorage);
    localStorage.setItem = () => { throw new Error('quota exceeded'); };
    saveRun(run, false);
    assert.equal(isSessionOnly(false), true);
    assert.equal(isSessionOnly(true), false);
    localStorage.setItem = set;
    saveRun(run, false);
    assert.equal(isSessionOnly(false), false);
    assert.equal(loadRun(false).seed, run.seed);
  });
});
