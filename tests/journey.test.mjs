import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { EVENTS, EVENT_LIST, favoredHand, pickEvent } from '../src/game/events.ts';
import { withFinish } from '../src/game/finishes.ts';
import { RELIC_POOL } from '../src/game/data.ts';
import { STARTING_CURIOS, applyEvent, completeProfile, dailyOn, dailyRecord, dailyStreak, newProfile, parseProfile } from '../src/game/progress.ts';
import { dailyDeal, enteredSeed, generateSeed, seedAttunement } from '../src/game/rng.ts';
import { actName } from '../src/game/rules.ts';
import {
  WAGER_SECOND_GOLD_BONUS, WAGER_GOLD_BONUS, answerEvent, continueEndless, discardCards,
  enemyOf, enterFight, formatRunSummary, openCrate, openShop, passEvent, playCards, rerollShop, rulesOf,
  startFight, startRun, takeTrophy, leaveTrophy,
} from '../src/game/run.ts';
import { begin, first, seeded, unlocked, win } from './run-fixtures.mjs';
import { curio } from './fixtures.mjs';

test('seeded runs deal the same encounters, opening hand, and draws', () => {
  const opts = { deck: 'vellum', omen: 0, curios: STARTING_CURIOS, traits: true, seed: 'curiosa-42' };
  const a = startRun(opts);
  const b = startRun(opts);
  assert.equal(a.seed, 'CURIOSA-42');
  assert.deepEqual(a.encounters.map((e) => e.id), b.encounters.map((e) => e.id));
  assert.deepEqual(a.hand.map((c) => `${c.element}-${c.rank}`), b.hand.map((c) => `${c.element}-${c.rank}`));
  const nextA = discardCards(a, first(a, 2)).run;
  const nextB = discardCards(b, first(b, 2)).run;
  assert.deepEqual(nextA.hand.map((c) => `${c.element}-${c.rank}`), nextB.hand.map((c) => `${c.element}-${c.rank}`));
});

test('continueEndless extends a victorious run into Act IV+ and updates the ledger', () => {
  let run = begin({ traits: true });
  run = { ...run, encounterIndex: run.encounters.length - 1, enemyHp: 1 };
  const won = playCards(run, first(run, 1), seeded());
  assert.equal(won.run.phase, 'victory');

  let profile = won.events.reduce((p, e) => applyEvent(p, e).profile, newProfile());
  assert.equal(profile.stats.wins, 1);
  assert.equal(profile.stats.bestStreak, 1);
  assert.ok(profile.stats.bestHand && profile.stats.bestHand.damage > 0);
  assert.equal(profile.stats.history?.length, 1);
  assert.equal(profile.stats.history[0].won, true);

  const endlessShop = continueEndless(won.run, unlocked, seeded());
  assert.ok(endlessShop);
  assert.equal(endlessShop.run.phase, 'shop');
  assert.equal(endlessShop.run.endless, true);
  assert.equal(endlessShop.run.encounters.length, 12);
  assert.equal(endlessShop.run.encounters[9].act, 3);
  assert.equal(actName(3), 'Act IV');
  const carried = continueEndless({ ...won.run, unlocks: [{ kind: 'curio', id: 'sundial', name: 'Dawn Dial' }] }, unlocked, seeded());
  assert.deepEqual(carried.run.unlocks, [], 'the win already announced them');

  const act4 = startFight(endlessShop.run, 9, seeded());
  profile = enterFight(act4).events.reduce((p, e) => applyEvent(p, e).profile, profile);
  assert.equal(profile.stats.history[0].act, 4, 'the win keeps Act IV even if the player stops here');
  const lost = playCards({ ...act4, enemyHp: 99999, turnsLeft: 1 }, first(act4, 1), seeded());
  assert.equal(lost.run.phase, 'defeat');
  profile = lost.events.reduce((p, e) => applyEvent(p, e).profile, profile);
  assert.equal(profile.stats.bestAct, 4);
  assert.equal(profile.stats.streak, 1, 'losing in Endless keeps the win streak intact');
  assert.equal(profile.stats.history[0].act, 4);
});

test('dailyDeal is deterministic for a date and records daily clears', () => {
  const day = new Date(2026, 11, 21);
  const a = dailyDeal(day);
  const b = dailyDeal(new Date(2026, 11, 21));
  assert.deepEqual(a, b);
  assert.equal(a.dateKey, '2026-12-21');
  assert.equal(a.seed, 'DAILY-20261221');

  let run = startRun({
    deck: a.deck,
    omen: a.omen,
    seed: a.seed,
    dailyDate: a.dateKey,
    curios: STARTING_CURIOS,
    traits: true,
  });
  run = { ...run, encounterIndex: run.encounters.length - 1, enemyHp: 1 };
  const won = playCards(run, first(run, 1));
  const profile = won.events.reduce((p, e) => applyEvent(p, e).profile, newProfile());
  assert.deepEqual(profile.stats.dailyClears, ['2026-12-21']);
  assert.ok(profile.enemies.includes(enemyOf(run).id), 'defeating an opponent records it in the Bestiary');
  assert.equal(profile.stats.history[0].dailyDate, '2026-12-21');
});

test('formatRunSummary formats a spoiler-free shareable summary', () => {
  let run = startRun({ deck: 'vellum', omen: 2, seed: 'TEST-1234', dailyDate: '2026-12-21', curios: STARTING_CURIOS, traits: true });
  run = { ...run, encounterIndex: run.encounters.length - 1, enemyHp: 1, relics: [RELIC_POOL[0]] };
  const won = playCards(run, first(run, 1));
  const summary = formatRunSummary(won.run);
  assert.match(summary, /Daily Deal 2026-12-21/);
  assert.match(summary, /Vellum Deck \(Omen II\): Victory \(Act III\)/);
  assert.match(summary, /1 Curio \(Pyre Heart\)/);
  assert.match(summary, /Seed TEST-1234/);
  const huge = { ...won.run, runStats: { ...won.run.runStats, bestDamage: 1234567 } };
  assert.match(formatRunSummary(huge), /Best hand 1,234,567/, 'digits are grouped as they are on the table');
});

test('a seed deals the same Lodestone Deck every time, and a replay keeps its traits', () => {
  const options = { deck: 'lodestone', omen: 0, curios: STARTING_CURIOS, traits: true };
  const a = startRun({ ...options, seed: 'ABCD-EFGH' });
  const b = startRun({ ...options, seed: ' abcd-efgh ' });
  assert.deepEqual(b.template, a.template);
  assert.deepEqual(b.encounters, a.encounters);
  assert.deepEqual(b.hand, a.hand);
  const element = seedAttunement('abcd-efgh');
  assert.equal(a.template.filter((c) => c.element === element).length, 18, 'the element shown before the run is the one dealt');
  assert.equal(new Set(Array.from({ length: 60 }, (_, i) => seedAttunement(`SEED-${i}`))).size, 4);

  const plain = startRun({ ...options, traits: false, seed: a.seed });
  const last = { ...plain, encounterIndex: plain.encounters.length - 1, enemyHp: 1 };
  const won = playCards(last, first(last, 1)).events.find((e) => e.type === 'run-won');
  const ready = { ...newProfile(), mechanics: ['apothecary', 'tomes', 'traits'], stats: { ...newProfile().stats, wins: 1 } };
  const { profile } = applyEvent(ready, won);
  assert.ok(!profile.mechanics.includes('omens'), 'Omens need a win against enemy traits');
  assert.equal(profile.stats.history[0].traits, false);
  assert.equal(parseProfile(JSON.parse(JSON.stringify(profile))).stats.history[0].traits, false);
  assert.ok(applyEvent(ready, { ...won, traits: true }).profile.mechanics.includes('omens'));
});

test('leaving a shop leads straight to the fight in the lineup', () => {
  const won = win(begin({ traits: true, seed: 'STRAIGHT' }));
  const { run: shop } = openShop(won.run, unlocked);
  assert.equal(shop.freeRerollAvailable, false, 'only House Favor gives a free reroll');
  const met = startFight(shop);
  assert.equal(enemyOf(met).id, won.run.encounters[1].id);
  assert.equal(met.encounterIndex, 1);
  assert.ok(!met.wageredFight);
});

test("Gambler's Mark grows only when Raised Stakes are won", () => {
  const run = { ...begin(), enemyHp: 1 };
  const plain = playCards(run, first(run, 1)).run;
  assert.equal(plain.runStats.wagersWon, 0);
  const wagered = { ...run, wageredFight: true };
  const won = playCards(wagered, first(wagered, 1));
  assert.equal(won.run.runStats.wagersWon, 1);
  assert.equal(won.events.find((e) => e.type === 'fight-won').wagersWon, 1);
});

test('the Daily Deal keeps the best of each day, and counts days cleared in a row', () => {
  let profile = newProfile();
  const end = (type, dailyDate, more = {}) => {
    ({ profile } = applyEvent(profile, { type, deck: 'vellum', omen: 0, act: 1, bestDamage: 10, dailyDate, ...more }));
  };
  end('run-lost', '2026-12-30', { act: 2, bestDamage: 400 });
  end('run-lost', '2026-12-30', { bestDamage: 900 });
  assert.deepEqual(dailyOn(profile, '2026-12-30'), { date: '2026-12-30', tries: 2, won: false, act: 2, bestDamage: 900 });
  assert.equal(dailyStreak(profile, '2026-12-30'), 0);
  assert.equal(dailyRecord(profile, '2026-12-30'), 'Best of 2 tries, Act II');
  end('run-won', '2026-12-30', { act: 3 });
  end('run-won', '2026-12-31', { act: 3 });
  assert.equal(dailyStreak(profile, '2027-01-01'), 2, 'today is still open');
  end('run-won', '2027-01-01', { act: 3 });
  end('run-lost', '2027-01-01', { act: 5, endless: true });
  assert.equal(dailyStreak(profile, '2027-01-01'), 3);
  assert.equal(dailyOn(profile, '2027-01-01').tries, 1);
  assert.equal(dailyRecord(profile, '2027-01-01'), 'Cleared 3 days running');
  assert.equal(dailyRecord(profile, '2027-01-02'), undefined, 'nothing to say until it has been tried');
  assert.equal(dailyStreak(profile, '2027-01-03'), 0);
  assert.deepEqual(parseProfile(JSON.parse(JSON.stringify(profile))).stats.dailies, profile.stats.dailies);
});

test('a seed copied by hand deals the same run with or without its hyphen', () => {
  const seed = generateSeed(seeded());
  for (const typed of [seed, seed.toLowerCase(), seed.replace('-', ''), ` ${seed.replace('-', ' ')} `]) assert.equal(enteredSeed(typed), seed);
  assert.equal(enteredSeed('daily-20261225'), 'DAILY-20261225');
  assert.equal(enteredSeed('my own seed'), 'MYOWNSEED');
  assert.equal(enteredSeed('  '), '');
});

test('everyone met asks for something, says what came of it, and can be passed', () => {
  const beaten = openShop(win({ ...begin(), encounterIndex: 2 }).run, unlocked, seeded(33)).run;
  const shop = { ...beaten, gold: 20, relics: [RELIC_POOL.find((r) => r.rarity === 'common')], pokerLevels: { pair: 3 }, runStats: { ...beaten.runStats, hands: { pair: 4 } } };
  for (const event of EVENT_LIST) {
    const met = { ...shop, event: event.id };
    assert.ok(event.able?.(met) ?? true);
    event.choices(met).forEach((choice, i) => {
      const { run, outcome } = answerEvent(met, i, unlocked, seeded(34));
      assert.equal(run.event, null, event.id);
      assert.ok(outcome && choice.rule);
      assert.notDeepEqual({ ...run, event: event.id, rngState: 0 }, { ...met, rngState: 0 }, `${event.id} changes something`);
    });
    const passed = passEvent(met).run;
    assert.deepEqual({ ...passed, event: event.id }, met);
  }
  const duel = answerEvent({ ...shop, event: 'duelist' }, 0, unlocked, seeded(35)).run;
  assert.ok(duel.encounters[duel.encounterIndex + 1].maxHp > shop.encounters[shop.encounterIndex + 1].maxHp);
  assert.equal(duel.pokerLevels.pair, 5);
  assert.equal(answerEvent({ ...shop, event: 'library', gold: 4 }, 0, unlocked).outcome, '', 'a lesson has to be paid for');
});

test('nobody is met who has nothing to offer', () => {
  const beaten = openShop(win({ ...begin(), encounterIndex: 2 }).run, unlocked, seeded(33)).run;
  const broke = { ...beaten, event: null, met: [], gold: 4, relics: [], pokerLevels: {} };
  assert.ok(EVENTS.library.choices(broke).every((c) => c.closed));
  const picks = (run) => Array.from({ length: 50 }, (_, i) => pickEvent(run, false, () => i / 50));
  assert.ok(!picks(broke).includes('library'));
  assert.ok(picks({ ...broke, gold: 5 }).includes('library'));
  assert.ok(picks({ ...broke, pokerLevels: { [favoredHand(broke)]: 2 } }).includes('library'));
});

test('every event has a portrait of its own', () => {
  for (const { id } of EVENT_LIST) {
    assert.ok(existsSync(new URL(`../src/assets/events/${id}.webp`, import.meta.url)), `${id} has no portrait`);
  }
});

test('the Collector gives nothing the shop is selling, and asks for nothing that takes no slot', () => {
  const shop = openShop(win(begin({ seed: 'COLLECT-1' })).run, unlocked).run;
  const [first, second] = RELIC_POOL.filter((r) => r.rarity === 'rare');
  const common = curio('gilded-egg');
  const rares = { ...unlocked, curios: [first.id, second.id] };
  const at = { ...shop, event: 'collector', relics: [common], shopRelics: [first, null], runStats: { ...shop.runStats, eggBonus: 9 } };
  for (let seed = 1; seed < 8; seed++) {
    const { run } = answerEvent(at, 0, rares, seeded(seed));
    assert.deepEqual(run.relics.map((r) => r.id), [second.id]);
    assert.equal(run.runStats.eggBonus, 0);
  }
  const light = { ...at, relics: [withFinish(common, 'weightless')] };
  assert.equal(EVENTS.collector.able(light), false);
  assert.equal(answerEvent(light, 0, rares).run, light);
});

test('formatRunSummary names the active Curator Challenge', () => {
  const challengeRun = begin({ challenge: 'minimalist', seed: 'MIN-1' });
  assert.match(formatRunSummary(challengeRun), /^Curiosa\nMinimalist:/);
});

test('Daily catalogue is identical across profiles, including opening gifts, crates and restocks', () => {
  const starter = newProfile();
  const veteran = completeProfile();
  for (const deck of ['lodestone', 'reliquary', 'porcelain']) {
    const play = profile => {
      const run = begin({ deck, seed: 'DAILY-20261226', dailyDate: '2026-12-26', traits: profile.mechanics.includes('traits'), curios: profile.curios });
      const shop = openShop({ ...run, encounterIndex: 2, enemyHp: 0, gold: 40 }, profile).run;
      assert.ok(shop.crate, 'a boss leaves one');
      return [run, shop, openCrate(shop, profile).run, rerollShop(shop, profile).run];
    };
    assert.deepEqual(play(starter), play(veteran));
  }
});

test('Daily meetings use the shared pool while unversioned saves keep personal shops', () => {
  const starter = newProfile();
  const veteran = completeProfile();
  const daily = begin({ seed: 'REPLAY', dailyDate: '2026-12-26', traits: true });
  const { dailyPool, ...legacy } = daily;
  assert.equal(dailyPool, 1);
  const ordinary = openShop({ ...legacy, enemyHp: 0 }, starter).run;
  assert.equal(ordinary.apothecary.length, 0);
  assert.ok(ordinary.shopRelics.every(item => !item || starter.curios.includes(item.id)));
  const shop = openShop({ ...daily, enemyHp: 0 }, starter).run;
  const meeting = { ...shop, event: 'collector', relics: [RELIC_POOL.find(r => r.rarity === 'common')] };
  const traded = answerEvent(meeting, 0, starter);
  assert.equal(traded.run.relics[0].rarity, 'rare');
  assert.deepEqual(traded, answerEvent(meeting, 0, veteran));
});

test('All In raises the stakes, which pay extra and bring a Specimen', () => {
  const plain = begin({ traits: true, seed: 'STAKES' });
  const fight = begin({ traits: true, seed: 'STAKES', challenge: 'all-in' });
  assert.ok(fight.wageredFight);
  assert.equal(enemyOf(fight).maxHp, Math.round((enemyOf(plain).maxHp * 1.4) / 10) * 10);
  assert.equal(enemyOf(fight).traits.length, enemyOf(plain).traits.length + 1);
  const shop = openShop(win(fight).run, unlocked);
  assert.equal(shop.bounty.wagerBonus, WAGER_GOLD_BONUS);
  assert.equal(shop.run.specimen.cost, 0, 'winning a raised fight brings a Specimen');
  assert.equal(rerollShop({ ...shop.run, gold: 20 }, unlocked).run.specimen, shop.run.specimen, 'which a reroll leaves alone');
  assert.equal(shop.run.crate, null, 'only bosses leave a crate');

  const second = startFight(shop.run);
  assert.ok(second.wageredFight);
  assert.equal(enemyOf(second).maxHp, Math.round((shop.run.encounters[1].maxHp * 1.35) / 10) * 10);
  const after = openShop(win(second).run, unlocked);
  assert.equal(after.bounty.wagerBonus, WAGER_SECOND_GOLD_BONUS);
  assert.ok(after.run.specimen, 'winning a raised second fight guarantees a Specimen');
  assert.ok(!startFight({ ...after.run, trophy: null }).wageredFight, 'a Boss is never raised');

  // A bet in an older save still stands.
  const older = startFight({ ...openShop(win(plain).run, unlocked).run, wagerNext: true });
  assert.ok(older.wageredFight && !older.wagerNext);
});

test('an act\'s second fight leaves three changes, and one can be made to the deck', () => {
  const beaten = win({ ...begin(), encounterIndex: 1 }).run;
  assert.equal(openShop(beaten, { ...unlocked, mechanics: [] }).run.trophy, null, 'not before the Apothecary');
  assert.equal(openShop(win(begin()).run, unlocked).run.trophy, null, 'the first leaves nothing');
  const shop = openShop(beaten, unlocked).run;
  assert.equal(shop.trophy.length, 3);
  assert.equal(new Set(shop.trophy).size, 3);
  assert.equal(shop.event, null, 'nobody is met on the same way');
  const at = { ...shop, trophy: ['molten-glass', 'whetstone', 'quicksilver'] };
  const uids = at.shopSample.map((c) => c.uid);
  const glass = takeTrophy(at, 0, uids.slice(0, 2)).run;
  assert.equal(glass.template.filter((c) => c.treatment === 'crystal').length, 2);
  assert.equal(glass.trophy, null);
  assert.equal(glass.gold, at.gold);
  assert.deepEqual(glass.runStats.reagentsUsed, at.runStats.reagentsUsed, 'a prize is not a reagent used');
  assert.equal(takeTrophy(at, 2, uids.slice(0, 2)).run.template.length, at.template.length + 2);
  assert.equal(takeTrophy(at, 0, []).run, at);
  assert.equal(takeTrophy(at, 0, ['not-laid-out']).run, at);
  assert.deepEqual(leaveTrophy(at).run, { ...at, trophy: null });
});

test('Boss bargains trade hand size or cards for shelf space or gold', () => {
  const base = begin();
  const bossWon = win({ ...base, encounterIndex: 2 }).run;
  const bossShop = openShop(bossWon, unlocked, seeded(24)).run;
  assert.ok(EVENTS[bossShop.event].boss);
  const vellumShop = { ...bossShop, event: 'aether-vellum' };
  const afterVellum = answerEvent(vellumShop, 0, unlocked, seeded(25)).run;
  assert.equal(afterVellum.event, null);
  assert.equal(rulesOf(afterVellum).maxCurios, rulesOf(bossShop).maxCurios + 1);
  assert.equal(afterVellum.handSizeMod, -1);

  const crucibleShop = { ...bossShop, event: 'crucible', gold: 5 };
  const afterCrucible = answerEvent(crucibleShop, 0, unlocked, seeded(26)).run;
  assert.equal(afterCrucible.gold, 17);
  assert.equal(afterCrucible.template.length, crucibleShop.template.length - 3);
});

test('Endless credits its banked victory even after the other save slot finishes the same seed', () => {
  const base = { deck: 'vellum', omen: 0, seed: 'DAILY-20261221', traits: true };
  const daily = { ...base, dailyDate: '2026-12-21' };
  const challenge = { ...base, challenge: 'minimalist' };
  let profile = applyEvent(newProfile(), { ...challenge, type: 'run-won', finalHand: 'pair' }).profile;
  profile = applyEvent(profile, { ...daily, type: 'run-won', finalHand: 'flush' }).profile;
  profile = parseProfile(JSON.parse(JSON.stringify(profile)));
  const finish = (attempt, act, bestDamage) => {
    profile = applyEvent(profile, { ...attempt, type: 'run-lost', endless: true, act, bestDamage }).profile;
  };
  profile = applyEvent(profile, { ...daily, type: 'act-reached', endless: true, act: 4, bestDamage: 400 }).profile;
  assert.equal(dailyOn(profile, daily.dailyDate).act, 4);
  finish(challenge, 5, 900);
  finish(daily, 4, 500);
  assert.deepEqual(profile.stats.history.map(r => [r.finalHand, r.act, r.bestDamage]), [['flush', 4, 500], ['pair', 5, 900]]);
  assert.deepEqual(profile.stats.challengeClears, ['minimalist']);
  assert.equal(profile.stats.wins, 2);
  assert.equal(profile.stats.streak, 2);
  assert.equal(dailyOn(profile, daily.dailyDate).tries, 1);
});

test('the Alchemist gilds only cards that are not Gilded yet', () => {
  const shop = openShop(win(begin()).run, unlocked, seeded()).run;
  const lay = (gilded) => {
    const uids = shop.shopSample.slice(0, gilded).map((c) => c.uid);
    const gild = (c) => (uids.includes(c.uid) ? { ...c, treatment: 'gilded' } : c);
    return { ...shop, event: 'transmutation', gold: 20, template: shop.template.map(gild), shopSample: shop.shopSample.map(gild) };
  };
  const gilded = (run) => run.template.filter((c) => c.treatment === 'gilded').length;
  for (let seed = 1; seed < 12; seed++) {
    const { run, outcome } = answerEvent(lay(3), 1, unlocked, seeded(seed));
    assert.equal(gilded(run), 5);
    assert.equal(outcome, '2 cards are now Gilded.');
  }
  const full = lay(5);
  assert.equal(answerEvent(full, 1, unlocked).run, full, 'with nothing left to gild it takes no gold');
});
