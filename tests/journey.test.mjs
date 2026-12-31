import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { EVENTS, EVENT_LIST, favoredHand, pickEvent } from '../src/game/events.ts';
import { withFinish } from '../src/game/finishes.ts';
import { RELIC_POOL } from '../src/game/data.ts';
import { applyEvent, newProfile, parseProfile } from '../src/game/progress.ts';
import { seedAttunement } from '../src/game/rng.ts';
import { actName } from '../src/game/rules.ts';
import {
  answerEvent, discardCards,
  enemyOf, enterFight, formatRunSummary, openShop, passEvent, playCards, rulesOf,
  startFight, startRun, takeTrophy, leaveTrophy,
} from '../src/game/run.ts';
import { begin, first, seeded, unlocked, win } from './run-fixtures.mjs';
import { curio } from './fixtures.mjs';

test('seeded runs deal the same encounters, opening hand, and draws', () => {
  const opts = { deck: 'vellum', omen: 0, traits: true, seed: 'curiosa-42' };
  const a = startRun(opts);
  const b = startRun(opts);
  assert.equal(a.seed, 'CURIOSA-42');
  assert.deepEqual(a.encounters.map((e) => e.id), b.encounters.map((e) => e.id));
  assert.deepEqual(a.hand.map((c) => `${c.element}-${c.rank}`), b.hand.map((c) => `${c.element}-${c.rank}`));
  const nextA = discardCards(a, first(a, 2)).run;
  const nextB = discardCards(b, first(b, 2)).run;
  assert.deepEqual(nextA.hand.map((c) => `${c.element}-${c.rank}`), nextB.hand.map((c) => `${c.element}-${c.rank}`));
});

test('a run saved past Act III plays on and updates the ledger', () => {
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

  const endlessShop = openShop({ ...won.run, phase: 'playing', endless: true }, unlocked, seeded());
  assert.equal(endlessShop.run.phase, 'shop');
  assert.equal(endlessShop.run.endless, true);
  assert.equal(endlessShop.run.encounters.length, 12);
  assert.equal(endlessShop.run.encounters[9].act, 3);
  assert.equal(actName(3), 'Act IV');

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

test('defeating an opponent records it in the Bestiary', () => {
  const run = startRun({ deck: 'vellum', omen: 0, seed: 'BEASTS', traits: true });
  const won = playCards({ ...run, enemyHp: 1, ailing: undefined }, first(run, 1));
  const profile = won.events.reduce((p, e) => applyEvent(p, e).profile, newProfile());
  assert.ok(profile.enemies.includes(enemyOf(run).id));
});

test('formatRunSummary formats a spoiler-free shareable summary', () => {
  let run = startRun({ deck: 'vellum', omen: 2, seed: 'TEST-1234', traits: true });
  run = { ...run, encounterIndex: run.encounters.length - 1, enemyHp: 1, relics: [RELIC_POOL[0]] };
  const won = playCards(run, first(run, 1));
  const summary = formatRunSummary(won.run);
  assert.match(summary, /^Curiosa\n/);
  assert.match(summary, /Vellum Deck \(Omen II\): Victory \(Act III\)/);
  assert.match(summary, /1 Curio \(Pyre Heart\)/);
  assert.match(summary, /Seed TEST-1234/);
  const huge = { ...won.run, runStats: { ...won.run.runStats, bestDamage: 1234567 } };
  assert.match(formatRunSummary(huge), /Best hand 1,234,567/, 'digits are grouped as they are on the table');
});

test('a seed deals the same Lodestone Deck every time, and a replay keeps its traits', () => {
  const options = { deck: 'lodestone', omen: 0, traits: true };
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
});

test('All In has traits even before traits are met elsewhere', () => {
  assert.equal(enemyOf(begin({ challenge: 'all-in' })).traits.length, 1);
});

test("Gambler's Mark grows only when a fight is won on the Final Play", () => {
  const run = { ...begin(), enemyHp: 1 };
  assert.equal(playCards(run, first(run, 1)).run.runStats.finalPlayWins, 0);
  const last = { ...run, turnsLeft: 1 };
  assert.equal(playCards(last, first(last, 1)).run.runStats.finalPlayWins, 1);
  const lost = { ...last, enemyHp: 1e6 };
  assert.equal(playCards(lost, first(lost, 1)).run.runStats.finalPlayWins, 0);
});

test('everyone met asks for something, says what came of it, and can be passed', () => {
  const beaten = openShop(win({ ...begin(), encounterIndex: 2 }).run, unlocked, seeded(33)).run;
  const shop = { ...beaten, gold: 20, relics: [curio('velvet-cord')], pokerLevels: { pair: 3 }, runStats: { ...beaten.runStats, hands: { pair: 4 } } };
  for (const event of EVENT_LIST) {
    const met = { ...shop, event: event.id, takeBacks: [] };
    assert.ok(event.able?.(met) ?? true);
    event.choices(met).forEach((choice, i) => {
      const { run, outcome } = answerEvent(met, i, unlocked, seeded(34));
      assert.equal(run.event, null, event.id);
      assert.equal(run.takeBacks, undefined, 'a deal ends what could be taken back');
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
  const stones = { ...shop, event: 'philosophers-salt', gold: 9, shopSample: shop.shopSample.map((c, i) => (i ? { ...c, treatment: 'fossil' } : c)) };
  assert.ok(EVENTS['philosophers-salt'].choices(stones)[1].closed, 'nobody pays to salt cards that take no dye');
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
  const [first, second] = [curio('lone-wolf'), curio('sundial')];
  const egg = curio('gilded-egg');
  const found = { ...unlocked, curios: [first.id, second.id, egg.id] };
  const at = { ...shop, event: 'collector', relics: [egg], shopRelics: [first, null], runStats: { ...shop.runStats, eggBonus: 9 } };
  for (let seed = 1; seed < 8; seed++) {
    const { run } = answerEvent(at, 0, found, seeded(seed));
    assert.deepEqual(run.relics.map((r) => r.id), [second.id]);
    assert.ok(['lustrous', 'radiant'].includes(run.relics[0].finish), 'what the Collector gives is always finished');
    assert.equal(run.runStats.eggBonus, 0);
  }
  const light = { ...at, relics: [withFinish(egg, 'weightless')] };
  assert.equal(EVENTS.collector.able(light), false);
  assert.equal(answerEvent(light, 0, found).run, light);
});

test('formatRunSummary names the active Curator Challenge', () => {
  const challengeRun = begin({ challenge: 'minimalist', seed: 'MIN-1' });
  assert.match(formatRunSummary(challengeRun), /^Curiosa\nMinimalist:/);
});

test('All In gives every normal enemy two stages and pays nothing for it', () => {
  const plain = begin({ traits: true, seed: 'STAKES' });
  const raised = begin({ traits: true, seed: 'STAKES', challenge: 'all-in' });
  for (const [i, foe] of raised.encounters.entries()) {
    assert.deepEqual(foe.traits, plain.encounters[i].traits);
    if (!foe.isBoss) assert.equal(foe.stages, 2);
    assert.equal(foe.maxHp, plain.encounters[i].maxHp);
    assert.equal(foe.rewardGold, plain.encounters[i].rewardGold);
  }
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
  assert.equal(takeTrophy({ ...at, takeBacks: [] }, 0, uids.slice(0, 2)).run.takeBacks, undefined);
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

test('Endless credits its banked victory even after another run finishes the same seed', () => {
  const base = { deck: 'vellum', omen: 0, seed: 'SAME-SEED', traits: true };
  const challenge = { ...base, challenge: 'minimalist' };
  let profile = applyEvent(newProfile(), { ...challenge, type: 'run-won', finalHand: 'pair' }).profile;
  profile = applyEvent(profile, { ...base, type: 'run-won', finalHand: 'flush' }).profile;
  profile = parseProfile(JSON.parse(JSON.stringify(profile)));
  const finish = (attempt, act, bestDamage) => {
    profile = applyEvent(profile, { ...attempt, type: 'run-lost', endless: true, act, bestDamage }).profile;
  };
  profile = applyEvent(profile, { ...base, type: 'act-reached', endless: true, act: 4, bestDamage: 400 }).profile;
  finish(challenge, 5, 900);
  finish(base, 4, 500);
  assert.deepEqual(profile.stats.history.map(r => [r.finalHand, r.act, r.bestDamage]), [['flush', 4, 500], ['pair', 5, 900]]);
  assert.deepEqual(profile.stats.challengeClears, ['minimalist']);
  assert.equal(profile.stats.wins, 2);
  assert.equal(profile.stats.streak, 2);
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
