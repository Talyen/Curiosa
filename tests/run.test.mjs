import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { pickActCharter } from '../src/game/charters.ts';
import { EVENT_LIST, EVENTS } from '../src/game/events.ts';
import { FINISHES, slotsUsed, withFinish } from '../src/game/finishes.ts';
import { RELIC_POOL } from '../src/game/data.ts';
import { evaluatePokerScore, GUIDE_HAND_ORDER, handAtLevel, sharedLevels } from '../src/game/pokerEngine.ts';
import { applyEvent, chosenGoal, completeProfile, dailyOn, dailyStreak, exportProfileCode, hasFinishedRun, hasRunChoices, importProfileCode, newProfile, nextGoal, openChallenges, parseProfile, STARTING_CURIOS, toggleGoal, unlockNote } from '../src/game/progress.ts';
import { applyReagent, REAGENTS, STARTING_REAGENTS } from '../src/game/reagents.ts';
import { dailyDeal, enteredSeed, generateSeed, seedAttunement } from '../src/game/rng.ts';
import { affinityRates } from '../src/game/traits.ts';
import { actName } from '../src/game/rules.ts';
import {
  actBossOf, bitterAhead, applyFromSatchel, chooseRival, applyShopReagent, buyCharter, buyCurio, buyReagent, buySpecimen, continueEndless, curioStanding, discardCards, enemyOf, fightRulesOf, formatRunSummary, interestFor, moveCard, moveCurio, openShop, orderMatters,
  answerEvent, leaveCrate, openCrate, passEvent, playCards, reagentSellValue, skipFight, skipOffer, rerollShop, rulesOf, scoreCards, sellCurio, sellReagent, sellValue, sortHand, startFight, startRun, studyTome, WAGER_ELITE_GOLD_BONUS, WAGER_GOLD_BONUS,
} from '../src/game/run.ts';

/** Repeatable randomness. */
const seeded = (seed = 1) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
const unlocked = { curios: STARTING_CURIOS, mechanics: ['apothecary', 'tomes'], reagents: STARTING_REAGENTS };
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
  assert.deepEqual(won.run.winningHand.cards.map((c) => c.uid), [run.hand[0].uid]);
  assert.equal(won.run.winningHand.damage, won.run.runStats.bestDamage);
  assert.equal(win(run).run.winningHand, undefined, 'only the last fight keeps its hand');
  assert.equal(won.run.phase, 'victory');
  assert.deepEqual(won.events.map((e) => e.type), ['play', 'fight-won', 'run-won']);
});

test('a win pays the bounty and unused plays, then the shop trades fairly', () => {
  const won = win(begin());
  const { run: shop, bounty } = openShop(won.run, unlocked, seeded());
  assert.equal(shop.gold, bounty.from + enemyOf(shop).rewardGold + 3);
  assert.deepEqual([shop.shopRelics.length, shop.shrineOffers.length, shop.apothecary.length], [3, 2, 2]);
  const bare = openShop(won.run, { ...unlocked, mechanics: [] }, seeded()).run;
  assert.deepEqual([bare.shrineOffers.length, bare.apothecary.length, bare.specimen], [0, 0, null]);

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
  assert.equal(rerolled.shrineOffers.length, 2);
  assert.notDeepEqual(rerolled.shrineOffers, shop.shrineOffers, 'Tomes restock too');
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

test('a specimen joins the deck as it was sold', () => {
  const shop = { ...openShop(win(begin()).run, unlocked, seeded()).run, gold: 10 };
  const specimen = { id: 's', card: { rank: 9, element: 'frost', treatment: 'runed' }, cost: 4, purchased: false };
  const { run: bought, events } = buySpecimen({ ...shop, specimen });
  assert.deepEqual([bought.gold, bought.template.length, bought.specimen.purchased], [6, 53, true]);
  assert.equal(new Set(bought.template.map((c) => c.uid)).size, 53);
  assert.equal(events[0].changed, 1);
  assert.equal(buySpecimen(bought).run, bought, 'it is sold once');
  assert.equal(buySpecimen({ ...shop, deck: 'nacre', specimen }).run.template.at(-1).infused, true);
});

test('pins act when their card is dealt or discarded', () => {
  const run = begin();
  const iron = { ...run, template: run.template.map((c, i) => (i < 3 ? { ...c, pin: 'iron' } : c)) };
  for (let i = 1; i < 20; i++) {
    const { hand } = startFight(iron, 1, seeded(i));
    assert.equal(hand.filter((c) => c.pin === 'iron').length, 3);
  }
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

test('play unlocks the Apothecary and the reagents it teaches', () => {
  const fight = { type: 'fight-won', tier: 'elite', lethalCards: 5, playsLeft: 1, discardsLeft: 3, allWeakness: false };
  const { profile, unlocked: won } = applyEvent(newProfile(), { ...fight, discarded: 0, lethalKind: 'flush', heldFaces: 3 });
  assert.deepEqual(won.map((u) => u.id), ['minting-die', 'apothecary', 'chimera-blood', 'warding-thread', 'iron-pin']);
  assert.deepEqual(parseProfile(JSON.parse(JSON.stringify(profile))), profile);
  const older = parseProfile({ ...newProfile(), reagents: undefined, mechanics: ['tomes'] });
  assert.deepEqual([older.reagents, older.mechanics], [STARTING_REAGENTS, ['apothecary', 'tomes']]);
});

test('playing one kind of hand repeatedly unlocks Mimic’s Tooth and the Echo Pin', () => {
  let run = { ...begin(), enemyHp: 9999 };
  const thrice = { type: 'play', kind: 'pair', cardsPlayed: 2, elementCount: 1, straightsThisRun: 0, streak: 3 };
  assert.ok(!applyEvent(newProfile(), thrice).profile.reagents.includes('brass-pin'), 'no reagent before its shelf');
  let profile = { ...newProfile(), mechanics: ['apothecary'] };
  for (let i = 0; i < 3; i++) {
    assert.ok(!profile.reagents.includes('brass-pin'));
    const play = playCards(run, first(run), seeded());
    run = play.run;
    for (const e of play.events) ({ profile } = applyEvent(profile, e));
    if (i === 1) assert.ok(profile.curios.includes('mimics-tooth'));
  }
  assert.ok(profile.reagents.includes('brass-pin'));
  const withMimic = { ...run, relics: RELIC_POOL.filter((r) => r.id === 'mimics-tooth') };
  assert.equal(scoreCards(withMimic, [withMimic.hand[0]]).relicTriggers.length, 1);
  const nextFight = startFight(withMimic, 1, seeded());
  assert.equal(scoreCards(nextFight, [nextFight.hand[0]]).relicTriggers.length, 0);
});

test('gold counts toward holding $20 however it is earned', () => {
  const earns = ({ events }) =>
    events.reduce((profile, e) => applyEvent(profile, e).profile, newProfile()).curios.includes('gilded-coinpurse');
  const run = { ...begin(), enemyHp: 9999, gold: 19 };
  const changed = (change) => ({ ...run, hand: run.hand.map((c) => ({ ...c, ...change })) });
  assert.ok(!earns(playCards(run, first(run), seeded())));
  assert.ok(earns(playCards(changed({ treatment: 'gilded' }), first(run), seeded())));
  assert.ok(earns(discardCards(changed({ pin: 'copper' }), first(run), seeded())));
  const relic = RELIC_POOL[0];
  assert.ok(earns(sellCurio({ ...run, phase: 'shop', relics: [relic] }, relic.id)));
});

test('Lone Wolf needs a single card played, not just one that scores', () => {
  const run = { ...begin(), relics: RELIC_POOL.filter((r) => r.id === 'lone-wolf') };
  const king = { ...run.hand[0], rank: 13 };
  const triggers = (...cards) => scoreCards(run, cards).relicTriggers.length;
  assert.equal(triggers(king), 1);
  assert.equal(triggers({ ...king, treatment: 'fossil' }), 1);
  assert.equal(triggers(king, { ...run.hand[1], rank: 2 }), 0);
});

test('Curios trigger in the order they lie, and can be moved in a fight or the shop', () => {
  const curio = (id) => RELIC_POOL.find((r) => r.id === id);
  const crown = curio('sovereign-crown');
  const fang = curio('twin-fang-dagger');
  const run = { ...begin(), relics: [crown, fang] };
  const queens = run.hand.slice(0, 2).map((c, i) => ({
    ...c, rank: 12, element: i ? 'fire' : 'frost', treatment: undefined, pin: undefined,
  }));
  const pair = { ...run, hand: [...queens, ...run.hand.slice(2)] };
  const ids = queens.map((c) => c.id);

  const decree = (cards) => scoreCards({ ...pair, relics: [crown] }, cards).relicTriggers[0].xMult;
  assert.equal(decree(pair.hand.slice(0, 1)), undefined, 'one Queen is no court');
  assert.equal(decree(pair.hand.slice(0, 2)), 2);
  assert.ok(orderMatters([crown, fang]), 'a multiplier ahead of an adder');
  assert.ok(!orderMatters([fang, crown]) && !orderMatters([crown]));

  const { run: moved, events } = moveCurio(pair, fang.id, 0);
  assert.deepEqual(moved.relics.map((r) => r.id), [fang.id, crown.id]);
  assert.deepEqual(events, []);
  assert.deepEqual(pair.relics, [crown, fang], 'moves never change the run they are given');
  // Twin Fang's added Mult is doubled only when it acts before the crown.
  assert.ok(playCards(moved, ids, seeded()).score.finalDamage > playCards(pair, ids, seeded()).score.finalDamage);

  assert.equal(moveCurio({ ...pair, phase: 'shop' }, crown.id, 9).run.relics[1], crown);
  assert.equal(moveCurio(pair, crown.id, 0).run, pair, 'staying put is not a move');
  assert.equal(moveCurio(pair, 'not-owned', 0).run, pair);
  const over = { ...pair, phase: 'defeat' };
  assert.equal(moveCurio(over, fang.id, 0).run, over);
});

test('shop purchases are refused outside the shop phase, and Hand Rankings lists Five of a Kind', () => {
  const shop = { ...openShop(win(begin()).run, unlocked, seeded()).run, gold: 99 };
  const fighting = { ...shop, phase: 'playing' };
  const relic = shop.shopRelics.find(Boolean);
  const tome = shop.shrineOffers[0];
  const reagent = shop.apothecary[0];
  const specimen = { id: 'sp-1', card: { rank: 7, element: 'fire', treatment: 'gilded' }, cost: 3, purchased: false };
  const withSpecimen = { ...fighting, specimen };

  assert.equal(buyCurio(fighting, relic.id).run, fighting);
  assert.equal(studyTome(fighting, tome.id).run, fighting);
  assert.equal(buyReagent(fighting, reagent.id).run, fighting);
  assert.equal(buySpecimen(withSpecimen).run, withSpecimen);
  assert.equal(GUIDE_HAND_ORDER[0], 'five_of_a_kind');
});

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

test('profile backup export and import round-trip cleanly and reject garbage', () => {
  let profile = applyEvent(newProfile(), { type: 'run-won', deck: 'vellum', omen: 0, seed: 'ABCD-1234' }).profile;
  const code = exportProfileCode(profile);
  assert.ok(code.startsWith('CURIOSA1:'));
  assert.deepEqual(importProfileCode(code), profile);
  for (const broken of [{ version: 1 }, { ...profile, stats: {} }, { ...profile, decks: null }, { ...profile, curios: [null] }]) {
    assert.equal(importProfileCode(exportProfileCode(broken)), null);
  }
  assert.equal(importProfileCode('not-a-code'), null);
  assert.equal(importProfileCode('CURIOSA1:!!!invalid!!!'), null);
});

test('every unlock says how it was earned, and there is always a goal within reach', () => {
  const won = applyEvent(newProfile(), { type: 'run-won', deck: 'vellum', omen: 0 });
  for (const u of won.unlocked) assert.ok(unlockNote(u), u.name);
  assert.equal(unlockNote({ kind: 'curio', id: 'winnowing-fan' }), 'Discard 5 cards at once.');

  const fresh = newProfile();
  for (let runs = 0; runs < 30; runs++) {
    const goal = nextGoal({ ...fresh, stats: { ...fresh.stats, runs } });
    assert.ok(!fresh.curios.includes(goal.id) && goal.id !== 'glaziers-kiln', 'nothing that needs the Apothecary yet');
  }
  assert.equal(nextGoal(completeProfile()), null);
});

test('a player tries for one Curio at a time, until it is found', () => {
  const fresh = newProfile();
  const seeking = toggleGoal(fresh, 'sundial');
  assert.equal(nextGoal({ ...seeking, stats: { ...seeking.stats, runs: 7 } }).id, 'sundial', 'it stays from run to run');
  assert.equal(toggleGoal(seeking, 'obsidian-hourglass').goal, 'obsidian-hourglass');
  assert.deepEqual(toggleGoal(seeking, 'sundial'), fresh);
  assert.deepEqual(toggleGoal(fresh, STARTING_CURIOS[0]), fresh, 'nothing already found');
  assert.deepEqual(parseProfile(JSON.parse(JSON.stringify(seeking))), seeking);
  assert.equal(parseProfile({ ...seeking, curios: ['sundial'] }).goal, undefined);
  assert.equal(parseProfile({ ...fresh, goal: 'nonsense' }).goal, undefined);

  const fight = { type: 'fight-won', tier: 'normal', lethalCards: 1, firstPlay: true, playsLeft: 3, discardsLeft: 3, allWeakness: false };
  const { profile, unlocked } = applyEvent(seeking, fight);
  assert.deepEqual(unlocked.filter((u) => u.sought).map((u) => u.id), ['sundial']);
  assert.ok(unlocked.length > 1, 'other finds are not marked');
  assert.equal(chosenGoal(profile), null);
  assert.equal(seeking.goal, 'sundial', 'the profile passed in is untouched');
});

test('the title screen adds choices only once there are some', () => {
  const fresh = newProfile();
  assert.deepEqual([hasFinishedRun(fresh), hasRunChoices(fresh)], [false, false]);
  const begun = { ...fresh, stats: { ...fresh.stats, runs: 1 } };
  assert.equal(hasFinishedRun(begun), false, 'starting a run is not finishing one');

  const ahead = applyEvent(begun, { type: 'fight-won', act: 1, tier: 'normal', enemyId: 'zealot', enemyTraits: [] }).profile;
  assert.equal(ahead.stats.bestAct, 1);
  assert.equal(hasFinishedRun(ahead), false, 'winning a fight is not finishing a run');
  assert.equal(hasFinishedRun(completeProfile()), true);

  const lost = applyEvent(fresh, { type: 'run-lost', deck: 'vellum', omen: 0, act: 1, bestDamage: 40 }).profile;
  assert.deepEqual([hasFinishedRun(lost), hasRunChoices(lost)], [true, false]);
  const won = applyEvent(fresh, { type: 'run-won', deck: 'vellum', omen: 0 }).profile;
  assert.deepEqual([hasFinishedRun(won), hasRunChoices(won)], [true, true]);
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
  const base = begin({ deck: 'nacre' });
  const initialElements = new Map([...base.hand, ...base.drawPile].map((c) => [c.uid, c.element]));
  // Drain drawPile so the next discard forces a reshuffle from discardPile.
  let run = { ...base, drawPile: base.drawPile.slice(0, 1), discardPile: base.drawPile.slice(1) };
  run = discardCards(run, first(run, 5), seeded(7)).run;
  const uids = run.hand.map((c) => c.uid);
  assert.equal(new Set(uids).size, uids.length, 'no duplicate uids in hand after reshuffle');
  for (const c of [...run.hand, ...run.drawPile]) {
    assert.equal(c.element, initialElements.get(c.uid), 'Nacre element stays fixed within a fight');
  }
});

test('Daily Deal Omens advance one at a time, lost Dailies keep dailyDate, and Porcelain opens the Apothecary', () => {
  const atOmen1 = { ...newProfile(), mechanics: ['traits', 'omens'], omen: 1 };
  const dailyWin = applyEvent(atOmen1, { type: 'run-won', deck: 'vellum', omen: 2, dailyDate: '2026-04-06' });
  assert.equal(dailyWin.profile.omen, 2, 'Omen II is not skipped');
  assert.deepEqual(dailyWin.unlocked.filter((u) => u.kind === 'omen').map((u) => u.id), ['2']);

  const dailyLoss = applyEvent(newProfile(), {
    type: 'run-lost', deck: 'vellum', omen: 1, act: 2, bestDamage: 120, seed: 'ABCD12', dailyDate: '2026-04-06',
  }).profile;
  assert.equal(dailyLoss.stats.history[0].dailyDate, '2026-04-06');

  const porcelain = begin({ deck: 'porcelain' });
  const shop = openShop(win(porcelain).run, { curios: STARTING_CURIOS, mechanics: [], reagents: STARTING_REAGENTS }, seeded()).run;
  assert.ok(shop.specimen, 'Porcelain still offers a specimen before Apothecary is unlocked');
});

test('parseProfile sanitizes malformed omen, deckWins, bestHand, and history fields', () => {
  const dirty = parseProfile({
    version: 1,
    omen: 2.7,
    stats: {
      runs: 3,
      wins: 1,
      deckWins: ['bad'],
      bestHand: { damage: 500, kind: 'not_a_hand', deck: 'not_a_deck' },
      history: [null, { deck: 'bad', omen: 0, won: true, act: 3, bestDamage: 10 }, { deck: 'vellum', omen: 1.9, won: true, act: 3, bestDamage: 250 }],
    },
  });
  assert.equal(dirty.omen, 2);
  assert.deepEqual(dirty.stats.deckWins, {});
  assert.equal(dirty.stats.bestHand, undefined);
  assert.equal(dirty.stats.history.length, 1);
  assert.equal(dirty.stats.history[0].omen, 1);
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

  const plain = startRun({ ...options, traits: false });
  const last = { ...plain, encounterIndex: plain.encounters.length - 1, enemyHp: 1 };
  const won = playCards(last, first(last, 1)).events.find((e) => e.type === 'run-won');
  const ready = { ...newProfile(), mechanics: ['apothecary', 'tomes', 'traits'], stats: { ...newProfile().stats, wins: 1 } };
  const { profile } = applyEvent(ready, won);
  assert.ok(!profile.mechanics.includes('omens'), 'Omens need a win against enemy traits');
  assert.equal(profile.stats.history[0].traits, false);
  assert.equal(parseProfile(JSON.parse(JSON.stringify(profile))).stats.history[0].traits, false);
  assert.ok(applyEvent(ready, { ...won, traits: true }).profile.mechanics.includes('omens'));
});

test('Curios that ask for a different hand read the fight so far', () => {
  const cards = (list) => list.map(([rank, element], i) => ({ id: `c${i}`, uid: `u${i}`, rank, element }));
  const curio = (id) => RELIC_POOL.filter((r) => r.id === id);
  const lit = (run, ids) => scoreCards(run, run.hand.filter((c) => ids.includes(c.id))).relicTriggers.map((t) => t.badge);
  const hand = cards([[9, 'fire'], [9, 'frost'], [14, 'fire'], [4, 'fire'], [6, 'nature'], [7, 'nature'], [2, 'arcane'], [3, 'frost']]);
  const fight = (id) => ({ ...begin(), enemyHp: 9999, hand, relics: curio(id) });

  let run = fight('harlequin-mask');
  assert.deepEqual(lit(run, ['c0']), [], 'the first play has nothing to differ from');
  run = { ...playCards(run, ['c0', 'c1'], seeded()).run, hand };
  assert.deepEqual(run.fightHands, ['pair']);
  assert.deepEqual(lit(run, ['c0', 'c1']), []);
  assert.deepEqual(lit(run, ['c2']), ['×2']);
  const { fightHands: _, ...older } = run;
  assert.deepEqual(lit(older, ['c0', 'c1']), [], 'a fight saved before this still knows its last hand');
  assert.deepEqual(startFight(run, 1, seeded()).fightHands, []);

  run = fight('gamblers-sleeve');
  assert.deepEqual(lit(run, ['c0', 'c1']), ['+24']);
  assert.deepEqual(lit(run, ['c2']), []);
  const stone = { ...run, hand: hand.map((c) => (c.id === 'c2' ? { ...c, treatment: 'fossil' } : c)) };
  assert.deepEqual(lit(stone, ['c0', 'c1']), [], 'a Fossil has no rank to keep');

  run = fight('lingering-censer');
  assert.deepEqual(lit(run, ['c2']), []);
  const after = (ids) => ({ ...discardCards(run, ids, seeded()).run, hand });
  assert.equal(after(['c4', 'c0']).lingering, undefined);
  assert.equal(after(['c4', 'c5']).lingering, 'nature');
  const smoke = after(['c3']);
  assert.deepEqual(lit(smoke, ['c2']), ['+4']);
  assert.deepEqual(lit(smoke, ['c4']), []);
  assert.equal(playCards(smoke, ['c4'], seeded()).run.lingering, undefined, 'one play clears the air');
  const chimera = { ...run, hand: hand.map((c) => (c.id === 'c3' ? { ...c, treatment: 'chimera' } : c)) };
  assert.equal(discardCards(chimera, ['c3'], seeded()).run.lingering, undefined);
});

test('the three late Curios are earned by the plays they reward', () => {
  const ids = (event) => applyEvent(newProfile(), event).unlocked.map((u) => u.id);
  const play = { type: 'play', kind: 'flush', elementCount: 1, straightsThisRun: 0 };
  assert.ok(ids({ ...play, handsThisFight: 3 }).includes('harlequin-mask'));
  assert.ok(!ids({ ...play, handsThisFight: 2 }).includes('harlequin-mask'));
  const won = { type: 'fight-won', tier: 'normal', lethalCards: 2, playsLeft: 1, discardsLeft: 1, allWeakness: false };
  assert.ok(ids({ ...won, heldAces: 2 }).includes('gamblers-sleeve'));
  assert.ok(ids({ type: 'discard', count: 4, oneElement: true }).includes('lingering-censer'));
  assert.ok(!ids({ type: 'discard', count: 4, oneElement: false }).includes('lingering-censer'));
});

test('a carried reagent sells for half its price, and only in the shop', () => {
  const run = { ...begin(), satchel: ['rune-ink', 'molten-glass'] };
  assert.equal(sellReagent(run, 0).run, run, 'nobody buys during a fight');
  const shop = { ...run, phase: 'shop' };
  const sold = sellReagent(shop, 0).run;
  assert.deepEqual(sold.satchel, ['molten-glass']);
  assert.equal(sold.gold, shop.gold + reagentSellValue('rune-ink'));
  assert.equal(sellReagent(shop, 2).run, shop);
  for (const r of Object.values(REAGENTS)) assert.ok(reagentSellValue(r.id) < r.cost, `${r.id} never sells for a profit`);
});

test('a full shelf has no room until something is sold', () => {
  const curio = (id) => RELIC_POOL.find((r) => r.id === id);
  const [give, want] = [curio('lone-wolf'), curio('mimics-tooth')];
  const full = [give, ...RELIC_POOL.filter((r) => r !== give && r !== want).slice(0, 4)];
  const shop = { ...begin(), phase: 'shop', relics: full, shopRelics: [want], gold: want.cost - sellValue(give) };
  assert.equal(buyCurio({ ...shop, gold: 50 }, want.id).run.relics.length, 5, 'there is no room for a sixth');
  const bought = buyCurio(sellCurio(shop, give.id).run, want.id).run;
  assert.equal(bought.gold, 0, 'the sale helps to pay');
  assert.deepEqual(bought.relics.map((r) => r.id), [...full.slice(1), want].map((r) => r.id));
});

test('a Curio that keeps count states what it then scores', () => {
  const dealt = begin();
  const template = dealt.template.map((c, i) => (i < 6 ? { ...c, treatment: 'gilded' } : c));
  const base = { ...dealt, template, encounterIndex: 6, gold: 12, discarded: 7 };
  for (const id of ['hunters-ledger', 'gilded-coinpurse', 'curators-seal', 'alchemist-flask', 'winnowing-fan']) {
    const run = { ...base, relics: [RELIC_POOL.find((r) => r.id === id)] };
    const bare = scoreCards({ ...run, relics: [] }, run.hand.slice(0, 1));
    const scored = scoreCards(run, run.hand.slice(0, 1));
    const said = curioStanding(run, run.relics[0]);
    const [, sign, amount] = said.match(/\{([br]):\+(\d+)/);
    const key = sign === 'b' ? 'totalPower' : 'totalMult';
    assert.equal(scored[key] - bare[key], Number(amount), `${id}: ${said}`);
  }
  assert.equal(curioStanding(base, RELIC_POOL.find((r) => r.id === 'twin-fang-dagger')), null);
  const ledger = RELIC_POOL.find((r) => r.id === 'hunters-ledger');
  assert.equal(curioStanding({ ...base, encounterIndex: 0 }, ledger), 'Adds nothing now.');
  assert.equal(curioStanding({ ...base, phase: 'shop', encounterIndex: 5 }, ledger), curioStanding(base, ledger), 'the fight just won counts in its shop');
});

test('the next normal or elite is a choice of two, and the seed deals the same either way', () => {
  const won = win(startRun({ deck: 'vellum', omen: 0, curios: STARTING_CURIOS, traits: true, seed: 'RIVALS' }));
  assert.equal(openShop(won.run, { ...unlocked, mechanics: [] }).run.rival, null, 'a first shop offers no choice yet');
  const { run: shop } = openShop(won.run, unlocked);
  const plain = openShop(won.run, { ...unlocked, mechanics: ['apothecary'] }).run;
  assert.equal(shop.rngState === undefined, false);
  assert.deepEqual(plain.rival, shop.rival, 'the pair belongs to the seed');
  const next = shop.encounters[1];
  assert.equal(shop.rival.tier, 'elite');
  assert.ok(shop.rival.raised && !next.raised, 'the second has the stakes raised');
  assert.equal(shop.rival.maxHp, Math.round((next.maxHp * 1.35) / 10) * 10);
  assert.equal(shop.rival.traits.length, next.traits.length + 1);
  assert.notEqual(shop.rival.weakness, next.weakness);
  assert.ok(!shop.encounters.some((e) => e.id === shop.rival.id));
  assert.equal(shop.rival.rewardGold, next.rewardGold);
  assert.ok(next.freeReroll && !shop.rival.freeReroll);
  assert.equal(chooseRival(shop, false).run, shop);
  const chosen = chooseRival(shop, true).run;
  assert.equal(enemyOf(startFight(shop)).id, next.id);
  const met = startFight(chosen);
  assert.equal(enemyOf(met).id, shop.rival.id);
  assert.deepEqual(met.hand.map((c) => c.uid).length, startFight(shop).hand.length);
  assert.equal(met.rival, null);
  assert.equal(chooseRival(met, true).run, met, 'only in the shop');
  const after = openShop(win(met).run, unlocked).run;
  assert.equal(after.freeRerollAvailable, false);
  assert.ok(openShop(win(startFight(shop)).run, unlocked).run.freeRerollAvailable);
  assert.equal(after.rival, null, 'a boss waits for everyone');
  const cage = openShop(win(startRun({ deck: 'vellum', omen: 0, curios: STARTING_CURIOS, traits: true, seed: 'CAGE', challenge: 'gilded-cage' })).run, unlocked).run;
  assert.equal(cage.rival.rewardGold, 0);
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
  end('run-won', '2026-12-30', { act: 3 });
  end('run-won', '2026-12-31', { act: 3 });
  assert.equal(dailyStreak(profile, '2027-01-01'), 2, 'today is still open');
  end('run-won', '2027-01-01', { act: 3 });
  end('run-lost', '2027-01-01', { act: 5, endless: true });
  assert.equal(dailyStreak(profile, '2027-01-01'), 3);
  assert.equal(dailyOn(profile, '2027-01-01').tries, 1);
  assert.equal(dailyStreak(profile, '2027-01-03'), 0);
  assert.deepEqual(parseProfile(JSON.parse(JSON.stringify(profile))).stats.dailies, profile.stats.dailies);
});

test('a Daily Deal streak outlasts the thirty detailed records, including after restore', () => {
  let profile = newProfile();
  for (let day = 1; day <= 31; day++) {
    const dailyDate = `2027-01-${String(day).padStart(2, '0')}`;
    profile = applyEvent(profile, { type: 'run-won', deck: 'vellum', omen: 0, dailyDate }).profile;
  }
  assert.equal(profile.stats.dailies.length, 30);
  assert.equal(dailyStreak(profile, '2027-01-31'), 31);
  assert.equal(dailyStreak(importProfileCode(exportProfileCode(profile)), '2027-02-01'), 31);
});

test('a Curio keeps the highest Omen it has been carried to a win at', () => {
  const pick = (id) => RELIC_POOL.find((r) => r.id === id);
  const carried = { ...begin(), omen: 2, encounterIndex: 8, relics: [pick('ember-signet'), pick('metronome')] };
  const event = win(carried).events.at(-1);
  assert.deepEqual(event.curios, ['ember-signet', 'metronome']);
  let { profile } = applyEvent(newProfile(), event);
  ({ profile } = applyEvent(profile, { ...event, omen: 0, curios: ['ember-signet', 'sundial'] }));
  assert.deepEqual(profile.stats.curioBestOmen, { 'ember-signet': 2, metronome: 2, sundial: 0 });
  assert.deepEqual(parseProfile(JSON.parse(JSON.stringify(profile))), profile);
  const odd = { ...profile, stats: { ...profile.stats, curioBestOmen: { 'ember-signet': 99, nonsense: 3, sundial: 'x' } } };
  assert.deepEqual(parseProfile(odd).stats.curioBestOmen, { 'ember-signet': 6 });
  assert.equal(newProfile().stats.curioBestOmen, undefined);
});

test('growing Curios start small and build with the run', () => {
  const pick = (id) => RELIC_POOL.find((r) => r.id === id);
  const flush = [2, 5, 7, 9, 12].map((rank, i) => ({ id: `g${i}`, uid: `g${i}`, rank, element: 'arcane' }));
  const base = { ...begin(), hand: flush, relics: [pick('elemental-chalice')] };
  const later = { ...base, runStats: { ...base.runStats, hands: { flush: 9, straight_flush: 1, straight: 4 } } };
  assert.equal(scoreCards(base, flush).relicTriggers[0].xMult, 1.75);
  assert.equal(scoreCards(later, flush).relicTriggers[0].xMult, 3.25);
  assert.equal(curioStanding(later, pick('elemental-chalice')), 'Now {r:×3.25 Mult}.');
  assert.equal(curioStanding(later, pick('runic-compass')), 'Now {r:×3.25 Mult}.');
  const spent = { ...base, discardsLeft: 0, runStats: { ...base.runStats, discardsMade: 10 }, relics: [pick('empty-quiver')] };
  assert.equal(scoreCards(spent, flush).relicTriggers[0].xMult, 2);
  assert.equal(scoreCards({ ...spent, discardsLeft: 1 }, flush).relicTriggers.length, 0);
});

test('a reroll with few Curios unlocked never leaves a gap or a repeat', () => {
  const few = { ...unlocked, curios: STARTING_CURIOS.slice(0, 4) };
  let run = { ...openShop(win(begin()).run, few, seeded(2)).run, gold: 200 };
  for (let i = 0; i < 8; i++) {
    run = rerollShop(run, few, seeded(i + 3)).run;
    const ids = run.shopRelics.map((r) => r.id);
    assert.equal(ids.length, 3);
    assert.equal(new Set(ids).size, 3);
  }
});

test('a Tome adds a level to what a hand starts from', () => {
  const [one, two] = [handAtLevel('pair', 1), handAtLevel('pair', 2)];
  assert.ok(two.power > one.power && two.mult > one.mult);
  assert.equal(handAtLevel('pair', 1, 1.5).mult, Math.ceil(one.mult * 1.5));
});

test('Chimera shares an element with matching cards when discarding for Lingering Censer', () => {
  const hand = [
    { id: 'a', uid: 'ua', rank: 4, element: 'fire' },
    { id: 'b', uid: 'ub', rank: 7, element: 'fire' },
    { id: 'c', uid: 'uc', rank: 9, element: 'fire' },
    { id: 'd', uid: 'ud', rank: 10, element: 'frost', treatment: 'chimera' },
  ];
  const run = { ...begin(), hand, discardsLeft: 2 };
  const after = discardCards(run, ['a', 'b', 'c', 'd'], seeded(1));
  assert.equal(after.run.lingering, 'fire');
  assert.ok(after.events.some((e) => e.type === 'discard' && e.count === 4 && e.oneElement));

  const chimerasOnly = { ...begin(), hand: [{ id: 'x', uid: 'ux', rank: 5, element: 'fire', treatment: 'chimera' }], discardsLeft: 2 };
  assert.equal(discardCards(chimerasOnly, ['x'], seeded(1)).run.lingering, undefined);
});

test('Gilded Purse shop standing reflects gold remaining after purchase, and Endless fight wins update bestAct', () => {
  const purse = RELIC_POOL.find((r) => r.id === 'gilded-coinpurse');
  const shop = { ...begin(), phase: 'shop', relics: [], gold: purse.cost };
  assert.equal(curioStanding(shop, purse), 'Adds nothing now.');
  assert.equal(curioStanding({ ...shop, gold: purse.cost + 5 }, purse), 'Now {b:+5 Power}.');

  const act4 = { ...begin(), endless: true };
  act4.encounters[act4.encounterIndex] = { ...act4.encounters[act4.encounterIndex], act: 3 };
  const move = win(act4);
  const profile = move.events.reduce((p, e) => applyEvent(p, e).profile, newProfile());
  assert.equal(profile.stats.bestAct, 4);
});

test('a seed copied by hand deals the same run with or without its hyphen', () => {
  const seed = generateSeed(seeded());
  for (const typed of [seed, seed.toLowerCase(), seed.replace('-', ''), ` ${seed.replace('-', ' ')} `]) assert.equal(enteredSeed(typed), seed);
  assert.equal(enteredSeed('daily-20261225'), 'DAILY-20261225');
  assert.equal(enteredSeed('my own seed'), 'MYOWNSEED');
  assert.equal(enteredSeed('  '), '');
});

test('interest, Minting Die, and Gilded Egg reward economic play', () => {
  assert.deepEqual([interestFor(0), interestFor(4), interestFor(5), interestFor(19), interestFor(25)], [0, 0, 1, 3, 4]);
  const die = RELIC_POOL.find((r) => r.id === 'minting-die');
  const egg = RELIC_POOL.find((r) => r.id === 'gilded-egg');
  const won = win({ ...begin(), gold: 15, discardsLeft: 3, relics: [die, egg] });
  const { run: shop, bounty } = openShop(won.run, unlocked, seeded());
  assert.equal(bounty.interest, 3);
  assert.equal(bounty.mintingBonus, 3);
  assert.equal(shop.gold, 15 + bounty.reward + bounty.unusedPlays + 3 + 3);
  assert.equal(sellValue(egg, shop), 5, 'Gilded Egg grows by +$3 after a win');
  assert.equal(curioStanding(shop, egg), 'Now sells for $5.');
  const sold = sellCurio(shop, egg.id);
  assert.equal(sold.run.gold, shop.gold + 5);
  assert.ok(sold.events.some((e) => e.type === 'curio-sold'));
});

test('scaling, positional, and rule-bending Curios work as specified', () => {
  const pick = (id) => RELIC_POOL.find((r) => r.id === id);
  const cards = (list) => list.map(([rank, element, treatment], i) => ({ id: `c${i}`, uid: `u${i}`, rank, element, ...(treatment ? { treatment } : {}) }));
  const base = begin();

  // Four-Pointed Star: 4-card Flush and 4-card Straight.
  const starRun = { ...base, relics: [pick('four-pointed-star')] };
  assert.equal(scoreCards(starRun, cards([[2, 'fire'], [5, 'fire'], [9, 'fire'], [12, 'fire']])).patternKey, 'flush');
  assert.equal(scoreCards(starRun, cards([[4, 'fire'], [5, 'frost'], [6, 'nature'], [7, 'arcane']])).patternKey, 'straight');

  // Twin Prism: Fire/Frost share a suit for Flushes.
  const prismRun = { ...base, relics: [pick('twin-prism')] };
  assert.equal(scoreCards(prismRun, cards([[2, 'fire'], [5, 'frost'], [8, 'fire'], [10, 'frost'], [13, 'fire']])).patternKey, 'flush');

  // Gilded Tray: every played card scores, once there is a hand worth the name.
  const trayRun = { ...base, relics: [pick('gilded-tray')] };
  const trayScore = scoreCards(trayRun, cards([[9, 'fire'], [9, 'frost'], [9, 'nature'], [6, 'arcane'], [2, 'fire']]));
  assert.equal(trayScore.patternKey, 'three_of_a_kind');
  assert.equal(trayScore.scoringIds.length, 5);
  assert.equal(scoreCards(trayRun, cards([[9, 'fire'], [9, 'frost'], [4, 'nature']])).scoringIds.length, 2);

  // Twin Fang grows from one pair to two, and turns to three of a rank.
  const fang = (list) => scoreCards({ ...base, relics: [pick('twin-fang-dagger')] }, cards(list)).relicTriggers[0].addMult;
  assert.equal(fang([[9, 'fire'], [9, 'frost']]), 4);
  assert.equal(fang([[9, 'fire'], [9, 'frost'], [4, 'fire'], [4, 'frost']]), 8);
  assert.equal(fang([[9, 'fire'], [9, 'frost'], [9, 'nature'], [4, 'fire'], [4, 'frost']]), 10);

  // Mirror Frame copies the Curio to its right.
  const pairHand = cards([[9, 'fire'], [9, 'frost']]);
  const mirrorRun = { ...base, relics: [pick('mirror-frame'), pick('twin-fang-dagger')] };
  const singleRun = { ...base, relics: [pick('twin-fang-dagger')] };
  const mirrorScore = scoreCards(mirrorRun, pairHand);
  const singleScore = scoreCards(singleRun, pairHand);
  assert.equal(mirrorScore.totalMult - singleScore.totalMult, 4);
  assert.equal(mirrorScore.relicTriggers.length, 2);
  assert.equal(curioStanding(mirrorRun, pick('mirror-frame')), 'Copying Twin Fang.');

  // Scholar's Quill, Cinder Urn, Unbroken Seal standings and scoring.
  const quill = pick('scholars-quill');
  const urn = pick('cinder-urn');
  const seal = pick('unbroken-seal');
  const scaledRun = {
    ...base,
    relics: [urn, seal, quill],
    runStats: { ...base.runStats, cardsLost: 3, cleanStreak: 4 },
    pokerLevels: { pair: 2, flush: 4 },
  };
  assert.equal(curioStanding(scaledRun, quill), 'Now {r:×2.5 Mult} on Flush.');
  assert.equal(scoreCards({ ...scaledRun, relics: [quill] }, pairHand).relicTriggers[0].xMult, 1.5);
  assert.equal(curioStanding(scaledRun, urn), 'Now {r:+9 Mult}.');
  assert.equal(curioStanding(scaledRun, seal), 'Now {r:+8 Mult}.');
});

test('High Card Tome is available, Five of a Kind Tome unlocks after playing it, and actBossOf telegraphs the act boss', () => {
  const base = openShop(win(begin()).run, unlocked, seeded()).run;
  const boss = actBossOf(base);
  assert.ok(boss && boss.isBoss && boss.act === 0);

  let sawHighCard = false;
  let sawFiveOfAKind = false;
  for (let i = 1; i <= 40; i++) {
    const offers = openShop(win(begin()).run, unlocked, seeded(i)).run.shrineOffers;
    if (offers.some((o) => o.patternKey === 'high_card')) sawHighCard = true;
    if (offers.some((o) => o.patternKey === 'five_of_a_kind')) sawFiveOfAKind = true;
  }
  assert.ok(sawHighCard, 'High Card Tome appears in shops');
  assert.ok(!sawFiveOfAKind, 'Five of a Kind Tome stays hidden until played');

  const withFive = { ...win(begin()).run, runStats: { tomes: 0, straights: 0, hands: { five_of_a_kind: 1 } } };
  let sawSecret = false;
  for (let i = 1; i <= 40; i++) {
    const offers = openShop(withFive, unlocked, seeded(i)).run.shrineOffers;
    if (offers.some((o) => o.patternKey === 'five_of_a_kind')) sawSecret = true;
  }
  assert.ok(sawSecret, 'Five of a Kind Tome joins the shop pool once played');
});

test('a carried reagent can be used on the shop sample, and a raised opponent pays for its health', () => {
  const shop = { ...openShop(win(begin()).run, unlocked, seeded()).run, gold: 20 };
  assert.equal(shop.shopSample.length, 7);
  const burnOffer = { id: 'burn-1', reagent: 'brimstone', cost: 3, purchased: false };
  const withBurn = { ...shop, apothecary: [burnOffer] };
  const packed = buyReagent({ ...withBurn, satchel: [] }, 'burn-1').run;
  assert.equal(applyShopReagent(packed, 1, [shop.shopSample[0].uid]).run, packed, 'an empty slot does nothing');
  const applied = applyShopReagent(packed, 0, [shop.shopSample[0].uid, shop.shopSample[1].uid], seeded(3)).run;
  assert.equal(applied.template.length, 50);
  assert.equal(applied.runStats.cardsLost, 2);
  assert.equal(applied.apothecary[0].purchased, true);
  assert.deepEqual(applied.satchel, []);
  assert.equal(applied.gold, 17);

  // encounterIndex 2, so next is the act II normal at index 3.
  const beforeAct2Normal = { ...openShop(win({ ...begin({ traits: true }), encounterIndex: 2 }).run, unlocked, seeded()).run };
  const normalHp = beforeAct2Normal.encounters[3].maxHp;
  const fight = startFight(chooseRival(beforeAct2Normal, true).run, undefined, seeded(4));
  assert.equal(fight.wageredFight, true);
  assert.equal(enemyOf(fight).maxHp, Math.round((normalHp * 1.4) / 10) * 10);
  assert.equal(enemyOf(fight).traits.length, 1);
  const wonWager = openShop(win(fight).run, unlocked, seeded(5));
  assert.equal(wonWager.bounty.wagerBonus, WAGER_GOLD_BONUS);
  assert.ok(wonWager.run.specimen, 'winning a raised fight guarantees a Specimen');
  assert.ok(wonWager.run.crate, 'and a crate is for sale beside it');
  // A bet made in a save from before the pair held one still stands, and is never made twice.
  const older = startFight({ ...beforeAct2Normal, wagerNext: true }, undefined, seeded(4));
  assert.ok(older.wageredFight && !older.wagerNext);
  assert.equal(enemyOf(older).maxHp, enemyOf(fight).maxHp);
  assert.equal(enemyOf(startFight({ ...chooseRival(beforeAct2Normal, true).run, wagerNext: true }, undefined, seeded(4))).maxHp, enemyOf(fight).maxHp);

  // encounterIndex 0, so next is the act I elite at index 1.
  const beforeElite = openShop(win(begin({ traits: true })).run, unlocked, seeded()).run;
  const eliteHp = beforeElite.encounters[1].maxHp;
  const eliteWager = startFight(chooseRival(beforeElite, true).run, undefined, seeded(7));
  assert.equal(eliteWager.wageredFight, true);
  assert.equal(enemyOf(eliteWager).maxHp, Math.round((eliteHp * 1.35) / 10) * 10);
  const wonElite = openShop(win(eliteWager).run, unlocked, seeded(8));
  assert.equal(wonElite.bounty.wagerBonus, WAGER_ELITE_GOLD_BONUS);
  assert.ok(wonElite.run.specimen, 'winning a raised elite guarantees a Specimen');
});

test('Act Charters persist across rerolls, apply permanent rules, and Bosses open a Trophy Cache', () => {
  const shop = { ...openShop(win(begin()).run, unlocked, seeded(1)).run, gold: 30, shopCharter: 'free-reroll' };
  const afterReroll = rerollShop(shop, unlocked, seeded(2)).run;
  assert.equal(afterReroll.shopCharter, 'free-reroll', 'rerolls keep the Act Charter');

  const bought = buyCharter(afterReroll, 'free-reroll').run;
  assert.equal(bought.shopCharter, null);
  assert.ok(bought.charters.includes('free-reroll'));
  assert.equal(bought.freeRerollAvailable, true);
  const freeRoll = rerollShop(bought, unlocked, seeded(3)).run;
  assert.equal(freeRoll.gold, bought.gold, 'House Favor makes the first reroll free');
  assert.equal(freeRoll.freeRerollAvailable, false);

  // Defeating an Act I Boss opens a 3-reagent Apothecary and guarantees a Specimen.
  const bossWin = win({ ...begin(), encounterIndex: 2 }).run;
  const bossShop = openShop(bossWin, unlocked, seeded(4)).run;
  assert.equal(bossShop.apothecary.length, 3);
  assert.ok(bossShop.specimen);
});

test('combat-engine Curios, Shifting trait, and Curator Challenges work end to end', () => {
  const pick = (id) => RELIC_POOL.find((r) => r.id === id);

  // Carving Knife permanently hones the first scoring card; Wax Seal copies a single card on Play 1.
  const knifeRun = { ...begin(), relics: [pick('carving-knife'), pick('wax-seal')], enemyHp: 9999 };
  const playedCard = knifeRun.hand[0];
  const afterPlay = playCards(knifeRun, [playedCard.id], seeded(9)).run;
  assert.equal(afterPlay.template.find((c) => c.uid === playedCard.uid).bonusPower, 4);
  assert.equal(afterPlay.template.length, 53, 'Wax Seal adds a copy to the deck');

  // Brass Vane shifts resistance on first discard.
  const vaneRun = { ...begin(), relics: [pick('weathervane')] };
  const oldRes = enemyOf(vaneRun).resistance;
  const afterDiscard = discardCards(vaneRun, [vaneRun.hand[0].id], seeded(11)).run;
  assert.notEqual(enemyOf(afterDiscard).resistance, oldRes);
  assert.equal(afterDiscard.vaneUsed, true);

  // Field Press puts a reagent in satchel after defeating an Elite.
  const pressRun = { ...begin(), encounterIndex: 1, relics: [pick('herbarium')], enemyHp: 1 };
  const afterElite = playCards(pressRun, [pressRun.hand[0].id], seeded(12)).run;
  assert.equal(afterElite.satchel.length, 1);

  // Shifting swaps weakness and resistance after a non-lethal play.
  const shiftRun = startRun({ deck: 'vellum', omen: 0, curios: STARTING_CURIOS, traits: true, challenge: 'shifting-table' }, seeded(13));
  const eBefore = enemyOf(shiftRun);
  const afterShift = playCards({ ...shiftRun, enemyHp: 9999 }, [shiftRun.hand[0].id], seeded(14)).run;
  assert.equal(enemyOf(afterShift).weakness, eBefore.resistance);
  assert.equal(enemyOf(afterShift).resistance, eBefore.weakness);

  // Challenges apply their setup rules.
  const glass = startRun({ deck: 'vellum', omen: 0, curios: STARTING_CURIOS, traits: true, challenge: 'glass-menagerie' }, seeded(15));
  assert.equal(glass.template.filter((c) => c.treatment === 'crystal').length, 8);
  assert.equal(rulesOf(glass).maxCurios, 3);
  const mini = startRun({ deck: 'vellum', omen: 0, curios: STARTING_CURIOS, traits: true, challenge: 'minimalist' }, seeded(16));
  assert.equal(mini.template.length, 28);
  assert.equal(fightRulesOf(mini).plays, 3);
  const allIn = startRun({ deck: 'vellum', omen: 0, curios: STARTING_CURIOS, traits: true, challenge: 'all-in' }, seeded(17));
  assert.equal(allIn.wageredFight, true);
  assert.ok(allIn.relics.some((r) => r.id === 'wager-coin'));
});

test('trade-off Curios, Scribes Pin, Tome targeting, card ordering, puzzle traits, and Omen VI Bound Curios', () => {
  const pick = (id) => RELIC_POOL.find((r) => r.id === id);

  // Clockwork Key (+2 plays, 0 discards) & Lead Plummet (+30 Power, hand size -1).
  const keyRun = { ...begin(), relics: [pick('clockwork-key'), pick('lead-plummet')] };
  assert.equal(fightRulesOf(keyRun).plays, 6);
  assert.equal(fightRulesOf(keyRun).discards, 0);
  assert.equal(fightRulesOf(keyRun).handSize, 7);
  assert.ok(scoreCards(keyRun, [keyRun.hand[0]]).relicTriggers.some((t) => t.relicId === 'lead-plummet' && t.addPower === 30));

  // Siphon Vial strips non-Fossil treatments from scoring cards and scales x0.35 Mult each.
  const base = begin();
  const gildedCard = { ...base.hand[0], treatment: 'gilded' };
  const siphonRun = {
    ...base,
    relics: [pick('siphon-vial')],
    hand: [gildedCard, ...base.hand.slice(1)],
    template: base.template.map((c) => (c.uid === gildedCard.uid ? { ...c, treatment: 'gilded' } : c)),
    enemyHp: 9999,
  };
  const afterSiphon = playCards(siphonRun, [gildedCard.id], seeded(20)).run;
  assert.equal(afterSiphon.runStats.treatmentsAbsorbed, 1);
  assert.equal(afterSiphon.template.find((c) => c.uid === gildedCard.uid).treatment, undefined);
  assert.equal(curioStanding(afterSiphon, pick('siphon-vial')), 'Now {r:×1.35 Mult}.');

  // Tally Stick (+2 Mult for each time this hand was played before) & Mourning Locket (+6 Power & +2 Mult per held Face).
  const tallyRun = { ...base, relics: [pick('tally-stick')], runStats: { ...base.runStats, hands: { high_card: 3, flush: 1 } } };
  assert.equal(scoreCards(tallyRun, [tallyRun.hand[0]]).relicTriggers[0].addMult, 6);
  assert.equal(curioStanding(tallyRun, pick('tally-stick')), 'Now {r:+6 Mult} on High Card.');
  const faceHeld = [
    { id: 'f1', uid: 'uf1', rank: 13, element: 'fire' },
    { id: 'f2', uid: 'uf2', rank: 12, element: 'frost' },
    { id: 'a1', uid: 'ua1', rank: 14, element: 'frost' }, // An Ace is no Face card.
    { id: 'p1', uid: 'up1', rank: 5, element: 'nature' },
  ];
  const locketRun = { ...base, hand: faceHeld, relics: [pick('mourning-locket')] };
  const locketTrig = scoreCards(locketRun, [faceHeld[3]]).relicTriggers[0];
  assert.deepEqual([locketTrig.addPower, locketTrig.addMult], [12, 4]);

  // Beggar's Bowl grants a reagent when winning with $4 or less.
  const bowlRun = { ...base, gold: 3, relics: [pick('beggars-bowl')], enemyHp: 1 };
  const afterBowl = playCards(bowlRun, [bowlRun.hand[0].id], seeded(21)).run;
  assert.equal(afterBowl.satchel.length, 1);

  // Scribe's Pin levels up the winning hand when held in hand on lethal play.
  const scribeHand = [
    { ...base.hand[0], pin: undefined },
    { ...base.hand[1], pin: 'silver' },
    ...base.hand.slice(2),
  ];
  const scribeRun = { ...base, hand: scribeHand, enemyHp: 1 };
  const afterScribe = playCards(scribeRun, [scribeHand[0].id], seeded(22)).run;
  assert.equal(afterScribe.pokerLevels.high_card, 2);

  // Illuminated Margin guarantees the most-played hand appears as a Tome in the shop.
  const favored = {
    ...win(base).run,
    charters: ['deep-tomes'],
    runStats: { ...base.runStats, hands: { full_house: 5, pair: 1 } },
  };
  const favoredShop = openShop(favored, unlocked, seeded(23)).run;
  assert.ok(favoredShop.shrineOffers.some((o) => o.patternKey === 'full_house'));

  // A boss always brings someone, and answerEvent makes their bargain.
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

  // Manual card ordering via moveCard reorders run.hand cleanly.
  const firstId = base.hand[0].id;
  const moved = moveCard(base, firstId, 3).run;
  assert.equal(moved.hand[3].id, firstId);

  // Volatile & Crescendo puzzle traits affect scoring.
  const e0 = enemyOf(base);
  const volEnemy = { ...e0, traits: ['volatile'] };
  const weakCard = { id: 'vw', uid: 'uvw', rank: 8, element: volEnemy.weakness };
  const volScore = scoreCards({ ...base, encounters: base.encounters.map((e, i) => (i === 0 ? volEnemy : e)) }, [weakCard]);
  assert.equal(volScore.elementalMult, 1.5);

  const crescEnemy = { ...e0, traits: ['crescendo'] };
  const crescRun = { ...base, encounters: base.encounters.map((e, i) => (i === 0 ? crescEnemy : e)) };
  const firstPlayDmg = scoreCards({ ...crescRun, turnsLeft: 4 }, [weakCard]).finalDamage;
  const secondPlayDmg = scoreCards({ ...crescRun, turnsLeft: 3 }, [weakCard]).finalDamage;
  assert.ok(secondPlayDmg > firstPlayDmg * 2, 'Crescendo halves Play 1 and boosts later plays');

  // Omen VI (Iron Binding) marks some Act II+ shop Curios as Bound and prevents selling them.
  const omen6 = startRun({ deck: 'vellum', omen: 6, curios: STARTING_CURIOS, traits: true }, seeded(30));
  const act2Won = win({ ...omen6, encounterIndex: 3, gold: 50 }).run;
  let boundShop = null;
  for (let s = 1; s <= 20; s++) {
    const candidate = openShop(act2Won, unlocked, seeded(s)).run;
    if (candidate.shopBoundCurios?.length) {
      boundShop = candidate;
      break;
    }
  }
  assert.ok(boundShop, 'Omen VI produces Bound Curios in Act II+ shops');
  const boundId = boundShop.shopBoundCurios[0];
  const bought = buyCurio(boundShop, boundId).run;
  assert.ok(bought.boundCurios?.includes(boundId));
  const refuseSell = sellCurio(bought, boundId);
  assert.equal(refuseSell.run, bought, 'Bound Curios cannot be sold');
});

test('a finish adds to every play, and a Weightless Curio takes no slot', () => {
  const pick = (id) => RELIC_POOL.find((r) => r.id === id);
  const base = { ...begin(), relics: [] };
  const one = [base.hand[0]];
  const plain = scoreCards(base, one);
  const shown = (relic) => scoreCards({ ...base, relics: [relic] }, one);
  // Gilded Egg never scores, so what it adds is its finish alone.
  assert.equal(shown(withFinish(pick('gilded-egg'), 'lustrous')).totalPower, plain.totalPower + FINISHES.lustrous.addPower);
  assert.equal(shown(withFinish(pick('gilded-egg'), 'radiant')).totalMult, plain.totalMult + FINISHES.radiant.addMult);
  assert.equal(shown(withFinish(pick('gilded-egg'), 'weightless')).relicTriggers.length, 0);

  const five = RELIC_POOL.slice(0, 5);
  const offered = RELIC_POOL[6];
  const full = { ...base, phase: 'shop', gold: 50, relics: five, shopRelics: [offered] };
  assert.equal(buyCurio(full, offered.id).run, full, 'the shelf is full');
  const light = withFinish(offered, 'weightless');
  assert.equal(slotsUsed(buyCurio({ ...full, shopRelics: [light] }, light.id).run.relics), 5);
  const kept = { ...full, relics: [light, ...five.slice(0, 4)], shopRelics: [five[4]] };
  assert.equal(buyCurio(kept, five[4].id).run.relics.length, 6);
});

test('a crate is paid for once, and gives up one of three Curios', () => {
  const shop = { ...openShop(win(begin()).run, unlocked, seeded(31)).run, event: null, crate: { cost: 6, items: null }, relics: [], gold: 6 };
  assert.equal(openCrate({ ...shop, gold: 5 }, unlocked).run.crate.items, null);
  const open = openCrate(shop, unlocked).run;
  assert.equal(open.gold, 0);
  assert.equal(open.crate.items.length, 3);
  assert.equal(rerollShop({ ...open, gold: 9 }, unlocked).run.gold, 9, 'nothing is restocked while it is open');
  const taken = buyCurio(open, open.crate.items[1].id).run;
  assert.deepEqual([taken.relics.length, taken.crate, taken.gold], [1, null, 0]);
  assert.deepEqual(taken.shopRelics, open.shopRelics);
  assert.equal(leaveCrate(open).run.crate, null);
  assert.equal(leaveCrate(shop).run, shop, 'a sealed one stays');
});

test('apothecary and tome crates unpack and resolve cleanly', () => {
  const base = openShop(win(begin()).run, unlocked, seeded(31)).run;
  const apothShop = { ...base, event: null, crate: { kind: 'apothecary', cost: 4, items: null }, satchel: [], gold: 4 };
  const apothOpen = openCrate(apothShop, unlocked, seeded(7)).run;
  assert.equal(apothOpen.crate.reagents.length, 3);
  const packed = buyReagent(apothOpen, 'crate-reagent-0').run;
  assert.deepEqual([packed.satchel.length, packed.crate, packed.gold], [1, null, 0]);

  const tomeShop = { ...base, event: null, crate: { kind: 'tome', cost: 4, items: null }, gold: 4 };
  const tomeOpen = openCrate(tomeShop, unlocked, seeded(9)).run;
  assert.equal(tomeOpen.crate.tomes.length, 3);
  const studied = studyTome(tomeOpen, 'crate-tome-1').run;
  assert.equal(studied.crate, null);
  assert.equal(studied.pokerLevels[tomeOpen.crate.tomes[1]], 2);
});

test('Flush Five and Flush House are detected and scored above Five of a Kind and Full House', () => {
  const run = begin();
  const make = (rank, element, i) => ({ uid: `c${i}`, id: `c${i}`, rank, element });
  const flushFive = [make(14, 'fire', 1), make(14, 'fire', 2), make(14, 'fire', 3), make(14, 'fire', 4), make(14, 'fire', 5)];
  const flushHouse = [make(12, 'arcane', 1), make(12, 'arcane', 2), make(12, 'arcane', 3), make(8, 'arcane', 4), make(8, 'arcane', 5)];
  assert.equal(scoreCards(run, flushFive).patternKey, 'flush_five');
  assert.equal(scoreCards(run, flushHouse).patternKey, 'flush_house');
});

test('all new Curator Challenges start cleanly with their rules applied', () => {
  for (const id of ['alchemists-gambit', 'steady-hand', 'royal-court', 'hall-of-mirrors', 'high-roller']) {
    const r = startRun({ deck: 'vellum', omen: 0, curios: unlocked.curios, traits: true, challenge: id }, seeded(42));
    assert.equal(r.challenge, id);
    assert.ok(r.relics.length >= 1);
  }
});

test('a normal fight can be missed for its reward, and an elite follows', () => {
  const beaten = openShop(win({ ...begin(), encounterIndex: 2 }).run, unlocked, seeded(32)).run;
  assert.ok(beaten.skipReward);
  const shop = { ...beaten, event: null, relics: [RELIC_POOL[0]] };
  assert.equal(skipFight({ ...shop, event: 'library' }, unlocked).outcome, '');
  for (const reward of ['crate', 'finish', 'lesson', 'reagents']) {
    const { run, outcome } = skipFight({ ...shop, skipReward: reward }, unlocked);
    assert.equal(run.encounterIndex, shop.encounterIndex + 1);
    assert.equal(run.encounters[run.encounterIndex + 1].tier, 'elite');
    assert.equal(run.skipReward, null);
    assert.equal(run.gold, shop.gold);
    assert.ok(outcome);
    if (reward === 'crate') assert.equal(run.crate.cost, 0);
    if (reward === 'finish') assert.ok(run.relics[0].finish);
    if (reward === 'reagents') assert.equal(run.satchel.length, rulesOf(run).satchelSize);
  }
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

test('every event has a portrait of its own', () => {
  for (const { id } of EVENT_LIST) {
    assert.ok(existsSync(new URL(`../src/assets/events/${id}.webp`, import.meta.url)), `${id} has no portrait`);
  }
});

test('a missed fight offers only what the run still has a place for', () => {
  const shop = openShop(win(startFight(openShop(win(startFight(openShop(win(begin({ seed: 'SKIP-GONE' })).run, unlocked).run)).run, unlocked).run)).run, unlocked).run;
  const at = { ...shop, event: null, crate: null };
  const cases = [
    { skipReward: 'finish', relics: [] },
    { skipReward: 'finish', relics: [withFinish(RELIC_POOL[0], 'lustrous')] },
    { skipReward: 'reagents', satchel: STARTING_REAGENTS.slice(0, rulesOf(shop).satchelSize) },
  ];
  for (const change of cases) {
    const run = { ...at, ...change };
    assert.equal(skipOffer(run), null);
    assert.equal(skipFight(run, unlocked).run, run);
  }
  assert.ok(skipOffer({ ...at, skipReward: 'finish', relics: [RELIC_POOL[0]] }));
});

test('the Duelist warns whoever is fought next, even after a fight is missed', () => {
  const shop = openShop(win(startFight(openShop(win(startFight(openShop(win(begin({ seed: 'SKIP-DUEL' })).run, unlocked).run)).run, unlocked).run)).run, unlocked).run;
  const at = { ...shop, crate: null, skipReward: 'lesson' };
  const plain = skipFight({ ...at, event: null }, unlocked).run;
  const warned = skipFight(answerEvent({ ...at, event: 'duelist' }, 0, unlocked).run, unlocked).run;
  const health = (run) => [run.encounters[run.encounterIndex + 1], run.rival].map((e) => e.maxHp);
  assert.deepEqual(health(warned), health(plain).map((hp) => Math.round((hp * 1.4) / 10) * 10));
});

test('the Collector gives nothing the shop is selling, and asks for nothing that takes no slot', () => {
  const shop = openShop(win(begin({ seed: 'COLLECT-1' })).run, unlocked).run;
  const [first, second] = RELIC_POOL.filter((r) => r.rarity === 'rare');
  const common = RELIC_POOL.find((r) => r.id === 'gilded-egg');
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

test('a finish shines on a Mirror Frame with nothing to copy, and its badge says all it adds', () => {
  const pick = (id) => RELIC_POOL.find((r) => r.id === id);
  const triggers = (...relics) => scoreCards({ ...begin(), relics }, [begin().hand[0]]).relicTriggers.map((t) => [t.badge, t.addPower, t.addMult]);
  assert.deepEqual(triggers(withFinish(pick('mirror-frame'), 'lustrous')), [['+20', 20, undefined]]);
  assert.deepEqual(triggers(pick('mirror-frame')), []);
  assert.deepEqual(triggers(withFinish(pick('lead-plummet'), 'lustrous')), [['+50', 50, undefined]]);
  assert.deepEqual(triggers(withFinish(pick('lead-plummet'), 'radiant')), [['+4', 30, 4]]);
});

test('a silenced Curio changes no cards', () => {
  const run = { ...begin(), relics: [RELIC_POOL.find((r) => r.id === 'carving-knife')] };
  const honed = (r) => playCards(r, first(r), seeded()).run.template.filter((c) => c.bonusPower).length;
  assert.equal(honed(run), 1);
  assert.equal(honed({ ...run, hushed: 'carving-knife' }), 0);
});

test('the ledger keeps which challenge a run was, so a replay deals the same one', () => {
  const lost = { type: 'run-lost', deck: 'vellum', omen: 0, act: 1, bestDamage: 9, traits: true, seed: 'CAGE-1', challenge: 'gilded-cage' };
  const { profile } = applyEvent(newProfile(), lost);
  assert.equal(parseProfile(JSON.parse(JSON.stringify(profile))).stats.history[0].challenge, 'gilded-cage');
  profile.stats.history[0].challenge = 'unknown';
  assert.equal(parseProfile(profile).stats.history[0].challenge, undefined);
});

test('Four-Pointed Star with Chimeras finds a Straight Flush regardless of card order', () => {
  const enemy = enemyOf(begin());
  const star = RELIC_POOL.find((r) => r.id === 'four-pointed-star');
  const cards = [
    { id: 'a', uid: 'a', element: 'frost', rank: 10 },
    { id: 'b', uid: 'b', element: 'fire', rank: 6, treatment: 'chimera' },
    { id: 'c', uid: 'c', element: 'nature', rank: 7, treatment: 'chimera' },
    { id: 'd', uid: 'd', element: 'arcane', rank: 8, treatment: 'chimera' },
    { id: 'e', uid: 'e', element: 'fire', rank: 5 },
  ];
  const score = evaluatePokerScore({
    selectedCards: cards, relics: [star], patternLevels: {}, enemy, discardsLeft: 3, turnsLeft: 4, gold: 4,
  });
  assert.equal(score.patternKey, 'straight_flush');
  assert.equal(score.scoringIds.length, 4);
});

test('Velvet Cord counts held Talisman cards rather than Silver Thimble retriggers', () => {
  const enemy = enemyOf(begin());
  const cord = RELIC_POOL.find((r) => r.id === 'velvet-cord');
  const thimble = RELIC_POOL.find((r) => r.id === 'silver-thimble');
  const played = [{ id: 'p', uid: 'p', element: 'fire', rank: 9 }];
  const held = [{ id: 'h', uid: 'h', element: 'frost', rank: 4, treatment: 'talisman' }];
  const withThimble = evaluatePokerScore({
    selectedCards: played, heldCards: held, relics: [thimble, cord], patternLevels: {}, enemy, discardsLeft: 3, turnsLeft: 4, gold: 4,
  });
  assert.equal(withThimble.heldSteps.length, 2, 'Silver Thimble retriggers the held Talisman');
  const cordTrigger = withThimble.relicTriggers.find((t) => t.relicId === 'velvet-cord');
  assert.deepEqual([cordTrigger.addPower, cordTrigger.addMult], [15, 5]);
});

test('pickActCharter skips Tome and Pin charters until their systems are unlocked', () => {
  const apothecaryOnly = { mechanics: ['apothecary'], reagents: STARTING_REAGENTS };
  const rng1 = seeded(1);
  const drawn = new Set();
  for (let i = 0; i < 200; i++) drawn.add(pickActCharter([], rng1, apothecaryOnly));
  assert.equal(drawn.has('deep-tomes'), false);
  assert.equal(drawn.has('pinned-specimens'), false);

  const full = { mechanics: ['apothecary', 'tomes'], reagents: [...STARTING_REAGENTS, 'brass-pin'] };
  const rng2 = seeded(1);
  const drawnFull = new Set();
  for (let i = 0; i < 200; i++) drawnFull.add(pickActCharter([], rng2, full));
  assert.equal(drawnFull.has('deep-tomes'), true);
  assert.equal(drawnFull.has('pinned-specimens'), true);
});

test('nextGoal skips Curios whose mechanics are not yet unlocked, and reaching Act III opens run choices', () => {
  const fresh = newProfile();
  const forbidden = new Set(['siphon-vial', 'wager-coin', 'scholars-quill', 'null-prism', 'weathervane', 'lead-plummet']);
  for (let runs = 0; runs < 80; runs++) {
    const goal = nextGoal({ ...fresh, stats: { ...fresh.stats, runs } });
    assert.ok(!forbidden.has(goal.id), `${goal.id} should not be suggested on a fresh profile`);
  }
  const reachedAct3 = applyEvent(fresh, { type: 'run-lost', deck: 'vellum', omen: 0, act: 3, bestDamage: 120 }).profile;
  assert.equal(hasRunChoices(reachedAct3), true, 'reaching Act III opens Challenges in New Run');
});

test('formatRunSummary names the active Curator Challenge', () => {
  const challengeRun = begin({ challenge: 'minimalist', seed: 'MIN-1' });
  assert.match(formatRunSummary(challengeRun), /^Curiosa\nMinimalist:/);
});

test('the shop quotes the resistance the next fight will use', () => {
  const run = begin({ omen: 5, traits: true });
  for (let i = 0; i + 1 < run.encounters.length; i++) {
    const shop = { ...run, encounterIndex: i };
    const next = fightRulesOf({ ...run, encounterIndex: i + 1 });
    assert.equal(bitterAhead(shop), next.bitterResistance, `after fight ${i + 1}`);
  }
  const boss = { ...run.encounters[2], traits: [] };
  assert.equal(affinityRates(boss, true).resist, '−50%');
  assert.deepEqual(affinityRates({ ...boss, traits: ['volatile'] }), { weak: '+50%', resist: '−50%' });
});

test('a first win opens five challenges, and the rest wait for the Omens', () => {
  const fresh = newProfile();
  const won = { ...fresh, stats: { ...fresh.stats, wins: 1 } };
  assert.equal(openChallenges(won).length, 5);
  assert.equal(openChallenges({ ...won, stats: { ...won.stats, challengeClears: ['high-roller'] } }).length, 6);
  assert.equal(openChallenges(completeProfile()).length, 10);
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

test('Daily catalogue is identical across profiles, including opening gifts, crates and restocks', () => {
  const starter = newProfile();
  const veteran = completeProfile();
  for (const deck of ['lodestone', 'reliquary', 'porcelain']) {
    const play = profile => {
      const run = begin({ deck, seed: 'DAILY-20261226', dailyDate: '2026-12-26', traits: true, curios: profile.curios });
      const shop = openShop({ ...run, enemyHp: 0, gold: 40 }, profile).run;
      assert.ok(shop.crate);
      return [run, shop, openCrate(shop, profile).run, rerollShop(shop, profile).run];
    };
    assert.deepEqual(play(starter), play(veteran));
  }
});

test('the ledger preserves a final hand across backups and reads older entries', () => {
  const run = begin();
  const lost = playCards({ ...run, turnsLeft: 1, enemyHp: 5000 }, first(run));
  const loss = lost.events.find(e => e.type === 'run-lost');
  assert.equal(loss.finalHand, 'high_card');
  const profile = applyEvent(newProfile(), loss).profile;
  const record = profile.stats.history[0];
  assert.equal(parseProfile(profile).stats.history[0].finalHand, 'high_card');
  for (const value of [undefined, 'missing', 'constructor']) {
    const older = parseProfile({ ...profile, stats: { ...profile.stats, history: [{ ...record, finalHand: value }] } });
    assert.equal(older.stats.history[0].finalHand, undefined);
    assert.equal(older.stats.history[0].seed, record.seed);
  }
});

test('Daily meetings and skips use the shared pool while unversioned saves keep personal shops', () => {
  const starter = newProfile();
  const veteran = completeProfile();
  const daily = begin({ seed: 'REPLAY', dailyDate: '2026-12-26', traits: true });
  const { dailyPool, ...legacy } = daily;
  assert.equal(dailyPool, 1);
  const ordinary = openShop({ ...legacy, enemyHp: 0 }, starter).run;
  assert.ok(ordinary.rival, "Older Daily saves already offered a choice of opponent");
  assert.equal(ordinary.apothecary.length, 0);
  assert.ok(ordinary.shopRelics.every(item => !item || starter.curios.includes(item.id)));
  const shop = openShop({ ...daily, enemyHp: 0 }, starter).run;
  const skip = { ...shop, event: null, encounterIndex: 2, skipReward: 'reagents', satchel: [] };
  const meeting = { ...shop, event: 'collector', relics: [RELIC_POOL.find(r => r.rarity === 'common')] };
  const skipped = skipFight(skip, starter);
  const traded = answerEvent(meeting, 0, starter);
  assert.ok(skipped.run.satchel.length);
  assert.equal(traded.run.relics[0].rarity, 'rare');
  assert.deepEqual(skipped, skipFight(skip, veteran));
  assert.deepEqual(traded, answerEvent(meeting, 0, veteran));
});
