import test from 'node:test';
import assert from 'node:assert/strict';
import { EVENTS } from '../src/game/events.ts';
import { handAtLevel, sharedLevels } from '../src/game/pokerEngine.ts';
import { REAGENTS, applyReagent } from '../src/game/reagents.ts';
import {
  answerEvent, applyFromSatchel, discardCards, enemyOf, fightRulesOf, moveCard, openShop, playCards,
  scoreCards, sortHand, startFight,
} from '../src/game/run.ts';
import { begin, first, ordinary, seeded, unlocked, win } from './run-fixtures.mjs';

test('a play spends a turn, wounds the enemy and refills the hand', () => {
  const run = ordinary(begin());
  const before = structuredClone(run);
  const { run: next, dealt, events } = playCards(run, first(run, 2), seeded());
  assert.deepEqual(run, before, 'moves never change the run they are given');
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
  const lost = playCards({ ...run, turnsLeft: 1, enemyHp: 9999 }, first(run)).run;
  assert.equal(lost.phase, 'defeat');
  assert.deepEqual(lost.losingHand.cards.map((c) => c.uid), [run.hand[0].uid]);
  const won = win({ ...run, encounterIndex: 8 });
  assert.deepEqual(won.run.winningHand.cards.map((c) => c.uid), [run.hand[0].uid]);
  assert.equal(won.run.winningHand.damage, won.run.runStats.bestDamage);
  assert.equal(won.run.losingHand, undefined);
  assert.equal(win(run).run.winningHand, undefined, 'only the last fight keeps its hand');
  assert.equal(won.run.phase, 'victory');
  assert.deepEqual(won.events.map((e) => e.type), ['play', 'fight-won', 'run-won']);
});

test('burned cards leave the hand short until the next draw', () => {
  const run = { ...begin(), satchel: ['brimstone'] };
  const burned = applyFromSatchel(run, 0, first(run, 2)).run;
  assert.deepEqual([burned.template.length, burned.hand.length, burned.deckSize], [50, 6, 50]);
  assert.equal(playCards(burned, first(burned)).run.hand.length, fightRulesOf(burned).handSize);
});

test('pins act when their card is dealt or discarded', () => {
  const run = begin();
  const iron = { ...run, template: run.template.map((c, i) => (i < 3 ? { ...c, pin: 'iron' } : c)) };
  const { hand } = startFight(iron, 1, seeded());
  assert.equal(hand.filter(c => c.pin === 'iron').length, 3);
  const copper = { ...run, hand: run.hand.map((c, i) => (i < 2 ? { ...c, pin: 'copper' } : c)) };
  assert.equal(discardCards(copper, first(copper, 3), seeded()).run.gold, run.gold + 4);
});

test('an Alembic copies the second card chosen onto the first', () => {
  const run = { ...begin(), satchel: ['alembic'] };
  const [a, b] = [run.hand[5], run.hand[1]];
  assert.equal(applyFromSatchel(run, 0, [a.id]).run, run, 'it needs two cards');
  const { hand, template } = applyFromSatchel(run, 0, [a.id, b.id]).run;
  const changed = hand.find((c) => c.id === a.id);
  assert.deepEqual([changed.uid, changed.rank, changed.element], [a.uid, b.rank, b.element]);
  assert.equal(template.length, 52);
});

test('Fossils sort last and Chimeras after the elements', () => {
  const cards = [[9, 'fire', 'fossil'], [3, 'fire', 'chimera'], [4, 'arcane'], [14, 'fire']]
    .map(([rank, element, treatment], i) => ({ uid: `c${i}`, rank, element, treatment }));
  assert.deepEqual(sortHand(cards, 'rank').map((c) => c.rank), [14, 4, 3, 9]);
  assert.deepEqual(sortHand(cards, 'element').map((c) => c.uid), ['c3', 'c2', 'c1', 'c0']);
});

test('reagents deduplicate target uids and Brimstone never empties the deck', () => {
  const run = begin();
  const target = run.template.find((c) => c.rank === 7);
  const whetted = applyReagent(run.template, REAGENTS.whetstone, [target.uid, target.uid]);
  assert.equal(whetted.template.find((c) => c.uid === target.uid).rank, 8);
  assert.equal(whetted.changes.length, 1);

  const twoCards = run.template.slice(0, 2);
  const burned = applyReagent(twoCards, REAGENTS.brimstone, [twoCards[0].uid, twoCards[1].uid]);
  assert.equal(burned.template.length, 1, 'at least one card remains in the deck');
  assert.equal(burned.changes.length, 1);
});

test('combat rejects post-kill discards/reagents and enforces the 5-card limit', () => {
  const run = { ...begin(), satchel: ['whetstone'] };
  assert.equal(playCards(run, first(run, 6), seeded()), null);
  assert.equal(discardCards(run, first(run, 6), seeded()).run, run);

  const dead = win(run).run;
  assert.equal(dead.enemyHp, 0);
  assert.equal(discardCards(dead, first(dead, 1), seeded()).run, dead);
  assert.equal(applyFromSatchel(dead, 0, first(dead, 1), seeded()).run, dead);
});

test('mid-fight reshuffle preserves Nacre elements, Elusive exclusions, and unique uids in hand', () => {
  const run = begin({ deck: 'nacre' });
  const encounters = run.encounters.map(e => ({ ...e, traits: ['elusive'] }));
  const base = startFight({ ...run, encounters }, 0, seeded(12));
  assert.ok(base.deckSize < base.template.length, 'Elusive removed cards');
  const initialElements = new Map([...base.hand, ...base.drawPile].map((c) => [c.uid, c.element]));
  // Drain drawPile so the next discard forces a reshuffle from discardPile.
  const drained = { ...base, drawPile: base.drawPile.slice(0, 1), discardPile: base.drawPile.slice(1) };
  const next = discardCards(drained, first(drained, 5), seeded(7)).run;
  const all = [...next.hand, ...next.drawPile, ...next.discardPile];
  assert.equal(next.hand.length, base.hand.length);
  assert.equal(all.length, initialElements.size);
  assert.deepEqual(new Map(all.map(c => [c.uid, c.element])), initialElements);
});

test('a Tome adds a level to what a hand starts from', () => {
  const [one, two] = [handAtLevel('pair', 1), handAtLevel('pair', 2)];
  assert.ok(two.power > one.power && two.mult > one.mult);
  assert.equal(handAtLevel('pair', 1, 1.5).mult, Math.ceil(one.mult * 1.5));
});

test('Flush Five and Flush House are detected and scored above Five of a Kind and Full House', () => {
  const run = begin();
  const make = (rank, element, i) => ({ uid: `c${i}`, id: `c${i}`, rank, element });
  const flushFive = [make(14, 'fire', 1), make(14, 'fire', 2), make(14, 'fire', 3), make(14, 'fire', 4), make(14, 'fire', 5)];
  const flushHouse = [make(12, 'arcane', 1), make(12, 'arcane', 2), make(12, 'arcane', 3), make(8, 'arcane', 4), make(8, 'arcane', 5)];
  assert.equal(scoreCards(run, flushFive).patternKey, 'flush_five');
  assert.equal(scoreCards(run, flushHouse).patternKey, 'flush_house');
});

test('a secret hand shares its ordinary hand level, and is never the worse one', () => {
  for (let level = 1; level <= 12; level++) {
    for (const [secret, plain] of [['flush_house', 'full_house'], ['flush_five', 'five_of_a_kind']]) {
      const [a, b] = [handAtLevel(secret, level), handAtLevel(plain, level)];
      assert.ok(a.power > b.power && a.mult > b.mult, `${secret} at level ${level}`);
    }
  }
  const make = (rank, element, i) => ({ uid: `c${i}`, id: `c${i}`, rank, element });
  const flushHouse = [12, 12, 12, 8, 8].map((rank, i) => make(rank, 'arcane', i));
  const run = { ...begin(), pokerLevels: { full_house: 5 } };
  assert.equal(scoreCards(run, flushHouse).basePower, handAtLevel('flush_house', 5).power);
});

test('whatever raises a secret hand raises the level it shares', () => {
  const won = win(begin()).run;
  const shop = { ...openShop(won, unlocked, seeded(3)).run, event: 'duelist', runStats: { ...won.runStats, hands: { full_house: 1, flush_house: 2, pair: 2 } } };
  assert.match(EVENTS.duelist.choices(shop)[0].rule, /^Full House and Flush House gain 2 levels/);
  const { run, outcome } = answerEvent(shop, 0, unlocked, seeded(4));
  assert.deepEqual([run.pokerLevels.full_house, run.pokerLevels.flush_house], [3, undefined]);
  assert.match(outcome, /^Full House and Flush House are now level 3/);
  assert.deepEqual(sharedLevels({ full_house: 2, flush_house: 4, five_of_a_kind: 3, flush_five: 1, pair: 2 }), { full_house: 4, five_of_a_kind: 3, pair: 2 });
});

test('A held Scribe’s Pin levels the winning hand', () => {
  const base = begin();
  const scribeHand = [
    { ...base.hand[0], pin: undefined },
    { ...base.hand[1], pin: 'silver' },
    ...base.hand.slice(2),
  ];
  const scribeRun = { ...base, hand: scribeHand, enemyHp: 1 };
  const afterScribe = playCards(scribeRun, [scribeHand[0].id], seeded(22)).run;
  assert.equal(afterScribe.pokerLevels.high_card, 2);
});

test('Moving a card changes its hand position', () => {
  const base = begin();
  const firstId = base.hand[0].id;
  const moved = moveCard(base, firstId, 3).run;
  assert.equal(moved.hand[3].id, firstId);
});

test('Volatile amplifies weakness and Crescendo rewards later plays', () => {
  const base = begin();
  const e0 = enemyOf(base);
  const volEnemy = { ...e0, traits: ['volatile'] };
  const weakCard = { id: 'vw', uid: 'uvw', rank: 8, element: volEnemy.weakness };
  const volScore = scoreCards({ ...base, encounters: base.encounters.map((e, i) => (i === 0 ? volEnemy : e)) }, [weakCard]);
  assert.equal(volScore.elementalMult, 1.5);

  const crescEnemy = { ...e0, traits: ['crescendo'] };
  const crescRun = { ...base, encounters: base.encounters.map((e, i) => (i === 0 ? crescEnemy : e)) };
  const firstPlayDmg = scoreCards({ ...crescRun, turnsLeft: 4 }, [weakCard]).finalDamage;
  const secondPlayDmg = scoreCards({ ...crescRun, turnsLeft: 3, fightHands: ['pair'] }, [weakCard]).finalDamage;
  assert.ok(secondPlayDmg > firstPlayDmg * 2, 'Crescendo halves Play 1 and boosts later plays');
});

test('a legacy fight without a discard pile refills without duplicating held cards', () => {
  const run = { ...begin(), drawPile: [], discardPile: undefined };
  const next = discardCards(run, first(run, 2), seeded()).run;
  assert.equal(next.hand.length, run.hand.length);
  const remaining = [...next.hand, ...next.drawPile].map(c => c.uid).sort();
  assert.deepEqual(remaining, run.template.map(c => c.uid).sort());
});

test('burning the entire remaining hand leaves a playable card even with no discards', () => {
  const base = begin();
  const run = { ...base, hand: base.hand.slice(0, 2), discardsLeft: 0, satchel: ['brimstone'] };
  const burned = applyFromSatchel(run, 0, first(run, 2), seeded()).run;
  assert.deepEqual(burned.hand, [base.drawPile[0]]);
  assert.equal(burned.drawPile.length, base.drawPile.length - 1);
  assert.ok(playCards(burned, first(burned), seeded()));
});

test('cards sitting out an Elusive fight cannot be counted as a playable reserve', () => {
  const run = begin({ seed: 'LASTCARD' });
  const weakness = enemyOf(run).weakness;
  const encounters = [{ ...enemyOf(run), traits: ['elusive'] }];
  const template = run.template.filter(c => c.element === weakness).slice(0, 2);
  const fight = startFight({ ...run, encounters, template, satchel: ['brimstone', 'molten-glass'] }, 0);
  assert.equal(fight.hand.length, 1);
  assert.equal(applyFromSatchel(fight, 0, first(fight)).run, fight);
  const glass = applyFromSatchel(fight, 1, first(fight)).run;
  const cracked = playCards({ ...glass, enemyHp: 9999 }, first(glass)).run;
  const next = playCards(cracked, first(cracked)).run;
  assert.equal(next.hand[0]?.uid, fight.hand[0].uid);
});
