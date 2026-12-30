import test from 'node:test';
import assert from 'node:assert/strict';
import { discardCards, enemyOf, enterFight, fightRulesOf, openShop, playCards, rulesOf, scoreCards, startFight } from '../src/game/run.ts';
import { applyEvent, hasChallenges, hasFinishedRun, newProfile, openChallenges, TABLES } from '../src/game/progress.ts';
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
  assert.equal(shop.gold, 31);
});

test('Alchemist’s Gambit starts with two different reagents and a smaller shelf', () => {
  const run = begin({ challenge: 'alchemists-gambit' });
  assert.equal(run.gold, 8);
  assert.ok(run.relics.some(r => r.id === 'alchemists-mortar'));
  assert.equal(new Set(run.satchel).size, 2);
  assert.equal(rulesOf(run).maxCurios, 3);
});

test('Steady Hand winds up an extra play with three discards', () => {
  const run = begin({ challenge: 'steady-hand' });
  let wound = run;
  for (let i = 0; i < 3; i++) wound = discardCards(wound, first(wound)).run;
  assert.equal(wound.turnsLeft, 5);
  assert.equal(scoreCards(wound, [wound.hand[0]]).relicTriggers[0].xMult, 2);
});

test('Royal Court deals only Tens through Aces from the Iron Deck', () => {
  const run = begin({ challenge: 'royal-court' });
  assert.equal(run.deck, 'iron');
  assert.equal(run.template.length, 20);
  assert.ok([...run.hand, ...run.drawPile].every(c => c.rank >= 10));
});

test('Royal Court retriggers Kings and scores an extra Queen', () => {
  const run = begin({ challenge: 'royal-court' });
  const kings = [...run.hand, ...run.drawPile].filter(c => c.rank === 13).slice(0, 2);
  const pair = scoreCards(run, kings);
  assert.equal(pair.cardSteps.length, 4, 'Royal Summons retriggers each King');
  const queen = [...run.hand, ...run.drawPile].find(c => c.rank === 12);
  assert.equal(scoreCards(run, [...kings, queen]).cardSteps.length, 6);
});

test('Hall of Mirrors copies the first solo play and raises Curio prices', () => {
  const run = begin({ challenge: 'hall-of-mirrors' });
  const played = playCards({ ...run, enemyHp: 1 }, first(run), seeded()).run;
  assert.equal(played.template.length, run.template.length + 1);
  assert.ok(run.relics.some(r => r.id === 'mirror-frame'));
  assert.equal(rulesOf(run).priceBump, 2);
});

test('High Roller earns up to $8 interest and has two shop choices', () => {
  const run = begin({ challenge: 'high-roller' });
  assert.equal(run.gold, 15);
  assert.ok(run.relics.some(r => r.id === 'minting-die'));
  const shop = openShop(win({ ...run, gold: 60 }).run, unlocked, seeded());
  assert.equal(shop.bounty.interest, 8);
  assert.equal(shop.run.shopRelics.length, 2);
});

test('a challenge replaces the selected deck and Omen even when started from an advanced setup', () => {
  const run = begin({ challenge: 'minimalist', deck: 'iron', omen: 6 });
  assert.equal(run.deck, 'vellum');
  assert.equal(run.omen, 0);
  assert.equal(rulesOf(run).priceBump, 0);
  assert.equal(run.encounters[1].traits.length, 1);
});

test('arriving in Act III opens the first challenges before a fight ends', () => {
  const run = begin({ seed: 'ARRIVAL' });
  const arrive = (profile, index) => enterFight(startFight(run, index)).events.reduce((p, e) => applyEvent(p, e).profile, profile);
  const second = arrive(newProfile(), 3);
  assert.equal(hasChallenges(second), false);
  const third = arrive(second, 6);
  assert.equal(hasChallenges(third), true);
  assert.equal(openChallenges(third).length, 5);
  assert.ok(TABLES.find((t) => t.id === 'hearth').earned(third));
  assert.equal(hasFinishedRun(third), false);
});

test('the opening deal credits challenge holdings before the first Play', () => {
  const deal = challenge => enterFight(begin({ challenge })).events.reduce((p, e) => applyEvent(p, e).profile, newProfile());
  const glass = deal('glass-menagerie');
  assert.ok(glass.decks.includes('porcelain'));
  assert.ok(glass.curios.includes('curators-seal'));
  assert.equal(glass.stats.runs, 1);
  assert.equal(glass.stats.wins, 0);
  assert.ok(deal('gilded-cage').curios.includes('minting-die'));
});
