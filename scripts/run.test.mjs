import test from 'node:test';
import assert from 'node:assert/strict';
import { STARTING_CURIOS } from '../src/game/progress.ts';
import {
  applyFromSatchel, buyCurio, buyReagent, discardCards, enemyOf, fightRulesOf, openShop, playCards, rerollShop,
  sellCurio, startFight, startRun, studyTome,
} from '../src/game/run.ts';

/** Repeatable randomness. */
const seeded = (seed = 1) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
const unlocked = { curios: STARTING_CURIOS, mechanics: ['tomes'] };
const begin = (extra = {}) =>
  startRun({ deck: 'vellum', omen: 0, curios: STARTING_CURIOS, traits: false, ...extra }, seeded());
const first = (run, n = 1) => run.hand.slice(0, n).map((c) => c.id);
const win = (run) => playCards({ ...run, enemyHp: 1 }, first(run), seeded());

test('a play spends a turn, wounds the enemy and refills the hand', () => {
  const run = begin();
  const before = JSON.stringify(run);
  const { run: next, dealt, events } = playCards(run, first(run, 2), seeded());
  assert.equal(JSON.stringify(run), before, 'moves never change the run they are given');
  assert.equal(next.enemyHp, run.enemyHp - dealt);
  assert.deepEqual([next.turnsLeft, next.hand.length, next.drawPile.length], [3, 8, 42]);
  assert.deepEqual(events.map((e) => e.type), ['play']);
  assert.equal(playCards(run, []), null);
  assert.equal(playCards(run, ['not-in-hand']), null);
});

test('discards are limited and counted', () => {
  let run = begin();
  for (let i = 0; i < 3; i++) run = discardCards(run, first(run, 5), seeded()).run;
  assert.deepEqual([run.discardsLeft, run.discarded, run.hand.length], [0, 15, 8]);
  assert.equal(discardCards(run, first(run)).run, run);
});

test('running out of plays loses, and the last fight wins the run', () => {
  const run = begin();
  assert.equal(playCards({ ...run, turnsLeft: 1, enemyHp: 9999 }, first(run)).run.phase, 'defeat');
  const won = win({ ...run, encounterIndex: 8 });
  assert.equal(won.run.phase, 'victory');
  assert.deepEqual(won.events.map((e) => e.type), ['play', 'fight-won', 'run-won']);
});

test('a win pays the bounty and unused plays, then the shop trades fairly', () => {
  const won = win(begin());
  const { run: shop, bounty } = openShop(won.run, unlocked, seeded());
  assert.equal(shop.gold, bounty.from + enemyOf(shop).rewardGold + 3);
  assert.deepEqual([shop.shopRelics.length, shop.shrineOffers.length, shop.apothecary.length], [3, 2, 2]);
  assert.equal(openShop(won.run, { ...unlocked, mechanics: [] }, seeded()).run.shrineOffers.length, 0);

  const relic = shop.shopRelics[0];
  assert.equal(buyCurio({ ...shop, gold: 0 }, relic.id).run.relics.length, 0);
  const bought = buyCurio({ ...shop, gold: 20 }, relic.id).run;
  assert.deepEqual([bought.gold, bought.relics.length, bought.shopRelics[0]], [20 - relic.cost, 1, null]);
  assert.equal(sellCurio(bought, relic.id).run.gold, bought.gold + Math.max(1, Math.floor(relic.cost / 2)));

  const [tome] = shop.shrineOffers;
  const studied = studyTome({ ...shop, gold: 20 }, tome.id).run;
  assert.equal(studied.pokerLevels[tome.patternKey], 2);
  assert.equal(studyTome(studied, tome.id).run, studied, 'a Tome is studied once');

  const rerolled = rerollShop({ ...shop, gold: 20 }, unlocked, seeded(9)).run;
  assert.deepEqual([rerolled.gold, rerolled.rerollCost], [18, 3]);
  assert.deepEqual(rerolled.shrineOffers, shop.shrineOffers, 'Tomes stay put');
});

test('a reagent bought in the shop changes cards in the next fight, for good', () => {
  const shop = { ...openShop(win(begin()).run, unlocked, seeded()).run, gold: 20 };
  const offer = { id: 'x', reagent: 'gold-leaf', cost: 3, purchased: false };
  const carried = buyReagent({ ...shop, apothecary: [offer] }, 'x').run;
  assert.deepEqual([carried.gold, carried.satchel.length], [17, 1]);
  assert.equal(buyReagent({ ...shop, apothecary: [offer], satchel: ['brimstone', 'brimstone'] }, 'x').run.satchel.length, 2);

  const fight = startFight(carried, undefined, seeded(5));
  assert.equal(fight.encounterIndex, 1);
  const used = applyFromSatchel(fight, 0, first(fight, 2), seeded()).run;
  assert.equal(used.satchel.length, 0);
  assert.equal(used.template.filter((c) => c.treatment === 'gilded').length, 2);
  assert.equal(startFight(used, undefined, seeded()).encounterIndex, 2);
  assert.equal(playCards(used, first(used), seeded()).run.gold, used.gold + 1);
});

test('burned cards leave the hand short until the next draw', () => {
  const run = { ...begin(), satchel: ['brimstone'] };
  const burned = applyFromSatchel(run, 0, first(run, 2)).run;
  assert.deepEqual([burned.template.length, burned.hand.length, burned.deckSize], [50, 6, 50]);
  assert.equal(playCards(burned, first(burned)).run.hand.length, fightRulesOf(burned).handSize);
});
