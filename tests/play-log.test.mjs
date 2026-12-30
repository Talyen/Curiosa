import assert from 'node:assert/strict';
import test from 'node:test';
import { appendLines, addRun, describeMove, logText } from '../src/game/playLog.ts';
import { RELIC_POOL } from '../src/game/data.ts';
import { answerEvent, buyCharter, buyCurio, buyReagent, buySpecimen, continueEndless, discardCards, moveCard, openShop, passEvent, playCards, rerollShop, sellReagent, startFight, startRun, studyTome } from '../src/game/run.ts';
import { first, unlocked, win } from './run-fixtures.mjs';

const begin = () => startRun({ deck: 'vellum', omen: 0, traits: false, seed: 'LOGGED' });

test('the play log says what was chosen, and what it was chosen over', () => {
  const run = { ...begin(), enemyHp: 9999 };
  const play = playCards(run, first(run, 2));
  assert.match(describeMove(run, play)[0], /^Played .+: .+\. Kept .+\. Dealt \d+ of 9999\./);
  const tossed = discardCards(run, first(run, 3));
  assert.match(describeMove(run, tossed)[0], /^Discarded (.+?, ){2}.+\. 2 left\.$/);

  const won = win(begin());
  const shop = openShop(won.run, unlocked);
  assert.match(describeMove(won.run, shop)[0], /^Won the fight\. Offered, with \$\d+: /);
  const rich = { ...shop.run, gold: 50 };
  const [wanted, ...others] = rich.shopRelics.filter(Boolean);
  const bought = describeMove(rich, buyCurio(rich, wanted.id));
  assert.equal(bought.length, 1, 'an emptied place on the shelf is not a reroll');
  assert.ok(bought[0].startsWith(`Took ${wanted.name}`));
  for (const other of others) assert.ok(bought[0].includes(other.name));
  assert.match(describeMove(rich, { run: startFight(rich), events: [] })[0], /^Act I: .+ health, weak to/);
});

test('moves join their own run, rearranging says nothing, and a loss is recorded', () => {
  const run = begin();
  let log = addRun(addRun([], run), { ...run, dailyDate: '2026-12-21' });
  assert.equal(appendLines(log, run, describeMove(run, moveCard(run, run.hand[0].id, 3))), log);
  const last = { ...run, turnsLeft: 1, enemyHp: 9999 };
  log = appendLines(log, last, describeMove(last, playCards(last, first(last))));
  assert.equal(log[0].lines.length, 1);
  assert.match(log[1].lines.at(-1), /^Lost to .+ health left and 3 discards unused\.$/);
  assert.match(logText(log), /Vellum Deck, Omen 0, seed LOGGED\n/);
  for (let i = 0; i < 9; i++) log = addRun(log, run);
  assert.equal(log.length, 5);
});

test('a paid or free reroll is recorded even when every Curio returns', () => {
  const shop = openShop(win(begin()).run, unlocked).run;
  const smallPool = { ...unlocked, curios: shop.shopRelics.map(r => r.id) };
  for (const freeRerollAvailable of [true, false]) {
    const before = { ...shop, gold: 10, freeRerollAvailable };
    const move = rerollShop(before, smallPool);
    assert.match(describeMove(before, move)[0], /^Rerolled. Offered/);
  }
});

test('a challenge is named in the log', () => {
  const run = startRun({ deck: 'vellum', omen: 0, traits: true, seed: 'LOGGED', challenge: 'minimalist' });
  assert.match(logText(addRun([], run)), /^Minimalist, Vellum Deck, Omen 0/);
});

test('what a crate held is logged as the choice, and not the shelf behind it', () => {
  const shop = { ...openShop(win(begin()).run, unlocked).run, gold: 50 };
  const shelved = new Set(shop.shopRelics.map((r) => r.id));
  const items = RELIC_POOL.filter((r) => !shelved.has(r.id)).slice(0, 3);
  const open = { ...shop, crate: { kind: 'curio', cost: 0, items } };
  const [line] = describeMove(open, buyCurio(open, items[0].id));
  assert.match(line, new RegExp(`Could also have taken: ${items[1].name}, ${items[2].name}\\.$`));

  const tomes = { ...shop, crate: { kind: 'tome', cost: 0, items: null, tomes: ['flush', 'pair', 'straight'] } };
  assert.deepEqual(describeMove(tomes, studyTome(tomes, 'crate-tome-0')), ['Studied Flush.']);
});

test('a meeting is logged with what came of it', () => {
  const shop = { ...openShop(win(begin()).run, unlocked).run, gold: 50, relics: [RELIC_POOL[0]], event: 'collector' };
  const polished = describeMove(shop, answerEvent(shop, 1, unlocked));
  assert.equal(polished.length, 1);
  assert.match(polished[0], /^Met The Old Collector\. .+ is now (Lustrous|Radiant)\.$/);
  const given = describeMove(shop, answerEvent(shop, 0, unlocked));
  assert.ok(given.every((line) => !line.includes('Could also')), 'the shelves have not been seen yet');
  assert.deepEqual(describeMove(shop, passEvent(shop)), ['Met The Old Collector. Walked on.']);
});

test('Charters, specimens and sold jars are logged like anything else traded', () => {
  const shop = {
    ...openShop(win(begin()).run, unlocked).run, gold: 50, shopCharter: 'extra-hand', satchel: ['rune-ink', 'rune-ink'],
    specimen: { id: 's', card: { rank: 9, element: 'frost', treatment: 'runed' }, cost: 4, purchased: false },
  };
  assert.deepEqual(describeMove(shop, buyCharter(shop, 'extra-hand')), ['Took the Broad Table Charter.']);
  assert.deepEqual(describeMove(shop, buySpecimen(shop)), ['Took the specimen: 9 Frost runed.']);
  assert.deepEqual(describeMove(shop, sellReagent(shop, 1)), ['Sold Rune Ink.']);
  const roomy = { ...shop, satchel: [] };
  assert.match(describeMove(roomy, buyReagent(roomy, shop.apothecary[0].id))[0], /^Took /);
});

test('going on to Endless is not logged as another win', () => {
  const won = { ...startFight(begin(), 8), enemyHp: 0, phase: 'victory' };
  assert.match(describeMove(won, continueEndless(won, unlocked))[0], /^Went on to Endless\. Offered/);
});
