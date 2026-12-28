import test from 'node:test';
import assert from 'node:assert/strict';
import { FINISHES, slotsUsed, withFinish } from '../src/game/finishes.ts';
import { RELIC_POOL } from '../src/game/data.ts';
import { evaluatePokerScore } from '../src/game/pokerEngine.ts';
import {
  buyCurio, curioStanding, discardCards, enemyOf, fightRulesOf, moveCurio, orderMatters, playCards,
  scoreCards, startFight,
} from '../src/game/run.ts';
import { begin, first, seeded } from './run-fixtures.mjs';
import { cards, curio } from './fixtures.mjs';

test('Curios trigger in the order they lie, and can be moved in a fight or the shop', () => {
  const crown = curio('sovereign-crown');
  const fang = curio('twin-fang-dagger');
  const run = { ...begin(), relics: [crown, fang] };
  const queens = run.hand.slice(0, 2).map((c, i) => ({
    ...c, rank: 12, element: i ? 'fire' : 'frost', treatment: undefined, pin: undefined,
  }));
  const pair = { ...run, hand: [...queens, ...run.hand.slice(2)] };
  const ids = queens.map((c) => c.id);

  const decree = (cards) => scoreCards({ ...pair, relics: [crown] }, cards).relicTriggers[0]?.xMult;
  assert.equal(decree(pair.hand.slice(0, 1)), undefined, 'one Queen is no court');
  assert.equal(decree(pair.hand.slice(0, 2)), 3);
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

test('Curios that ask for a different hand read the fight so far', () => {
  const lit = (run, ids) => scoreCards(run, run.hand.filter((c) => ids.includes(c.id))).relicTriggers.map((t) => t.badge);
  const hand = cards([[9, 'fire'], [9, 'frost'], [14, 'fire'], [4, 'fire'], [6, 'nature'], [7, 'nature'], [2, 'arcane'], [3, 'frost']]);
  const fight = (id) => ({ ...begin(), enemyHp: 9999, hand, relics: [curio(id)] });

  let run = fight('harlequin-mask');
  assert.deepEqual(lit(run, ['c0']), [], 'the first play has nothing to differ from');
  run = { ...playCards(run, ['c0', 'c1'], seeded()).run, hand };
  assert.deepEqual(run.fightHands, ['pair']);
  assert.deepEqual(lit(run, ['c0', 'c1']), []);
  assert.deepEqual(lit(run, ['c2']), ['×1.75']);
  const { fightHands: _, ...older } = run;
  assert.deepEqual(lit(older, ['c0', 'c1']), [], 'a fight saved before this still knows its last hand');
  assert.deepEqual(startFight(run, 1, seeded()).fightHands, []);

  run = fight('gamblers-sleeve');
  assert.deepEqual(lit(run, ['c0', 'c1']), []);
  assert.deepEqual(lit(run, ['c2']), ['+4']);

  run = fight('winnowing-fan');
  const oneElement = cards([[2, 'fire'], [5, 'fire'], [9, 'fire'], [12, 'fire'], [13, 'frost']]);
  const fanned = (list) => scoreCards({ ...run, hand: oneElement }, list).relicTriggers.map((t) => t.badge);
  assert.deepEqual(fanned(oneElement.slice(0, 4)), ['+12'], 'four of an element pay before they are a Flush');
  assert.deepEqual(fanned(oneElement), []);
  assert.deepEqual(fanned(oneElement.slice(0, 3)), []);

  run = fight('sundial');
  const ranks = cards([[4, 'fire'], [5, 'frost'], [6, 'nature'], [9, 'arcane']]);
  const dialled = (list) => scoreCards({ ...run, hand: ranks }, list).relicTriggers.map((t) => t.badge);
  assert.deepEqual(dialled(ranks), ['+3'], 'the 9 breaks the run');
  assert.deepEqual(dialled(ranks.slice(0, 2)), []);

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

test('a Curio that keeps count states what it then scores', () => {
  const dealt = begin();
  const template = dealt.template.map((c, i) => (i < 6 ? { ...c, treatment: 'gilded' } : c));
  const base = { ...dealt, template, encounterIndex: 6, gold: 12, discarded: 7 };
  for (const id of ['gilded-coinpurse', 'alchemist-flask']) {
    const run = { ...base, relics: [curio(id)] };
    const bare = scoreCards({ ...run, relics: [] }, run.hand.slice(0, 1));
    const scored = scoreCards(run, run.hand.slice(0, 1));
    const said = curioStanding(run, run.relics[0]);
    const [, sign, amount] = said.match(/\{([br]):\+(\d+)/);
    const key = sign === 'b' ? 'totalPower' : 'totalMult';
    assert.equal(scored[key] - bare[key], Number(amount), `${id}: ${said}`);
  }
  assert.equal(curioStanding(base, curio('twin-fang-dagger')), null);
  const ledger = curio('hunters-ledger');
  assert.equal(curioStanding({ ...base, encounterIndex: 0 }, ledger), 'Adds nothing now.');
  assert.equal(curioStanding({ ...base, phase: 'shop', encounterIndex: 5 }, ledger), curioStanding(base, ledger), 'the fight just won counts in its shop');
});

test('growing Curios start small and build with the run', () => {
  const flush = [2, 5, 7, 9, 12].map((rank, i) => ({ id: `g${i}`, uid: `g${i}`, rank, element: 'arcane' }));
  const base = { ...begin(), hand: flush, relics: [curio('elemental-chalice')] };
  const later = { ...base, runStats: { ...base.runStats, hands: { flush: 9, straight_flush: 1, straight: 4 } } };
  assert.equal(scoreCards(base, flush).relicTriggers[0].xMult, 1.75);
  assert.equal(scoreCards(later, flush).relicTriggers[0].xMult, 3.75);
  assert.equal(curioStanding(later, curio('elemental-chalice')), 'Now {r:×3.75 Mult}.');
  assert.equal(curioStanding(later, curio('runic-compass')), 'Now {r:×5 Mult}.');
  const spent = { ...base, discardsLeft: 0, runStats: { ...base.runStats, discardsMade: 10 }, relics: [curio('empty-quiver')] };
  assert.equal(scoreCards(spent, flush).relicTriggers[0].xMult, 2);
  assert.equal(scoreCards({ ...spent, discardsLeft: 1 }, flush).relicTriggers.length, 0);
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

test('Curios change which cards form and score a hand', () => {
  const base = begin();

  // Four-Pointed Star: 4-card Flush and 4-card Straight.
  const starRun = { ...base, relics: [curio('four-pointed-star')] };
  assert.equal(scoreCards(starRun, cards([[2, 'fire'], [5, 'fire'], [9, 'fire'], [12, 'fire']])).patternKey, 'flush');
  assert.equal(scoreCards(starRun, cards([[4, 'fire'], [5, 'frost'], [6, 'nature'], [7, 'arcane']])).patternKey, 'straight');

  // Twin Prism: Fire/Frost share a suit for Flushes.
  const prismRun = { ...base, relics: [curio('twin-prism')] };
  assert.equal(scoreCards(prismRun, cards([[2, 'fire'], [5, 'frost'], [8, 'fire'], [10, 'frost'], [13, 'fire']])).patternKey, 'flush');

  // Gilded Tray: every played card scores, once there is a hand worth the name.
  const trayRun = { ...base, relics: [curio('gilded-tray')] };
  const trayScore = scoreCards(trayRun, cards([[9, 'fire'], [9, 'frost'], [9, 'nature'], [6, 'arcane'], [2, 'fire']]));
  assert.equal(trayScore.patternKey, 'three_of_a_kind');
  assert.equal(trayScore.scoringIds.length, 5);
  assert.equal(scoreCards(trayRun, cards([[9, 'fire'], [9, 'frost'], [4, 'nature']])).scoringIds.length, 2);

  // Twin Fang counts every card that repeats a rank.
  const fang = (list) => scoreCards({ ...base, relics: [curio('twin-fang-dagger')] }, cards(list)).relicTriggers[0].addMult;
  assert.equal(fang([[9, 'fire'], [9, 'frost']]), 2);
  assert.equal(fang([[9, 'fire'], [9, 'frost'], [4, 'fire'], [4, 'frost']]), 4);
  assert.equal(fang([[9, 'fire'], [9, 'frost'], [9, 'nature'], [4, 'fire'], [4, 'frost']]), 6);
});

test('a finish adds to every play, and a Weightless Curio takes no slot', () => {
  const base = { ...begin(), relics: [] };
  const one = [base.hand[0]];
  const plain = scoreCards(base, one);
  const shown = (relic) => scoreCards({ ...base, relics: [relic] }, one);
  // Gilded Egg never scores, so what it adds is its finish alone.
  assert.equal(shown(withFinish(curio('gilded-egg'), 'lustrous')).totalPower, plain.totalPower + FINISHES.lustrous.addPower);
  assert.equal(shown(withFinish(curio('gilded-egg'), 'radiant')).totalMult, plain.totalMult + FINISHES.radiant.addMult);
  assert.equal(shown(withFinish(curio('gilded-egg'), 'weightless')).relicTriggers.length, 0);

  const five = RELIC_POOL.slice(0, 5);
  const offered = RELIC_POOL[6];
  const full = { ...base, phase: 'shop', gold: 50, relics: five, shopRelics: [offered] };
  assert.equal(buyCurio(full, offered.id).run, full, 'the shelf is full');
  const light = withFinish(offered, 'weightless');
  assert.equal(slotsUsed(buyCurio({ ...full, shopRelics: [light] }, light.id).run.relics), 5);
  const kept = { ...full, relics: [light, ...five.slice(0, 4)], shopRelics: [five[4]] };
  assert.equal(buyCurio(kept, five[4].id).run.relics.length, 6);
});

test('a finish shines on a Mirror Frame with nothing to copy, and its badge says all it adds', () => {
  const flush = cards([[2, 'fire'], [5, 'fire'], [9, 'fire'], [12, 'fire'], [13, 'fire']]);
  const triggers = (...relics) => scoreCards({ ...begin(), hand: flush, relics }, flush).relicTriggers.map((t) => [t.badge, t.addPower, t.addMult]);
  assert.deepEqual(triggers(withFinish(curio('mirror-frame'), 'lustrous')), [['+20', 20, undefined]]);
  assert.deepEqual(triggers(curio('mirror-frame')), []);
  assert.deepEqual(triggers(withFinish(curio('lead-plummet'), 'lustrous')), [['+70', 70, undefined]]);
  assert.deepEqual(triggers(withFinish(curio('lead-plummet'), 'radiant')), [['+4', 50, 4]]);
});

test('a silenced Curio changes no cards', () => {
  const run = { ...begin(), relics: [curio('carving-knife')] };
  const honed = (r) => playCards(r, first(r), seeded()).run.template.filter((c) => c.bonusPower).length;
  assert.equal(honed(run), 1);
  assert.equal(honed({ ...run, hushed: 'carving-knife' }), 0);
});

test('Four-Pointed Star with Chimeras finds a Straight Flush regardless of card order', () => {
  const enemy = enemyOf(begin());
  const star = curio('four-pointed-star');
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

test('Silver Thimble makes a Talisman of the best plain card kept back on a win', () => {
  const hand = cards([[5, 'fire'], [9, 'frost'], [13, 'nature', 'runed'], [11, 'arcane']]);
  const run = { ...begin(), hand, template: hand, relics: [curio('silver-thimble')] };
  const made = (r) => playCards(r, ['c0'], seeded()).run.template.filter((c) => c.treatment === 'talisman').map((c) => c.uid);
  assert.deepEqual(made({ ...run, enemyHp: 1 }), ['u3'], 'a treated card keeps what it has');
  assert.deepEqual(made({ ...run, enemyHp: 9999 }), []);
  assert.deepEqual(made({ ...run, enemyHp: 1, hushed: 'silver-thimble' }), []);
});

test('Mirror Frame copies the Curio immediately to its right', () => {
  const base = begin();
  const pairHand = cards([[9, 'fire'], [9, 'frost']]);
  const mirrorRun = { ...base, relics: [curio('mirror-frame'), curio('twin-fang-dagger')] };
  const singleRun = { ...base, relics: [curio('twin-fang-dagger')] };
  const mirrorScore = scoreCards(mirrorRun, pairHand);
  const singleScore = scoreCards(singleRun, pairHand);
  assert.equal(mirrorScore.totalMult - singleScore.totalMult, 2);
  assert.equal(mirrorScore.relicTriggers.length, 2);
  assert.equal(curioStanding(mirrorRun, curio('mirror-frame')), 'Copying Twin Fang.');
});

test('Quill and Seal track hand levels and clean plays', () => {
  const base = begin();
  const pairHand = cards([[9, 'fire'], [9, 'frost']]);
  const quill = curio('scholars-quill');
  const seal = curio('unbroken-seal');
  const scaledRun = {
    ...base,
    relics: [seal, quill],
    runStats: { ...base.runStats, cardsLost: 3, cleanStreak: 4 },
    pokerLevels: { pair: 2, flush: 4 },
  };
  assert.equal(curioStanding(scaledRun, quill), 'Now {r:×2.5 Mult} on Flush.');
  assert.equal(scoreCards({ ...scaledRun, relics: [quill] }, pairHand).relicTriggers[0].xMult, 1.5);
  assert.equal(curioStanding(scaledRun, seal), 'Now {r:+4 Mult}.');
});

test('Carving Knife hones the played card and Wax Seal copies it', () => {
  const knifeRun = { ...begin(), relics: [curio('carving-knife'), curio('wax-seal')], enemyHp: 9999 };
  const playedCard = knifeRun.hand[0];
  const afterPlay = playCards(knifeRun, [playedCard.id], seeded(9)).run;
  assert.equal(afterPlay.template.find((c) => c.uid === playedCard.uid).bonusPower, 4);
  assert.equal(afterPlay.template.length, 53, 'Wax Seal adds a copy to the deck');
});

test("Brass Vane turns the weakness to the first discard of one element", () => {
  const hand = cards([[5, 'fire'], [9, 'fire'], [12, 'nature'], [11, 'arcane'], [3, 'frost']]);
  const run = { ...begin(), hand, template: hand, relics: [curio('weathervane')] };
  const foe = { weakness: 'frost', resistance: 'arcane' };
  run.encounters = run.encounters.map((e) => ({ ...e, ...foe }));
  const after = (r, ids) => discardCards(r, ids, seeded()).run;
  const sides = (r) => [enemyOf(r).weakness, enemyOf(r).resistance];
  const mixed = after(run, ['c0', 'c2']);
  assert.deepEqual(sides(mixed), ['frost', 'arcane'], 'a mixed discard leaves it waiting');
  assert.deepEqual(sides(after(mixed, ['c1'])), ['fire', 'arcane']);
  assert.deepEqual(sides(after(run, ['c3'])), ['arcane', 'frost'], 'turned against its own resistance, the two change places');
  assert.deepEqual(sides(after(after(run, ['c0', 'c1']), ['c2'])), ['fire', 'arcane'], 'once a fight');
});

test('Field Press grants a reagent after an elite', () => {
  const pressRun = { ...begin(), encounterIndex: 1, relics: [curio('herbarium')], enemyHp: 1 };
  const afterElite = playCards(pressRun, [pressRun.hand[0].id], seeded(12)).run;
  assert.equal(afterElite.satchel.length, 1);
});

test('Clockwork Key and Lead Plummet trade discards and hand size for plays and power', () => {
  const keyRun = { ...begin(), relics: [curio('clockwork-key'), curio('lead-plummet')] };
  assert.equal(fightRulesOf(keyRun).plays, 6);
  assert.equal(fightRulesOf(keyRun).discards, 0);
  assert.equal(fightRulesOf(keyRun).handSize, 7);
  assert.ok(scoreCards(keyRun, cards([[2, 'fire'], [5, 'fire'], [9, 'fire'], [12, 'fire'], [13, 'fire']])).relicTriggers.some((t) => t.relicId === 'lead-plummet' && t.addPower === 50));
});

test('Siphon Vial permanently absorbs a scoring treatment', () => {
  const base = begin();
  const gildedCard = { ...base.hand[0], treatment: 'gilded' };
  const siphonRun = {
    ...base,
    relics: [curio('siphon-vial')],
    hand: [gildedCard, ...base.hand.slice(1)],
    template: base.template.map((c) => (c.uid === gildedCard.uid ? { ...c, treatment: 'gilded' } : c)),
    enemyHp: 9999,
  };
  const afterSiphon = playCards(siphonRun, [gildedCard.id], seeded(20)).run;
  assert.equal(afterSiphon.runStats.treatmentsAbsorbed, 1);
  assert.equal(afterSiphon.template.find((c) => c.uid === gildedCard.uid).treatment, undefined);
  assert.equal(curioStanding(afterSiphon, curio('siphon-vial')), 'Now {r:×1.35 Mult}.');
});

test('Tally Stick counts a hand kept to, and another hand resets it', () => {
  const base = begin();
  const tallyRun = { ...base, relics: [curio('tally-stick')], runStats: { ...base.runStats, lastHand: 'high_card', streak: 2 } };
  assert.equal(scoreCards(tallyRun, [tallyRun.hand[0]]).relicTriggers[0].addMult, 6);
  assert.equal(curioStanding(tallyRun, curio('tally-stick')), 'Now {r:+6 Mult} on High Card.');
  const other = { ...tallyRun, runStats: { ...tallyRun.runStats, lastHand: 'flush' } };
  assert.equal(scoreCards(other, [other.hand[0]]).relicTriggers.length, 0);
});

test('Mourning Locket rewards held faces and excludes Aces', () => {
  const base = begin();
  const faceHeld = [
    { id: 'f1', uid: 'uf1', rank: 13, element: 'fire' },
    { id: 'f2', uid: 'uf2', rank: 12, element: 'frost' },
    { id: 'a1', uid: 'ua1', rank: 14, element: 'frost' }, // An Ace is no Face card.
    { id: 'p1', uid: 'up1', rank: 5, element: 'nature' },
    { id: 'p2', uid: 'up2', rank: 5, element: 'fire' },
  ];
  const locketRun = { ...base, hand: faceHeld, relics: [curio('mourning-locket')] };
  const locketTrig = scoreCards(locketRun, faceHeld.slice(3)).relicTriggers[0];
  assert.deepEqual([locketTrig.addPower, locketTrig.addMult], [12, 4]);
});

test('Beggar’s Bowl multiplies Mult when holding $4 or less', () => {
  const base = begin();
  const bowl = curio('beggars-bowl');
  const poor = scoreCards({ ...base, gold: 4, relics: [bowl] }, [base.hand[0]]);
  assert.equal(poor.relicTriggers.find((t) => t.relicId === 'beggars-bowl')?.xMult, 1.75);
  const rich = scoreCards({ ...base, gold: 5, relics: [bowl] }, [base.hand[0]]);
  assert.equal(rich.relicTriggers.length, 0);
});

test('Mirror Frame copies retriggers, respecting shatter, silence and finishes', () => {
  const mirror = curio('mirror-frame');
  const bell = withFinish(curio('court-mirror'), 'radiant');
  const hand = cards([[12, 'fire', 'runed'], [3, 'nature', 'talisman']]);
  const score = (target, hushed, played = hand[0]) =>
    scoreCards({ ...begin(), hand: [played, hand[1]], relics: [mirror, target], hushed }, [played]);
  const standing = target => curioStanding({ ...begin(), relics: [mirror, target] }, mirror);
  assert.equal(standing(bell), 'Copying Courtly Bell.');
  assert.doesNotMatch(standing(curio('wax-seal')), /Copying/);
  assert.equal(score(bell).cardSteps.length, 3);
  assert.deepEqual(score(bell).scoringCurios, [mirror.id, bell.id], 'a finish does not count the same Curio twice');
  assert.equal(score(bell).totalMult, 23.5, 'three Runes, one held Talisman and one Radiant finish');
  assert.equal(score(bell, mirror.id).cardSteps.length, 2);
  assert.equal(score(bell, bell.id).cardSteps.length, 1);
  assert.equal(score(curio('metronome')).cardSteps.length, 3);
  const crystal = score(bell, undefined, { ...hand[0], treatment: 'crystal' });
  assert.deepEqual(crystal.cardSteps.map(s => s.crystal), ['crack', 'shatter']);
});

test('Gilded Purse counts the gold paid by scoring cards before a theft', () => {
  const hand = cards([[8, 'fire', 'gilded']]);
  const relics = ['mirror-frame', 'metronome', 'assayers-scale', 'gilded-coinpurse'].map(curio);
  const run = { ...begin(), hand, relics, gold: 11, threat: 'steal', enemyHp: 5000 };
  const play = playCards(run, first(run), seeded());
  assert.deepEqual(play.score, scoreCards(run, hand));
  assert.equal(play.score.goldEarned, 9);
  assert.equal(play.score.totalPower, 3 + 8 * 3 + 20);
  assert.equal(play.run.gold, 18);
  assert.equal(play.events.find(e => e.type === 'holdings').gold, 20);
  assert.equal(play.events[0].curiosTriggered, 4);
});

test('Crystal scoring feeds Prism Shard before Curios act', () => {
  const hand = cards([[8, 'fire', 'crystal'], [3, 'frost']]);
  hand[0].pin = 'brass';
  const run = { ...begin(), hand, template: hand, relics: [curio('prism-shard')], enemyHp: 5000 };
  const play = playCards(run, first(run), seeded());
  assert.equal(play.score.totalMult, 6.8);
  assert.equal(play.run.runStats.crystalsTriggered, 2);
  assert.equal(play.run.runStats.cardsLost, 1);
  const safe = scoreCards({ ...run, relics: [curio('prism-shard'), curio('glaziers-kiln')] }, [hand[0]]);
  assert.equal(safe.totalMult, 5.4);
});

test("Obsidian Urn's glass pays on the hand that made it, once a fight", () => {
  const hand = cards([[9, 'fire', 'runed'], [9, 'frost'], [3, 'nature']]);
  const run = { ...begin(), hand, template: hand, relics: [curio('cinder-urn')], enemyHp: 5000 };
  const play = playCards(run, ['c0', 'c1'], seeded());
  assert.equal(play.score.glassed, 'c1', 'the first scoring card without a treatment');
  assert.deepEqual(play.score.cardSteps.map((s) => s.crystal), [undefined, 'crack']);
  assert.equal(play.score.totalMult, (2 + 4) * 2);
  assert.ok(play.score.scoringCurios.includes('cinder-urn'));
  const made = play.run.template.find((c) => c.uid === 'u1');
  assert.deepEqual([made.treatment, made.cracked], ['crystal', true]);
  assert.equal(scoreCards(play.run, [play.run.hand[0]]).glassed, undefined, 'only the first play');
  assert.equal(scoreCards({ ...run, hushed: 'cinder-urn' }, hand.slice(0, 2)).glassed, undefined);
});

test('Wax Seal copies count toward collection milestones immediately', () => {
  const base = begin();
  const hand = base.hand.map((c, i) => i < 2 ? { ...c, pin: 'iron' } : c);
  const template = base.template.map(c => hand.find(h => h.uid === c.uid) ?? c);
  const run = { ...base, hand, template, relics: [curio('wax-seal')] };
  const play = playCards(run, first(run), seeded());
  assert.equal(play.events.find(e => e.type === 'holdings')?.pinned, 3);
});
