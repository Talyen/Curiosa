import test from 'node:test';
import assert from 'node:assert/strict';
import { FINISHES, slotsUsed, withFinish } from '../src/game/finishes.ts';
import { RELIC_POOL } from '../src/game/data.ts';
import { wantedBy } from '../src/game/curioCards.ts';
import { evaluatePokerScore } from '../src/game/pokerEngine.ts';
import {
  buyCurio, curioStanding, discardCards, enemyOf, fightRulesOf, moveCurio, orderMatters, playCards,
  scoreCards, startFight,
} from '../src/game/run.ts';
import { ordinary, begin, first, seeded } from './run-fixtures.mjs';
import { cards, curio, enemy } from './fixtures.mjs';

test('Curios trigger in the order they lie, and can be moved in a fight or the shop', () => {
  const dial = curio('sundial');
  const fang = curio('twin-fang-dagger');
  const run = { ...begin(), relics: [dial, fang] };
  const queens = run.hand.slice(0, 4).map((c, i) => ({
    ...c, rank: i < 2 ? 12 : 9, element: i % 2 ? 'fire' : 'frost', treatment: undefined, pin: undefined,
  }));
  const pair = { ...run, hand: [...queens, ...run.hand.slice(4)] };
  const ids = queens.map((c) => c.id);

  assert.ok(orderMatters([dial, fang]), 'a multiplier ahead of an adder');
  assert.ok(!orderMatters([fang, dial]) && !orderMatters([dial]));

  const { run: moved, events } = moveCurio(pair, fang.id, 0);
  assert.deepEqual(moved.relics.map((r) => r.id), [fang.id, dial.id]);
  assert.deepEqual(events, []);
  assert.deepEqual(pair.relics, [dial, fang], 'moves never change the run they are given');
  // Twin Fang's added Mult is doubled only when it acts before the dial.
  assert.ok(playCards(moved, ids, seeded()).score.finalDamage > playCards(pair, ids, seeded()).score.finalDamage);

  assert.equal(moveCurio({ ...pair, phase: 'shop' }, dial.id, 9).run.relics[1], dial);
  assert.equal(moveCurio(pair, dial.id, 0).run, pair, 'staying put is not a move');
  assert.equal(moveCurio(pair, 'not-owned', 0).run, pair);
  const over = { ...pair, phase: 'defeat' };
  assert.equal(moveCurio(over, fang.id, 0).run, over);
});

test('Curios that ask for a different hand read the fight so far', () => {
  const lit = (run, ids) => scoreCards(run, run.hand.filter((c) => ids.includes(c.id))).relicTriggers.map((t) => t.badge);
  const hand = cards([[9, 'fire'], [9, 'frost'], [14, 'fire'], [4, 'fire'], [6, 'nature'], [7, 'nature'], [2, 'arcane'], [3, 'frost']]);
  const fight = (id) => ({ ...begin(), enemyHp: 9999, hand, relics: [curio(id)] });

  let run = fight('gamblers-sleeve');
  assert.deepEqual(lit(run, ['c0', 'c1']), []);
  assert.equal(scoreCards(run, [hand[0]]).cardPower, 11);
  assert.equal(hand[0].rank, 9);

  run = fight('winnowing-fan');
  assert.equal(discardCards(run, first(run, 5)).run.hand.length, 9);
  assert.equal(discardCards(run, first(run, 4)).run.hand.length, 8);
  const short = { ...run, hand: hand.slice(0, 5) };
  assert.equal(discardCards(short, first(short, 5)).run.hand.length, 8, 'a short hand still fills to its size');

  run = fight('sundial');
  assert.deepEqual(lit(run, ['c0']), ['×2']);
  const played = playCards(run, ['c0']).run;
  assert.deepEqual(lit(played, first(played)), ['×2'], 'playing does not move the shadow');
  const turned = discardCards(run, ['c7']).run;
  assert.deepEqual(lit(turned, first(turned)), []);
  assert.deepEqual(lit(startFight(turned, 1, seeded()), first(startFight(turned, 1, seeded()))), ['×2'], 'a new fight, a new day');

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
  const run = { ...base, discardedFaces: 2, relics: [curio('mourning-locket')] };
  assert.equal(curioStanding(run, run.relics[0]), 'Now {r:+8 Mult}');
  assert.equal(scoreCards(run, run.hand.slice(0, 1)).relicTriggers[0].addMult, 8);
  assert.equal(curioStanding(base, curio('twin-fang-dagger')), null);
  const satchel = startFight({ ...base, relics: [curio('alchemist-flask')] }, 0, seeded());
  assert.equal(satchel.hand.length, 11);
  assert.equal(discardCards(satchel, first(satchel, 3)).run.hand.length, 10);
  // Silenced, it holds nothing extra. What is already in hand stays.
  const silenced = { ...satchel, hushed: 'alchemist-flask' };
  assert.equal(curioStanding(silenced, silenced.relics[0]), 'Hand size: 8');
  assert.equal(discardCards(silenced, first(silenced, 1)).run.hand.length, 10);
  assert.equal(discardCards(silenced, first(silenced, 5)).run.hand.length, 8);
});

test('growing Curios start small and build with the run', () => {
  const flush = [2, 5, 7, 9, 12].map((rank, i) => ({ id: `g${i}`, uid: `g${i}`, rank, element: 'arcane' }));
  const base = { ...begin(), hand: flush, relics: [curio('elemental-chalice')] };
  const later = { ...base, runStats: { ...base.runStats, hands: { flush: 9, straight_flush: 1, straight: 4 } } };
  assert.equal(scoreCards(base, flush).relicTriggers[0].xMult, 1.75);
  assert.equal(scoreCards(later, flush).relicTriggers[0].xMult, 3.75);
  assert.equal(curioStanding(later, curio('elemental-chalice')), 'Now {r:×3.75 Mult}');
  assert.equal(curioStanding(later, curio('runic-compass')), 'Now {r:×3.25 Mult}');
  const spent = { ...base, discardsLeft: 0, relics: [curio('empty-quiver')] };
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

  // Serving Tray is specific to one Pair.
  const trayRun = { ...base, relics: [curio('gilded-tray')] };
  const trayScore = scoreCards(trayRun, cards([[9, 'fire'], [9, 'frost'], [9, 'nature'], [6, 'arcane'], [2, 'fire']]));
  assert.equal(trayScore.patternKey, 'three_of_a_kind');
  assert.equal(trayScore.scoringIds.length, 3);
  assert.equal(scoreCards(trayRun, cards([[9, 'fire'], [9, 'frost'], [4, 'nature']])).scoringIds.length, 3);

  // Royal Decree answers only when it brings in a Face card the hand left out.
  const decree = (list) => scoreCards({ ...base, relics: [curio('sovereign-crown')] }, cards(list)).scoringCurios.includes('sovereign-crown');
  assert.ok(decree([[9, 'fire'], [9, 'frost'], [12, 'nature']]));
  assert.ok(!decree([[12, 'fire'], [12, 'frost']]), 'those Queens scored without it');

  // Twin Fangs asks for two disjoint pairs.
  const fang = (list) => scoreCards({ ...base, relics: [curio('twin-fang-dagger')] }, cards(list)).relicTriggers[0]?.addMult ?? 0;
  assert.equal(fang([[9, 'fire'], [9, 'frost']]), 0);
  assert.equal(fang([[9, 'fire'], [9, 'frost'], [9, 'nature']]), 0);
  assert.equal(fang([[9, 'fire'], [9, 'frost'], [4, 'fire'], [4, 'frost']]), 12);
  assert.equal(fang([[9, 'fire'], [9, 'frost'], [9, 'nature'], [4, 'fire'], [4, 'frost']]), 12);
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

test('a finish shines on a Enchanted Mirror with nothing to copy, and its badge says all it adds', () => {
  const flush = cards([[2, 'fire'], [5, 'fire'], [9, 'fire'], [12, 'fire'], [13, 'fire']]);
  const triggers = (...relics) => scoreCards({ ...begin(), hand: flush, relics }, flush).relicTriggers.map((t) => [t.badge, t.addPower, t.addMult]);
  assert.deepEqual(triggers(withFinish(curio('mirror-frame'), 'lustrous')), [['+20', 20, undefined]]);
  assert.deepEqual(triggers(curio('mirror-frame')), []);
  assert.deepEqual(triggers(withFinish(curio('ember-signet'), 'lustrous')), [['+15', 20, 15]]);
  assert.deepEqual(triggers(withFinish(curio('ember-signet'), 'radiant')), [['+19', undefined, 19]]);
});

test('a silenced Curio changes no cards', () => {
  const run = { ...begin(), relics: [curio('carving-knife')] };
  const cut = (r) => r.template.length - discardCards(r, first(r), seeded()).run.template.length;
  assert.equal(cut(run), 1);
  assert.equal(cut({ ...run, hushed: 'carving-knife' }), 0);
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

test('Silver Thimble turns the highest untreated held card into a Talisman on a win', () => {
  const hand = cards([[5, 'fire'], [9, 'frost'], [13, 'nature', 'runed'], [11, 'arcane']]);
  const run = { ...begin(), hand, template: hand, relics: [curio('silver-thimble')] };
  const made = (r) => playCards(r, ['c0'], seeded()).run.template.filter((c) => c.treatment === 'talisman').map((c) => c.uid);
  assert.deepEqual(made({ ...run, enemyHp: 1 }), ['u3'], 'the Runed King keeps its runes');
  assert.deepEqual(made({ ...run, enemyHp: 9999 }), []);
  assert.deepEqual(made({ ...run, enemyHp: 1, hushed: 'silver-thimble' }), []);
});

test('Enchanted Mirror copies the Curio immediately to its right', () => {
  const base = begin();
  const pairHand = cards([[9, 'fire'], [9, 'frost'], [4, 'fire'], [4, 'frost']]);
  const mirrorRun = { ...base, relics: [curio('mirror-frame'), curio('twin-fang-dagger')] };
  const singleRun = { ...base, relics: [curio('twin-fang-dagger')] };
  const mirrorScore = scoreCards(mirrorRun, pairHand);
  const singleScore = scoreCards(singleRun, pairHand);
  assert.equal(mirrorScore.totalMult - singleScore.totalMult, 12);
  assert.equal(mirrorScore.relicTriggers.length, 2);
  assert.equal(curioStanding(mirrorRun, curio('mirror-frame')), 'Copying Twin Fangs');
});

test('Crimson Arch bridges one rank, the Portal makes Aces any rank and the Quill levels the winning hand', () => {
  const hand = cards([[5, 'fire'], [6, 'frost'], [8, 'fire'], [9, 'nature'], [10, 'fire']]);
  const run = { ...begin(), enemyHp: 99999, hand, relics: ['unbroken-seal', 'scholars-quill'].map(curio) };
  const mid = playCards(run, first(run, 5)).run;
  assert.equal(mid.pokerLevels.straight, undefined);
  const won = playCards({ ...run, enemyHp: 1 }, first(run, 5)).run;
  assert.equal(won.pokerLevels.straight, 2);
  const wrapped = cards([[6, 'fire'], [7, 'frost'], [14, 'fire'], [9, 'nature'], [10, 'fire']]);
  assert.equal(scoreCards(run, wrapped).patternKey, 'high_card');
  const portal = { ...run, relics: [curio('dragonscale-brooch')] };
  assert.equal(scoreCards(portal, wrapped).patternKey, 'straight');
  assert.equal(scoreCards(portal, hand).patternKey, 'high_card');
  const straight = (...ranks) => scoreCards(portal, cards(ranks.map((r, i) => [r, ['fire', 'frost'][i % 2]]))).patternKey;
  assert.equal(straight(5, 6, 14, 8, 9), 'straight', 'inside');
  assert.equal(straight(5, 14, 14, 8, 9), 'straight', 'each Ace fills one place');
  assert.equal(straight(10, 11, 12, 13, 14), 'straight');
  assert.equal(straight(11, 12, 13, 14, 14), 'straight', 'above and below');
  assert.equal(straight(2, 3, 4, 5, 14), 'straight');
  assert.equal(straight(2, 3, 14, 6, 8), 'high_card', 'one Ace cannot fill two gaps');
  assert.equal(straight(9, 9, 14, 7, 6), 'pair');
  assert.equal(scoreCards(run, hand.map(c => ({ ...c, element: 'fire' }))).patternKey, 'straight_flush');
});

test('Carving Knife trims a lone discard, and Wax Seal copies a winning Solo', () => {
  const run = { ...begin(), relics: ['carving-knife', 'wax-seal'].map(curio), enemyHp: 99999 };
  const trimmed = discardCards(run, first(run), seeded()).run;
  assert.equal(trimmed.template.length, 51);
  assert.equal(trimmed.template.some(c => c.uid === run.hand[0].uid), false);
  const multiDiscard = discardCards(trimmed, first(trimmed, 2), seeded()).run;
  assert.equal(multiDiscard.template.length, 51);
  const sealed = playCards({ ...trimmed, enemyHp: 1 }, first(trimmed), seeded()).run;
  assert.equal(sealed.template.length, 52);
});

test("Weather Vane turns the weakness to each discard of one element", () => {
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
  assert.deepEqual(sides(after(after(run, ['c0', 'c1']), ['c2'])), ['nature', 'arcane'], 'most recent discard');
});

test('Coin Carp pays for a Pair thrown back, once a Discard', () => {
  const hand = cards([[7, 'fire'], [7, 'frost'], [7, 'nature'], [4, 'fire'], [4, 'frost'], [9, 'fire', 'fossil'], [9, 'frost', 'fossil'], [12, 'fire'], [13, 'fire']]);
  const run = { ...begin(), hand, gold: 0, relics: [curio('minting-die')] };
  const paid = (ids, r = run) => discardCards(r, ids, seeded()).run.gold;
  assert.deepEqual([paid(['c0', 'c1']), paid(['c0', 'c1', 'c2', 'c3', 'c4']), paid(['c0', 'c3', 'c1'])], [2, 2, 2]);
  assert.deepEqual([paid(['c0', 'c3']), paid(['c5', 'c6']), paid(['c7', 'c8'])], [0, 0, 0], 'stone has no rank to match');
  assert.equal(paid(['c7', 'c8'], { ...run, relics: ['minting-die', 'harlequin-mask'].map(curio) }), 2, 'masked, the two Faces are a Pair');
  assert.equal(paid(['c0', 'c1'], { ...run, hushed: 'minting-die' }), 0);
  assert.equal(scoreCards(run, hand.slice(0, 2)).goldEarned, 0);
});

test('Field Press gives the Salts of the first Pure Discard it has room for', () => {
  const hand = cards([[5, 'fire'], [9, 'fire'], [12, 'nature'], [11, 'arcane'], [3, 'frost']]);
  const run = { ...begin(), hand, discardsLeft: 3, relics: [curio('herbarium')] };
  const after = (r, ids) => ({ ...discardCards(r, ids, seeded()).run, hand });
  assert.deepEqual(after(run, ['c0', 'c2']).satchel, [], 'a mixed one gives nothing and leaves it waiting');
  const pressed = after(after(run, ['c0', 'c2']), ['c0', 'c1']);
  assert.deepEqual(pressed.satchel, ['ember-salts']);
  assert.deepEqual(after(pressed, ['c4']).satchel, ['ember-salts'], 'once a fight');
  const full = after({ ...run, satchel: ['whetstone', 'brimstone'] }, ['c4']);
  assert.deepEqual([full.satchel.length, full.pressed], [2, undefined]);
  assert.deepEqual(after({ ...full, satchel: ['whetstone'] }, ['c4']).satchel, ['whetstone', 'rime-salts'], 'it waits for room');
  assert.equal(startFight(pressed, 1, seeded()).pressed, undefined);
});

test('Overgrowth Idol turns the highest Held card to Nature when Nature scores, for the rest of the run', () => {
  const hand = cards([[8, 'nature'], [8, 'fire'], [13, 'nature'], [12, 'frost'], [3, 'fire'], [14, 'arcane', 'fossil']]);
  const run = { ...begin(), enemyHp: 99999, hand, template: hand, relics: [curio('thornwood-idol')] };
  const grown = (ids, r = run) => playCards(r, ids, seeded()).run.template.filter((c) => c.infused).map((c) => c.uid);
  assert.deepEqual(grown(['c0', 'c1']), ['u3'], 'past the King that has it already and the stone that never will');
  assert.deepEqual(grown(['c1']), []);
  assert.deepEqual(grown(['c0', 'c3']), [], 'the Queen scores and the 8 does not');
  assert.deepEqual(grown(['c0'], { ...run, enemyHp: 1 }), ['u3'], 'on a winning play too');
  assert.deepEqual(grown(['c0'], { ...run, hushed: 'thornwood-idol' }), []);
  const after = playCards(run, ['c0', 'c1'], seeded()).run;
  assert.equal(after.hand.find((c) => c.id === 'c3').element, 'nature', 'ready for the next play');
  assert.equal(curioStanding(after, run.relics[0]), 'In your deck: 3 {e:nature}');
  assert.ok(scoreCards(run, hand.slice(0, 1)).scoringCurios.includes('thornwood-idol'));
  // The table shows the hand sorted and the run keeps it as drawn, so a tie must fall the same way in both.
  const tied = cards([[8, 'nature'], [10, 'fire'], [10, 'frost']]);
  const target = (held) => scoreCards({ ...run, hand: [tied[0], ...held] }, tied.slice(0, 1)).overgrown;
  assert.equal(target([tied[1], tied[2]]), target([tied[2], tied[1]]));
});

test('Wind-Up Tree pays for the last discard, each time there is one, and for nothing the opponent takes', () => {
  let run = { ...begin(), relics: [curio('clockwork-key')] };
  assert.equal(fightRulesOf(run).handSize, 8);
  for (let i = 1; i <= 3; i++) {
    run = discardCards(run, first(run, 3)).run;
    assert.equal(run.turnsLeft, i === 3 ? 5 : 4);
  }
  // A Stagger gives a discard back, and that one is the last too.
  assert.equal(discardCards({ ...run, discardsLeft: 1 }, first(run)).run.turnsLeft, 6);
  assert.equal(discardCards({ ...run, discardsLeft: 2 }, first(run)).run.turnsLeft, 5);
});

test('Lead Weight wants only heavy cards kept back, and stone has no rank to be low', () => {
  const lead = { ...begin(), relics: [curio('lead-plummet')], hand: cards([[2, 'fire'], [9, 'fire'], [10, 'fire'], [14, 'frost'], [3, 'frost', 'fossil']]) };
  const times = (...ids) => scoreCards(lead, lead.hand.filter((c) => ids.includes(c.id))).relicTriggers[0]?.xMult;
  assert.equal(times('c0'), undefined, 'the 9 is too light');
  assert.equal(times('c0', 'c1'), 3);
  assert.equal(times('c0', 'c1', 'c2', 'c3'), 3, 'nothing but stone left');
  assert.equal(times('c1', 'c2'), undefined);
});

test('Prismatic Lens makes the leftmost card played every element, for the hand and against the opponent', () => {
  const foe = { ...enemyOf(begin()), weakness: 'arcane', resistance: 'fire', traits: [] };
  const run = { ...begin(), enemyHp: 9999, encounters: [foe], relics: [curio('prismatic-lens')], hand: cards([[9, 'frost'], [2, 'fire'], [4, 'fire'], [6, 'fire'], [8, 'fire'], [9, 'nature']]) };
  const play = (...ids) => scoreCards(run, run.hand.filter((c) => ids.includes(c.id)));
  assert.equal(play('c0', 'c1', 'c2', 'c3', 'c4').patternKey, 'flush');
  assert.equal(play('c1', 'c2', 'c3', 'c4', 'c5').patternKey, 'high_card', 'only the leftmost');
  assert.deepEqual([play('c0', 'c5').elementalMult, play('c1').elementalMult], [1.25, 1.25], 'it strikes, and is never resisted');
  assert.equal(play('c1', 'c5').scoringCurios.includes('prismatic-lens'), false, 'nothing to show when that card does not score');
  assert.equal(scoreCards({ ...run, hushed: 'prismatic-lens' }, run.hand.slice(0, 5)).patternKey, 'high_card');
  const after = playCards(run, ['c0', 'c1', 'c2', 'c3', 'c4'], seeded()).run;
  assert.ok(!JSON.stringify(after).includes('lensed'), 'the card itself is unchanged');
});

test('Void Prism grows for each resisted card, and counts those in the hand', () => {
  const foe = { ...enemyOf(begin()), weakness: 'arcane', resistance: 'fire', traits: [] };
  const run = { ...begin(), enemyHp: 9999, encounters: [foe], relics: [curio('null-prism')], hand: cards([[9, 'fire'], [9, 'fire'], [9, 'nature']]) };
  assert.equal(scoreCards(run, [run.hand[2]]).relicTriggers.length, 0);
  assert.equal(scoreCards(run, run.hand.slice(0, 2)).relicTriggers[0].xMult, 1.2);
  assert.equal(scoreCards(run, run.hand.slice(0, 2)).elementalMult, 0.5, 'and they still cost the hand');
  const after = playCards(run, ['c0', 'c1'], seeded()).run;
  assert.equal(curioStanding(after, curio('null-prism')), 'Now {r:×1.2 Mult}');
});

test('Essence Extractor permanently absorbs a scoring treatment', () => {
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
  assert.equal(curioStanding(afterSiphon, curio('siphon-vial')), 'Now {r:×1.35 Mult}');
  const stone = { ...siphonRun, hand: siphonRun.hand.map((c, i) => (i ? c : { ...c, treatment: 'fossil' })) };
  const cut = playCards({ ...stone, template: stone.template.map((c) => (c.uid === gildedCard.uid ? { ...c, treatment: 'fossil' } : c)) }, [gildedCard.id], seeded(20)).run;
  assert.equal(cut.template.find((c) => c.uid === gildedCard.uid).treatment, undefined, 'stone too');
});

test('Tally Stick counts a hand kept to, and another hand or fight resets it', () => {
  const base = begin();
  const tallyRun = { ...base, relics: [curio('tally-stick')], enemyHp: 99999, lastFightHand: 'high_card', fightStreak: 2 };
  assert.equal(scoreCards(tallyRun, [tallyRun.hand[0]]).relicTriggers[0].addMult, 12);
  assert.equal(curioStanding(tallyRun, curio('tally-stick')), 'Now {r:+12 Mult} on High Card');
  const other = { ...tallyRun, lastFightHand: 'flush' };
  assert.equal(scoreCards(other, [other.hand[0]]).relicTriggers.length, 0);
  const again = playCards(tallyRun, [tallyRun.hand[0].id], seeded()).run;
  assert.equal(again.fightStreak, 3);
  const next = startFight({ ...again, phase: 'shop' });
  assert.equal(scoreCards(next, [next.hand[0]]).relicTriggers.length, 0, 'a new fight starts over');
});

test('Mourning Locket rewards discarded faces and excludes Aces', () => {
  const base = begin();
  const faceHeld = [
    { id: 'f1', uid: 'uf1', rank: 13, element: 'fire' },
    { id: 'f2', uid: 'uf2', rank: 12, element: 'frost' },
    { id: 'a1', uid: 'ua1', rank: 14, element: 'frost' }, // An Ace is no Face card.
    { id: 'p1', uid: 'up1', rank: 5, element: 'nature' },
    { id: 'p2', uid: 'up2', rank: 5, element: 'fire' },
  ];
  const locketRun = { ...base, hand: faceHeld, relics: [curio('mourning-locket')] };
  const after = discardCards(locketRun, ['f1', 'f2', 'a1']).run;
  assert.equal(scoreCards(after, faceHeld.slice(3)).relicTriggers[0].addMult, 8);
  assert.equal(startFight(after).discardedFaces, 0);
});

test('Beggar’s Bowl multiplies Mult when holding $4 or less', () => {
  const base = begin();
  const bowl = curio('beggars-bowl');
  const poor = scoreCards({ ...base, gold: 4, relics: [bowl] }, [base.hand[0]]);
  assert.equal(poor.relicTriggers.find((t) => t.relicId === 'beggars-bowl')?.xMult, 2);
  const rich = scoreCards({ ...base, gold: 5, relics: [bowl] }, [base.hand[0]]);
  assert.equal(rich.relicTriggers.length, 0);
});

test('Enchanted Mirror copies retriggers, respecting shatter, silence and finishes', () => {
  const mirror = curio('mirror-frame');
  const bell = withFinish(curio('court-mirror'), 'radiant');
  const hand = cards([[12, 'fire', 'runed'], [3, 'nature', 'talisman']]);
  const score = (target, hushed, played = hand[0]) =>
    scoreCards({ ...begin(), hand: [played, hand[1]], relics: [mirror, target], hushed }, [played]);
  const standing = target => curioStanding({ ...begin(), relics: [mirror, target] }, mirror);
  assert.equal(standing(bell), 'Copying Bell Queen');
  assert.doesNotMatch(standing(curio('wax-seal')), /Copying/);
  assert.equal(score(bell).cardSteps.length, 3);
  assert.deepEqual(score(bell).scoringCurios, [mirror.id, bell.id], 'a finish does not count the same Curio twice');
  assert.equal(score(bell).totalMult, 23.5, 'three Runes, one held Talisman and one Radiant finish');
  assert.equal(score(bell, mirror.id).cardSteps.length, 2);
  assert.equal(score(bell, bell.id).cardSteps.length, 1);
  assert.equal(score(curio('metronome')).cardSteps.length, 1);
  const crystal = score(bell, undefined, { ...hand[0], treatment: 'crystal' });
  assert.deepEqual(crystal.cardSteps.map(s => s.crystal), ['crack', 'shatter']);
});

test('Bounty Book pays for each weakness hit before theft, once per card', () => {
  const base = ordinary(begin());
  const hand = cards([[8, enemyOf(base).weakness, 'gilded']]);
  hand[0].pin = 'brass';
  const run = { ...base, hand, relics: [curio('hunters-ledger')], gold: 11, threat: 'steal', enemyHp: 5000 };
  const play = playCards(run, first(run), seeded());
  assert.deepEqual(play.score, scoreCards(run, hand));
  assert.equal(play.score.goldEarned, 3);
  assert.equal(play.run.gold, 12);
  assert.equal(play.events.find(e => e.type === 'holdings').gold, 14);
});

test('Crystal scoring feeds Prism Shard before Curios act', () => {
  const hand = cards([[8, 'fire', 'crystal'], [3, 'frost']]);
  hand[0].pin = 'brass';
  const run = { ...begin(), hand, template: hand, relics: [curio('prism-shard')], enemyHp: 5000 };
  const play = playCards(run, first(run), seeded());
  assert.equal(play.score.totalMult, 5.2);
  assert.equal(play.run.runStats.crystalsTriggered, 2);
  assert.equal(play.run.runStats.cardsLost, 1);
});

test('Vessel turns the lowest untreated card of each opening hand to Crystal, for good', () => {
  const run = startFight({ ...begin(), relics: [curio('cinder-urn')] }, 1, seeded());
  const glass = run.hand.filter((c) => c.treatment === 'crystal');
  assert.deepEqual(glass.map((c) => c.id), [run.glazed]);
  assert.equal(glass[0].rank, Math.min(...run.hand.map((c) => c.rank)));
  assert.deepEqual(run.template.filter((c) => c.treatment === 'crystal').map((c) => c.uid), [glass[0].uid]);
  const again = startFight(run, 2, seeded(3));
  assert.equal(again.template.filter((c) => c.treatment === 'crystal').length, 2, 'one more each fight');
  assert.equal(startFight({ ...begin(), relics: [] }, 1, seeded()).glazed, undefined);
});

test("Glazier's Kiln turns the highest card of each fight's first Discard to Crystal, for good", () => {
  const run = { ...begin(), relics: [curio('glaziers-kiln')] };
  const ids = run.hand.slice(0, 3).map((c) => c.id);
  const best = run.hand.slice(0, 3).sort((a, b) => b.rank - a.rank)[0];
  const glassIn = (r) => r.template.filter((c) => c.treatment === 'crystal').map((c) => c.uid);
  const once = discardCards(run, ids, seeded()).run;
  assert.deepEqual(glassIn(once), [best.uid]);
  assert.ok(!once.hand.some((c) => c.uid === best.uid), 'the card is given up for now');
  assert.equal(glassIn(discardCards(once, first(once), seeded()).run).length, 1, 'only the first Discard');
  assert.equal(glassIn(discardCards(startFight(once, 1, seeded()), startFight(once, 1, seeded()).hand.filter((c) => !c.treatment).slice(0, 1).map((c) => c.id), seeded()).run).length, 2, 'once more next fight');
  assert.equal(glassIn(discardCards({ ...run, hushed: 'glaziers-kiln' }, ids, seeded()).run).length, 0);
  const knife = discardCards({ ...run, relics: ['glaziers-kiln', 'carving-knife'].map(curio) }, ids.slice(0, 1), seeded()).run;
  assert.deepEqual([glassIn(knife).length, knife.template.length], [0, run.template.length - 1], 'a card cut away is not fired');
});

test('Wax Seal copies count toward collection milestones immediately', () => {
  const base = begin();
  const hand = base.hand.map((c, i) => i < 2 ? { ...c, pin: 'iron' } : c);
  const template = base.template.map(c => hand.find(h => h.uid === c.uid) ?? c);
  const run = { ...base, enemyHp: 1, hand, template, relics: [curio('wax-seal')] };
  const play = playCards(run, first(run), seeded());
  assert.equal(play.events.find(e => e.type === 'holdings')?.pinned, 3);
});

test('the four elements reward different choices without changing the printed suits', () => {
  const hand = cards([[4, 'fire'], [4, 'fire'], [9, 'frost'], [8, 'nature'], [8, 'arcane']]);
  const run = { ...begin(), enemyHp: 99999, hand, relics: ['ember-signet', 'glacial-prism'].map(curio) };
  const pair = scoreCards(run, hand.slice(0, 2));
  assert.deepEqual(pair.relicTriggers.map(t => t.addMult), [3, 3]);
  assert.equal(scoreCards(run, hand.slice(0, 3)).relicTriggers.length, 1, 'playing the spare Frost gives up its bonus');
  const mixed = cards([[3, 'nature'], [5, 'arcane'], [7, 'nature'], [9, 'arcane'], [10, 'nature']]);
  const pattern = id => scoreCards({ ...run, relics: [curio(id)] }, mixed).patternKey;
  assert.equal(pattern('twin-prism'), 'high_card');
  assert.equal(pattern('astral-astrolabe'), 'flush');
  assert.equal(mixed[1].element, 'arcane');
});

test('Masquerade makes every Face card one rank, and leaves Straights as they were', () => {
  const masked = (list, ...others) => scoreCards({ ...begin(), relics: ['harlequin-mask', ...others].map(curio) }, cards(list));
  const kind = (...args) => masked(...args).patternKey;
  const [j, q, k] = [[11, 'fire'], [12, 'frost'], [13, 'nature']];
  assert.equal(kind([j, k]), 'pair');
  assert.equal(kind([j, q, k]), 'three_of_a_kind');
  assert.equal(kind([j, q, k, [9, 'fire'], [9, 'frost']]), 'full_house');
  assert.equal(kind([j, q, k, [12, 'fire'], [11, 'arcane']]), 'five_of_a_kind');
  assert.equal(kind([[10, 'arcane'], j, q, k, [14, 'fire']]), 'straight');
  assert.equal(kind([[14, 'fire'], [13, 'frost']]), 'high_card', 'an Ace wears no mask');
  assert.equal(masked([j, k]).cardPower, 20);
  assert.ok(masked([j, k]).scoringCurios.includes('harlequin-mask'));
  assert.ok(!masked([j, [11, 'frost']]).scoringCurios.includes('harlequin-mask'), 'those Jacks needed no mask');
  assert.equal(masked([j, k, [9, 'fire'], [9, 'frost']], 'twin-fang-dagger').relicTriggers[0].addMult, 12);
  assert.equal(masked([j, q, k], 'resonant-tuning-fork').cardSteps.length, 5, 'the Fork hears them as one note');
  const hand = cards([j, q, k]);
  assert.equal(scoreCards({ ...begin(), hand, relics: ['harlequin-mask', 'velvet-cord'].map(curio) }, hand.slice(0, 2)).relicTriggers[0].addMult, 4);
  assert.equal(scoreCards({ ...begin(), relics: [curio('harlequin-mask')], hushed: 'harlequin-mask' }, hand).patternKey, 'high_card');
});

test('The Usurper gives every 2 the rank of the highest card beside it', () => {
  const score = (list, ...others) => scoreCards({ ...begin(), relics: ['usurper', ...others].map(curio) }, cards(list));
  const kind = (...args) => score(...args).patternKey;
  const [a, b] = [[2, 'fire'], [2, 'frost']];
  assert.equal(kind([a, [13, 'nature']]), 'pair');
  const trips = score([a, b, [13, 'nature']]);
  assert.deepEqual([trips.patternKey, trips.cardPower, trips.crownedAs], ['three_of_a_kind', 30, 13]);
  assert.ok(trips.scoringCurios.includes('usurper'));
  assert.equal(kind([a, b, [9, 'fire'], [9, 'frost'], [5, 'fire']]), 'four_of_a_kind');
  for (const alone of [[a], [a, b]]) assert.equal(score(alone).crownedAs, undefined, 'nobody to take a rank from');
  assert.equal(kind([a, [3, 'frost'], [4, 'fire'], [5, 'nature'], [6, 'fire']]), 'straight', 'a low Straight keeps its 2');
  assert.equal(score([a, [5, 'frost', 'fossil']]).crownedAs, undefined, 'stone has no rank to take');
  assert.equal(score([[2, 'fire', 'fossil'], [9, 'frost']]).crownedAs, undefined);
  assert.equal(score([a, [12, 'frost']], 'court-mirror').cardSteps.length, 4, 'a crowned 2 is a Face');
  assert.equal(scoreCards({ ...begin(), relics: [curio('usurper')], hushed: 'usurper' }, cards([a, [13, 'fire']])).patternKey, 'high_card');
});

test('Good Neighbors and Humble Pie make a Full House', () => {
  const score = (id, list, ...others) => scoreCards({ ...begin(), relics: [id, ...others].map(curio) }, cards(list));
  const neighbors = (...args) => score('good-neighbors', ...args).patternKey;
  const pairs = (a, b) => [[a, 'fire'], [a, 'frost'], [b, 'nature'], [b, 'arcane']];
  const house = score('good-neighbors', [...pairs(8, 9), [3, 'fire']]);
  assert.deepEqual([house.patternKey, house.scoringIds], ['full_house', ['c0', 'c1', 'c2', 'c3']]);
  assert.ok(house.scoringCurios.includes('good-neighbors'));
  assert.equal(neighbors(pairs(8, 10)), 'two_pair');
  assert.equal(neighbors(pairs(14, 2)), 'full_house');
  assert.equal(neighbors([[8, 'fire'], [9, 'frost']]), 'high_card');
  const fire = (ranks) => ranks.map((r) => [r, 'fire']);
  assert.equal(neighbors(fire([8, 8, 9, 9, 3])), 'flush_house');
  assert.equal(score('good-neighbors', pairs(8, 9), 'twin-fang-dagger').relicTriggers[0].addMult, 12, 'still two Pairs');

  const pie = (list) => score('humble-pie', list);
  const low = [[2, 'fire'], [3, 'frost'], [4, 'nature'], [5, 'arcane'], [5, 'fire']];
  assert.deepEqual([pie(low).patternKey, pie(low).scoringIds.length], ['full_house', 5]);
  assert.equal(pie(low.slice(0, 4)).patternKey, 'high_card');
  assert.equal(pie([...low.slice(0, 4), [6, 'fire']]).patternKey, 'straight');
  assert.equal(pie([...low.slice(0, 4), [14, 'fire']]).patternKey, 'straight', 'an Ace is high');
  assert.equal(pie([...low.slice(0, 4), [5, 'fire', 'fossil']]).patternKey, 'high_card');
  assert.equal(pie(fire([2, 3, 4, 5, 5])).patternKey, 'flush_house');
  assert.equal(pie([[4, 'fire'], [4, 'frost'], [4, 'nature'], [4, 'arcane'], [5, 'fire']]).patternKey, 'four_of_a_kind');
});

test('Bone Garden keeps destroyed cards as Fossils, from the next fight on', () => {
  const dealt = begin();
  const uid = dealt.hand[0].uid;
  const run = { ...dealt, relics: ['bone-garden', 'carving-knife'].map(curio) };
  const cut = discardCards(run, [dealt.hand[0].id], seeded()).run;
  const buried = cut.template.find((c) => c.uid === uid);
  assert.deepEqual([cut.template.length, buried.treatment, cut.runStats.cardsLost], [run.template.length, 'fossil', 1]);
  assert.ok([...cut.hand, ...cut.drawPile, ...cut.discardPile].every((c) => c.uid !== uid), 'gone for this fight');
  const next = startFight(cut, 1, seeded());
  assert.ok([...next.hand, ...next.drawPile].some((c) => c.uid === uid && c.treatment === 'fossil'));
  assert.equal(curioStanding(cut, curio('bone-garden')), 'Fossils in your deck: 1');

  const glass = { ...dealt.hand[0], treatment: 'crystal', cracked: true };
  const broken = { ...run, hand: [glass, ...dealt.hand.slice(1)], enemyHp: 9999, template: run.template.map((c) => (c.uid === uid ? { ...c, treatment: 'crystal', cracked: true } : c)) };
  const shattered = playCards(broken, [glass.id], seeded()).run.template.find((c) => c.uid === uid);
  assert.deepEqual([shattered.treatment, shattered.cracked], ['fossil', undefined]);
  const without = discardCards({ ...run, relics: [curio('carving-knife')] }, [dealt.hand[0].id], seeded()).run;
  assert.equal(without.template.length, run.template.length - 1);
});

test('Venom clears between fights', () => {
  const base = begin();
  const hand = cards([[9, enemyOf(base).weakness], [9, 'fire']]);
  const run = playCards({ ...base, hand, enemyHp: 5000, relics: [curio('bloodstone-ring')] }, ['c0', 'c1']).run;
  assert.ok(run.weakHits > 0);
  assert.equal(startFight(run, 1, seeded()).weakHits, 0);
});

test('all Curio rules fit ten words and have unique ids and names', () => {
  assert.ok(RELIC_POOL.length > 0);
  assert.equal(new Set(RELIC_POOL.map(r => r.id)).size, RELIC_POOL.length);
  assert.equal(new Set(RELIC_POOL.map(r => r.name)).size, RELIC_POOL.length);
  for (const r of RELIC_POOL) {
    assert.ok(r.description.split(/\s+/).length <= 10, r.name);
    const plain = r.description.replace(/\{[brgek]:([^}]+)\}/g, '$1');
    assert.doesNotMatch(plain, /\.(?!\d)|[;:]/, `${r.name} should use plain lines without periods or colons`);
  }
});

test('Lone Wolf needs a single card played, not just one that scores', () => {
  const run = { ...begin(), relics: [curio('lone-wolf')] };
  const king = { ...run.hand[0], rank: 13 };
  const triggers = (...played) => scoreCards(run, played).relicTriggers.length;
  assert.equal(triggers(king), 1);
  assert.equal(triggers({ ...king, treatment: 'fossil' }), 1);
  assert.equal(triggers(king, { ...run.hand[1], rank: 2 }), 0);
});

test('retrigger, scaling, treatment, and elemental rule-bender Curios apply during scoring', () => {
  const base = { patternLevels: {}, discardsLeft: 0, turnsLeft: 4, gold: 0, playsTotal: 4, enemy: enemy() };
  const evalHand = (relics, list, extra = {}) => evaluatePokerScore({ ...base, relics: relics.map(curio), selectedCards: cards(list), ...extra });

  assert.equal(evalHand(['collectors-loupe'], [[5, 'arcane']]).totalMult, 5);
  assert.equal(evalHand(['collectors-loupe'], [[6, 'arcane']]).totalMult, 1);
  assert.equal(evalHand(['amber-matrix'], [[5, 'fire', 'fossil']]).cardPower, 100);
  assert.equal(evalHand(['chimera-crest'], [[5, 'fire', 'chimera']]).totalMult, 1);

  const metro = evalHand(['metronome'], [[10, 'nature'], [10, 'fire', 'runed']]);
  assert.equal(metro.cardSteps.length, 3);
  assert.equal(metro.totalMult, 10);

  assert.equal(evalHand(['alchemists-mortar'], [[5, 'fire']], { reagentsUsed: 5 }).totalMult, 2.5);
  assert.equal(evalHand(['wager-coin'], [[5, 'fire']], { finalPlayWins: 2 }).totalMult, 3);

  const breaker = evalHand(['ward-breaker'], [[5, 'arcane'], [5, 'arcane']]);
  assert.deepEqual([breaker.elementalMult, breaker.hitWeakness, breaker.hitResistance], [1.5, true, false]);

  const fork = evalHand(['resonant-tuning-fork'], [[5, 'frost'], [5, 'frost']]);
  assert.deepEqual([fork.elementalMult, fork.cardSteps.length], [1.5, 3]);
});

test('Archmage Portal + Four-Pointed Star grades four Aces of one element as a Straight Flush', () => {
  const aces = cards([[14, 'fire'], [14, 'fire'], [14, 'fire'], [14, 'fire']]);
  const score = evaluatePokerScore({
    selectedCards: aces,
    relics: ['dragonscale-brooch', 'four-pointed-star'].map(curio),
    patternLevels: {},
    enemy: enemy(),
    discardsLeft: 3,
    turnsLeft: 4,
    gold: 0,
  });
  assert.equal(score.patternKey, 'straight_flush');
  assert.equal(score.scoringIds.length, 4);
});

test('Enchanted Mirror only highlights cards for a Curio it can actually copy', () => {
  const hand = cards([[13, 'fire'], [5, 'fire']]);
  const foe = enemy();
  assert.deepEqual(wantedBy(['mirror-frame', 'ember-signet'].map(curio), 'mirror-frame', hand, foe), ['c0', 'c1']);
  assert.deepEqual(wantedBy(['mirror-frame', 'sovereign-crown'].map(curio), 'mirror-frame', hand, foe), []);
});
