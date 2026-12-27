import test from 'node:test';
import assert from 'node:assert/strict';
import { discardCards, enemyOf, fightRulesOf, openShop, playCards, rulesOf, scoreCards } from '../src/game/run.ts';
import { seeded, begin, first, win, unlocked } from './run-fixtures.mjs';

test('Shifting Table swaps affinities after a play', () => {
  const shiftRun = begin({ challenge: 'shifting-table' });
  const eBefore = enemyOf(shiftRun);
  const afterShift = playCards({ ...shiftRun, enemyHp: 9999 }, [shiftRun.hand[0].id], seeded(14)).run;
  assert.equal(enemyOf(afterShift).weakness, eBefore.resistance);
  assert.equal(enemyOf(afterShift).resistance, eBefore.weakness);
});

test('Glass Menagerie trades shelf space for Crystal cards', () => {
  const glass = begin({ challenge: 'glass-menagerie' });
  assert.equal(glass.template.filter((c) => c.treatment === 'crystal').length, 8);
  assert.equal(rulesOf(glass).maxCurios, 3);
  assert.ok(glass.relics.some(r => r.id === 'glaziers-kiln'));
});

test('Minimalist removes low cards and one play', () => {
  const mini = begin({ challenge: 'minimalist' });
  assert.equal(mini.template.length, 28);
  assert.ok(mini.template.every(c => c.rank >= 8));
  assert.equal(fightRulesOf(mini).plays, 3);
});

test('All In starts with a wager', () => {
  const allIn = begin({ challenge: 'all-in' });
  assert.equal(allIn.wageredFight, true);
  assert.ok(allIn.relics.some((r) => r.id === 'wager-coin'));
});

test('Gilded Cage pays unused plays and interest but no bounty', () => {
  const run = begin({ challenge: 'gilded-cage' });
  assert.equal(run.gold, 20);
  const shop = openShop(win(run).run, unlocked, seeded()).run;
  assert.equal(shop.gold, 27);
});

test('Alchemist’s Gambit starts with two different reagents and a smaller shelf', () => {
  const run = begin({ challenge: 'alchemists-gambit' });
  assert.equal(run.gold, 8);
  assert.ok(run.relics.some(r => r.id === 'alchemists-mortar'));
  assert.equal(new Set(run.satchel).size, 2);
  assert.equal(rulesOf(run).maxCurios, 3);
});

test('Steady Hand starts with six plays and refuses discards', () => {
  const run = begin({ challenge: 'steady-hand' });
  assert.equal(run.turnsLeft, 6);
  assert.equal(scoreCards(run, [run.hand[0]]).totalMult, 7, 'Dawn Dial boosts the opening play');
  assert.equal(discardCards(run, first(run)).run, run);
});

test('Royal Court deals only Tens through Aces from the Iron Deck', () => {
  const run = begin({ challenge: 'royal-court' });
  assert.equal(run.deck, 'iron');
  assert.equal(run.template.length, 20);
  assert.ok([...run.hand, ...run.drawPile].every(c => c.rank >= 10));
});

test('Royal Court retriggers both Kings and doubles their pair bonus', () => {
  const run = begin({ challenge: 'royal-court' });
  const kings = [...run.hand, ...run.drawPile].filter(c => c.rank === 13).slice(0, 2);
  const pair = scoreCards(run, kings);
  assert.equal(pair.cardSteps.length, 4, 'Courtly Bell retriggers each King');
  const decree = pair.relicTriggers.find(t => t.relicId === 'sovereign-crown');
  assert.deepEqual([decree?.addMult, decree?.xMult], [6, 2]);
});

test('Hall of Mirrors copies the first solo play and raises Curio prices', () => {
  const run = begin({ challenge: 'hall-of-mirrors' });
  const played = playCards(run, first(run), seeded()).run;
  assert.equal(played.template.length, run.template.length + 1);
  assert.ok(run.relics.some(r => r.id === 'mirror-frame'));
  assert.equal(rulesOf(run).priceBump, 2);
});

test('High Roller earns up to $8 interest and has two shop choices', () => {
  const run = begin({ challenge: 'high-roller' });
  assert.equal(run.gold, 15);
  const shop = openShop(win({ ...run, gold: 60 }).run, unlocked, seeded());
  assert.equal(shop.bounty.interest, 8);
  assert.equal(shop.bounty.mintingBonus, run.discardsLeft);
  assert.equal(shop.run.shopRelics.length, 2);
});
