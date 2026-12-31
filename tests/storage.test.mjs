import assert from 'node:assert/strict';
import test, { describe, beforeEach } from 'node:test';
import { clearRun, isSessionOnly, loadProfile, loadRun, logMove, logRun, playLogText, saveProfile, saveRun, serializeRun } from '../src/storage.ts';
import { DEFAULT_PREFERENCES, loadPreferences, savePreferences } from '../src/preferences.ts';
import { newProfile } from '../src/game/progress.ts';
import { discardCards, keepOpening, moveCard, openShop, playCards, scoreCards, startFight } from '../src/game/run.ts';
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

  test('the first Curios wait through a reload, and a restart lays out the same ones', () => {
    const run = begin({ seed: 'RESTART', deck: 'reliquary', opening: true });
    saveRun(run, false);
    const saved = loadRun(false);
    assert.deepEqual(saved.opening, run.opening);
    assert.deepEqual(keepOpening(saved, run.opening.slice(1)).run.hand, keepOpening(run, run.opening.slice(1)).run.hand);
    const again = begin({ seed: 'RESTART', deck: 'reliquary', opening: true });
    assert.deepEqual([again.opening, again.encounters], [run.opening, run.encounters]);

    // One this version no longer knows can't be kept, and a run left with too few goes straight to its fight.
    saveRun({ ...run, opening: ['gone', ...run.opening.slice(1)] }, false);
    assert.deepEqual(loadRun(false).opening, run.opening.slice(1));
    saveRun({ ...run, opening: ['gone', 'lost', run.opening[0]] }, false);
    assert.equal(loadRun(false).opening, undefined);
    saveRun({ ...run, opening: undefined, relics: [curio('lone-wolf')], reliquaryPool: ['bloodstone-ring'] }, false);
    assert.deepEqual(loadRun(false).relics.map((r) => r.id), ['lone-wolf'], 'a Reliquary run dealt its Curio by an older version keeps it');
  });

  test('resuming mid-fight preserves the next deal, Curio effects and shop rolls', () => {
    const run = begin({ seed: 'RESUME', deck: 'nacre' });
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

  test('a Daily Deal left unfinished goes on as the player\'s run once there is room for it', () => {
    const daily = serializeRun({ ...begin({ seed: 'DAILY' }), dailyDate: '2026-12-27', dailyPool: 1 });
    localStorage.setItem('curiosa.daily', daily);
    saveRun(begin({ seed: 'OWN' }), false);
    assert.equal(loadRun(false).seed, 'OWN');
    assert.equal(localStorage.getItem('curiosa.daily'), daily, 'it waits');
    clearRun(false);
    const taken = loadRun(false);
    assert.equal(taken.seed, 'DAILY');
    assert.ok(!('dailyDate' in taken) && !('dailyPool' in taken));
    assert.equal(localStorage.getItem('curiosa.daily'), null);
    clearRun(false);
    localStorage.setItem('curiosa.daily', serializeRun({ ...begin({ seed: 'WON' }), phase: 'victory' }));
    assert.equal(loadRun(false), null, 'a won deal has nothing left to play');
  });

  test('a saved run keeps its bosses\' traits and drops everyone else\'s', () => {
    const run = begin({ seed: 'TRAITS' });
    const encounters = run.encounters.map((e) => ({ ...e, traits: e.isBoss ? ['warded'] : ['crowding'] }));
    encounters[2] = { ...encounters[2], traits: ['fickle'] };
    localStorage.setItem('curiosa.run', serializeRun({ ...run, encounters }));
    const loaded = loadRun(false);
    assert.deepEqual(loaded.encounters.flatMap((e) => e.traits), ['embrace']);
    assert.ok(!('traits' in loaded));
  });

  test('a fight saved before the opponents were reworked goes on with their new ways', () => {
    const run = begin({ seed: 'OLD' });
    const old = { ...run, threat: 'brace', braced: true, marked: undefined, ailing: { kind: 'fogged', ids: [run.hand[0].id] } };
    localStorage.setItem('curiosa.run', serializeRun({ ...old, encounters: run.encounters.map((e) => (e.isBoss ? { ...e, traits: ['fickle', 'austere', 'exacting', 'dull'] } : e)) }));
    const loaded = loadRun(false);
    assert.deepEqual([loaded.threat, loaded.ailing, loaded.hand.length], [null, undefined, run.hand.length]);
    assert.deepEqual(loaded.encounters[2].traits, ['embrace', 'snowfall', 'ravenous', 'rockslide']);
    assert.ok(playCards(loaded, [loaded.hand[0].id]));
  });

  test('a run that had bought Charters gets their price back, once', () => {
    const shop = openShop(win(begin()).run, unlocked).run;
    localStorage.setItem('curiosa.run', serializeRun({ ...shop, gold: 5, charters: ['extra-hand', 'free-reroll'], shopCharter: 'deep-tomes', charterAct: 0, freeRerollAvailable: true }));
    const loaded = loadRun(false);
    assert.equal(loaded.gold, 19);
    assert.ok(!('charters' in loaded) && !('shopCharter' in loaded));
    saveRun(loaded, false);
    assert.equal(loadRun(false).gold, 19);
  });

  test('a win waits for its ending to be left, defeat clears only the run', () => {
    const profile = { ...newProfile(), omen: 1 };
    saveProfile(profile);
    const run = begin({ seed: 'FINAL' });
    saveRun(win({ ...run, encounterIndex: 8 }).run, false);
    assert.equal(loadRun(false).phase, 'victory');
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
      shrineOffers: [{ patternKey: 'flush_house', cost: 4 }], satchel: ['missing', 'whetstone'], trophy: ['missing'],
      relics: [{ id: 'missing' }], shopRelics: [{ id: 'missing' }, null],
    });
    localStorage.setItem('curiosa.run', JSON.stringify(old));
    const restored = loadRun(false);
    assert.equal(restored.event, 'duelist');
    assert.deepEqual(restored.pokerLevels, { full_house: 4 });
    assert.equal(restored.shrineOffers[0].patternKey, 'full_house');
    assert.deepEqual(restored.crate.tomes, ['full_house', 'pair']);
    assert.deepEqual(restored.satchel, ['whetstone']);
    assert.equal(restored.trophy, null, 'nothing left to choose from');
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
    localStorage.setItem('curiosa.run', JSON.stringify(old));
    const restored = loadRun(false);
    assert.equal(restored.phase, 'shop');
    for (const gone of ['rival', 'rivalChosen', 'choosingFight', 'skipReward']) assert.ok(!(gone in restored), gone);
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

  test('preferences migrate old audio switches, sanitize bad values, and survive storage errors', () => {
    assert.deepEqual(loadPreferences(), DEFAULT_PREFERENCES);

    localStorage.setItem('curiosa.preferences', JSON.stringify({ volume: 'low', ambience: false, shake: false }));
    const migrated = loadPreferences();
    assert.deepEqual(migrated.audio, { ...DEFAULT_PREFERENCES.audio, muted: false, master: 35, ambience: 0 });
    assert.deepEqual([migrated.shake, migrated.vibration, migrated.keywordReminders, migrated.bossLyrics], [false, true, true, true]);

    localStorage.setItem('curiosa.preferences', JSON.stringify({ sound: false }));
    assert.equal(loadPreferences().audio.muted, true);

    localStorage.setItem('curiosa.preferences', JSON.stringify({
      speed: 'ludicrous',
      audio: { muted: 1, master: Number.NaN, sfx: 40, ambience: 'loud', music: 60 },
      keys: { play: 'd' },
    }));
    const sanitized = loadPreferences();
    assert.equal(sanitized.speed, DEFAULT_PREFERENCES.speed);
    assert.deepEqual(sanitized.audio, { muted: true, master: DEFAULT_PREFERENCES.audio.master, sfx: 40, ambience: DEFAULT_PREFERENCES.audio.ambience, music: 60 });
    assert.equal(sanitized.keys.play, 'd');
    assert.equal(new Set(Object.values(sanitized.keys)).size, Object.keys(DEFAULT_PREFERENCES.keys).length);

    savePreferences({ ...DEFAULT_PREFERENCES, speed: 'turbo', largeText: true });
    assert.deepEqual([loadPreferences().speed, loadPreferences().largeText], ['turbo', true]);

    localStorage.setItem('curiosa.preferences', '{');
    assert.deepEqual(loadPreferences(), DEFAULT_PREFERENCES);

    localStorage.setItem = () => { throw new Error('quota exceeded'); };
    assert.doesNotThrow(() => savePreferences(DEFAULT_PREFERENCES));
  });
});
