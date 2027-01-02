import { ordinary, unlocked } from './run-fixtures.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { BOSSES, ROSTER } from '../src/game/enemies.ts';
import { ELEMENT_LIST, RELIC_POOL } from '../src/game/data.ts';
import { discardCards, enemyOf, fightRulesOf, openShop, playCards, scoreCards, standsGround, startFight, startRun, turningAhead } from '../src/game/run.ts';
import { damageDealt } from '../src/game/traits.ts';
import { abilityOf, fitStages, healthAfter, isReeling, phaseBounds, phaseIndexOf, RUBBLE_MAX, stageFloor, stageMarks, stageTop, THREAT_LIST, THREATS } from '../src/game/threats.ts';

const begin = (extra = {}) => startRun({ deck: 'vellum', omen: 0, seed: 'THREATEN', ...extra });
/** The act I boss, plain, so only what a test asks for happens. */
const boss = (more = {}) => {
  const run = startFight({ ...begin(), gold: 9, relics: RELIC_POOL.slice(0, 2) }, 2);
  const encounters = run.encounters.map((e, i) => (i === 2 ? { ...e, traits: [], maxHp: 1000, stages: 2 } : e));
  return { ...run, encounters, enemyHp: 1000, turnsLeft: 4, discardsLeft: 2, marked: undefined, ...more };
};
const one = (run) => [run.hand[0].id];

test('stages divide health, phases map to full bars, and always leave a play for the last', () => {
  const enemy = { maxHp: 1000, stages: 3 };
  assert.deepEqual(stageMarks(enemy), [667, 333]);
  assert.deepEqual([1000, 667, 500, 333, 1].map((hp) => stageFloor(enemy, hp)), [667, 333, 333, 0, 0]);
  assert.deepEqual([1000, 667, 500, 333, 1].map((hp) => stageTop(enemy, hp)), [1000, 667, 667, 333, 333]);
  assert.deepEqual([1000, 668, 667, 334, 333, 0].map((hp) => phaseIndexOf(enemy, hp)), [0, 0, 1, 1, 2, 2]);
  assert.deepEqual(phaseBounds(enemy, 0), { floor: 667, top: 1000, max: 333 });
  assert.deepEqual(phaseBounds(enemy, 1), { floor: 333, top: 667, max: 334 });
  assert.deepEqual(phaseBounds(enemy, 2), { floor: 0, top: 333, max: 333 });
  assert.equal(fitStages(enemy, 4).stages, 3);
  assert.equal(fitStages(enemy, 3).stages, 2);
  assert.equal(fitStages(enemy, 1).stages, 1);
});

test('an opponent repeats itself against a player with nothing else to take', () => {
  const bare = ordinary(boss({ gold: 0, discardsLeft: 0, relics: RELIC_POOL.slice(0, 1) }));
  const run = { ...bare, threat: 'snatch', marked: bare.hand.at(-1).id };
  const { run: after } = playCards(run, one(run));
  assert.equal(after.threat, 'snatch');
  assert.ok(after.hand.some((c) => c.id === after.marked));
});

test('stage limits and threat eligibility hold across the campaign', () => {
  for (const deck of ['vellum', 'iron']) {
    for (let i = 0; i < 3; i++) {
      const run = begin({ deck, omen: 6, seed: `STAGE${i}` });
      run.encounters.forEach((_, at) => {
        const fight = startFight(run, at);
        assert.ok((enemyOf(fight).stages ?? 1) < fightRulesOf(fight).plays);
        assert.ok(!(enemyOf(fight).traits.includes('armored') && enemyOf(fight).stages > 1), 'Armored is limit enough');
        // Families with abilities act from the first fight, unless they want a Curio.
        const ability = !enemyOf(fight).isBoss && abilityOf(enemyOf(fight).id);
        assert.equal(Boolean(fight.threat), ability ? !ability.onCurios : enemyOf(fight).isBoss || enemyOf(fight).second || enemyOf(fight).act >= 2);
        assert.ok(enemyOf(fight).isBoss || !THREATS[fight.threat]?.boss, 'only a boss mends or hushes');
      });
    }
  }
});

test('breaking a phase carries most of what is left over, calls off the threat, grants +1 Discard, and changes resistance', () => {
  const run = boss({ enemyHp: 501, threat: 'steal' });
  const left = playCards(run, one(run)).score.finalDamage - 1;
  const before = enemyOf(run);
  const play = playCards(run, one(run));
  assert.ok(play.broke && !play.isLethal && play.acted === null);
  assert.equal(play.run.enemyHp, 500 - Math.round(left * 0.75));
  assert.equal(play.run.gold, 9);
  assert.equal(play.run.turnsLeft, 3, 'a phase costs the play that broke it');
  assert.equal(play.run.discardsLeft, 3, 'breaking a boss phase grants +1 Discard');
  const key = RELIC_POOL.find((r) => r.id === 'clockwork-key');
  const keyed = playCards(boss({ enemyHp: 501, discardsLeft: 0, relics: [key] }), one(run));
  assert.equal(keyed.run.discardsLeft, 1, 'Wind-Up Tree allows the stage reward');
  const after = enemyOf(play.run);
  assert.equal(after.weakness, before.weakness);
  assert.ok(![before.weakness, before.resistance].includes(after.resistance));
  assert.ok(playCards({ ...run, enemyHp: 1 }, one(run)).isLethal);
});

test('Turned Coin makes a staggered boss resist the element that broke it, from Act II', () => {
  for (const [omen, act, learns] of [[2, 1, false], [3, 0, false], [3, 1, true], [6, 2, true]]) {
    for (const element of ELEMENT_LIST) {
      const run = boss({ enemyHp: 501, omen });
      const hand = run.hand.map((c) => ({ ...c, element, treatment: undefined }));
      const at = { ...run, hand, encounters: run.encounters.map((e) => ({ ...e, act })) };
      const [was, now] = [enemyOf(at), enemyOf(playCards(at, one(at)).run)];
      if (learns) assert.equal(now.resistance, element);
      else assert.ok(![was.weakness, was.resistance].includes(now.resistance));
      assert.equal(now.weakness, learns && element === was.weakness ? was.resistance : was.weakness, `Omen ${omen}, act ${act}`);
    }
  }
});

test('one hand breaks one stage, and leaves the next something to fight with', () => {
  const enemy = { maxHp: 900, stages: 3, isBoss: true };
  assert.deepEqual([[900, 200], [900, 300], [900, 400], [900, 1e6], [600, 1e6], [300, 299], [300, 1e6]].map(([hp, hit]) => healthAfter(enemy, hp, hit)),
    [700, 600, 525, 330, 30, 1, 0]);
});

test('only a hand worth three times its health breaks through a normal enemy, and never from Omen II', () => {
  const enemy = { maxHp: 900, stages: 3, isBoss: false };
  const after = (more, hit, grit) => healthAfter({ ...enemy, ...more }, 900, hit, grit);
  assert.deepEqual([after({}, 2699), after({}, 2700), after({ unbroken: true }, 2700), after({ isBoss: true }, 2700)], [330, 0, 330, 330]);
  assert.ok(after({}, 2700, true) > 600, 'one that stands its ground holds its stage');
});

test('Guttering Candle holds a Discard until the last play, from Act II', () => {
  const left = (omen, act, turnsLeft) => {
    const run = boss({ omen, turnsLeft, threat: undefined, enemyHp: 990 });
    const at = { ...run, encounters: run.encounters.map((e) => ({ ...e, act })) };
    return playCards(at, one(at)).run.discardsLeft - at.discardsLeft;
  };
  assert.deepEqual([left(1, 1, 2), left(1, 1, 3), left(1, 0, 2), left(0, 1, 2)], [1, 0, 0, 0]);
});

test('each threat is carried out after a hand that breaks nothing', () => {
  const after = (threat, more = {}) => playCards(boss({ threat, ...more }), one(boss(more)));
  assert.equal(after('steal').run.gold, 7);
  assert.equal(after('sap').run.discardsLeft, 1);
  assert.equal(after('sap', { discardsLeft: 0 }).acted, null);
  const purse = RELIC_POOL.find((r) => r.id === 'beggars-bowl');
  const hushed = after('hush', { relics: [purse] }).run;
  assert.equal(hushed.hushed, purse.id);
  assert.equal(scoreCards(hushed, [hushed.hand[0]]).relicTriggers.length, 0);
});

test('the Stone Titan opens with its own move, and makes a held card a Fossil for the run', () => {
  const base = begin();
  const titan = BOSSES.find((e) => e.id === 'stone-titan');
  const met = startFight({ ...base, encounters: base.encounters.map((e, i) => (i === 2 ? { ...e, ...titan, traits: [], maxHp: 1e6, stages: 2 } : e)) }, 2);
  assert.equal(met.threat, 'petrify');
  const other = met.hand.find((c) => c.id !== met.marked);
  const held = playCards(met, [other.id]);
  const uid = met.hand.find((c) => c.id === met.marked).uid;
  assert.equal(held.acted, 'petrify');
  assert.equal(held.run.template.find((c) => c.uid === uid).treatment, 'fossil');
  assert.equal(held.run.hand.find((c) => c.uid === uid).treatment, 'fossil');
  assert.notEqual(held.run.threat, 'petrify', 'something else comes between');
  const played = playCards(met, [met.marked]);
  assert.equal(played.acted, null, 'playing the marked card saves it');
  assert.ok(played.run.template.every((c) => c.treatment !== 'fossil'));
  const plain = startFight({ ...base, encounters: base.encounters.map((e, i) => (i === 2 ? { ...e, id: 'iron-bear' } : e)) }, 2);
  assert.notEqual(plain.threat, 'petrify', 'nobody else does it');
});

/** Meets this boss in act I, with health to spare. */
const meet = (id, more = {}, traits = []) => {
  const base = { ...begin(), ...more };
  const foe = BOSSES.find((e) => e.id === id);
  return startFight({ ...base, encounters: base.encounters.map((e, i) => (i === 2 ? { ...e, ...foe, traits, maxHp: 1e6, stages: 2 } : e)) }, 2);
};

test('a broken phase puts a boss off once, and then it acts whatever breaks', () => {
  const base = meet('iron-bear', { gold: 9 });
  const run = { ...base, encounters: base.encounters.map((e) => ({ ...e, maxHp: 900000, stages: 3 })), enemyHp: 600001 };
  assert.equal(run.threat, 'maul');
  const spare = (r) => r.hand.find((c) => c.id !== r.marked).id;
  const first = playCards(run, [spare(run)]);
  assert.deepEqual([first.broke, first.acted], [true, null]);
  assert.deepEqual([first.run.threat, first.run.marked, first.run.overdue], ['maul', run.marked, true]);
  const near = { ...first.run, enemyHp: 300001 };
  const second = playCards(near, [spare(near)]);
  assert.deepEqual([second.broke, second.acted], [true, 'maul']);
  assert.ok(second.run.threat !== 'maul' && !second.run.overdue, 'the next move starts fresh');
  const spent = playCards(run, [run.marked]).run;
  assert.ok(spent.threat === 'maul' && spent.hand.some((c) => c.id === spent.marked), 'with its card gone it finds another');
  assert.equal(playCards({ ...run, turnsLeft: 2 }, [spare(run)]).run.threat, null, 'nothing is owed before a last play');
  const other = playCards({ ...run, threat: 'steal', marked: undefined }, [run.hand[0].id]).run;
  assert.deepEqual([other.overdue, other.threat], [true, 'steal'], 'a move with nothing to answer waits as well');
  const normal = { ...run, encounters: run.encounters.map((e) => ({ ...e, isBoss: false, tier: 'normal', second: true })), threat: 'steal', marked: undefined };
  const stopped = playCards(normal, [normal.hand[0].id]);
  assert.ok(stopped.acted === null && !stopped.run.overdue && stopped.run.threat !== 'steal', 'a normal enemy is stopped for good');

  for (const [act, acted] of [[0, null], [1, 'maul']]) {
    const later = { ...run, omen: 4, encounters: run.encounters.map((e) => ({ ...e, act })) };
    const bloodMoon = playCards(later, [spare(later)]);
    // The first act's boss still owes the move it was kept from. The second's has made it, and turns over into another.
    assert.deepEqual([bloodMoon.broke, bloodMoon.acted, bloodMoon.run.overdue], [true, acted, true]);
    assert.equal(bloodMoon.run.discardsLeft - later.discardsLeft, 1, 'a staggered boss still gives its Discard');
  }
  const bloodNormal = playCards({ ...normal, omen: 4 }, [normal.hand[0].id]);
  assert.equal(bloodNormal.acted, null, 'Blood Moon only changes bosses');
});

test('the boss of act II turns over straight into its own move, and no broken phase puts that off', () => {
  const second = (id, more) => {
    const met = meet(id);
    return { ...met, encounters: met.encounters.map((e, i) => (i === 2 ? { ...e, act: 1, maxHp: 900000, stages: 3 } : e)), enemyHp: 600001, ...more };
  };
  const spare = (r) => r.hand.find((c) => c.id !== r.marked).id;
  const run = second('iron-bear', { threat: 'steal', marked: undefined });
  const turned = playCards(run, [run.hand[0].id]);
  assert.deepEqual([turned.broke, turned.acted, turned.run.threat, turned.run.overdue], [true, null, 'maul', true]);
  const near = { ...turned.run, enemyHp: 300001 };
  const again = playCards(near, [spare(near)]);
  assert.deepEqual([again.broke, again.acted, again.run.threat], [true, 'maul', 'maul'], 'it lands through the next break, which sets off another');
  const calm = { ...turned.run, enemyHp: 600000 };
  assert.notEqual(playCards(calm, [spare(calm)]).run.threat, 'maul', 'after that it goes back to its turns');
  const heated = second('forge-golem', { threat: 'steal', marked: undefined, relics: [RELIC_POOL.find((r) => r.id === 'beggars-bowl')] });
  const hot = playCards(heated, one(heated)).run;
  assert.deepEqual([hot.threat, hot.overdue], ['heat', undefined], 'a move the hand sets off already says it lands');
  const bare = second('forge-golem', { threat: 'steal', marked: undefined, relics: [] });
  assert.ok(!['heat', null].includes(playCards(bare, one(bare)).run.threat), 'with nothing to do it to, it does something else');
});

test('an opponent reels under a tenth of its health, and a boss under a tenth of its last bar', () => {
  const plain = { maxHp: 1000, stages: 2 };
  assert.deepEqual([0, 1, 99, 100].map((hp) => isReeling(plain, hp)), [false, true, true, false]);
  const boss = { maxHp: 900, stages: 3, isBoss: true };
  assert.deepEqual([29, 30, 310].map((hp) => isReeling(boss, hp)), [true, false, false]);
});

test('the Blight Treant roots the lowest card until it scores, and feeds on it', () => {
  const met = meet('blight-treant');
  assert.equal(met.threat, 'root');
  assert.equal(met.hand.find((c) => c.id === met.marked).rank, Math.min(...met.hand.map((c) => c.rank)));
  const [top] = met.hand.toSorted((a, b) => b.rank - a.rank);
  const taken = playCards(met, [top.id]);
  assert.equal(taken.acted, 'root');
  assert.deepEqual(taken.run.rooted, [met.marked]);
  assert.equal(taken.healed, 0, 'it feeds from the next play on');
  assert.equal(playCards(met, [top.id, met.marked]).acted, null, 'spending the card first is an answer');
  assert.equal(playCards(discardCards(met, [met.marked]).run, [top.id]).acted, null, 'and so is discarding it');

  const run = { ...taken.run, enemyHp: 800000, threat: null, marked: undefined };
  const root = run.hand.find((c) => c.id === met.marked);
  const over = run.hand.filter((c) => c.rank > root.rank).toSorted((a, b) => b.rank - a.rank)[0];
  assert.equal(discardCards(run, [root.id]).run, run, 'roots hold against a discard');
  const tossed = discardCards(run, [root.id, over.id]).run;
  assert.ok(tossed.hand.some((c) => c.id === root.id) && tossed.discarded === run.discarded + 1);
  const filler = playCards(run, [root.id, over.id]);
  assert.ok(filler.run.hand.some((c) => c.id === root.id), 'a card that scores nothing is pulled back');
  assert.ok(!filler.run.discardPile.some((c) => c.id === root.id));
  assert.equal(filler.healed, 50000);
  const scored = playCards(run, [root.id]);
  assert.equal(scored.run.rooted, undefined);
  assert.equal(scored.healed, 0);
  const broke = playCards({ ...run, enemyHp: 500001 }, [over.id]);
  assert.ok(broke.broke && broke.healed === 0 && broke.run.rooted === undefined, 'a broken phase tears the roots out');
  assert.equal(playCards({ ...run, enemyHp: 499999 }, [over.id]).run.enemyHp, 500000, 'never past a broken phase');
});

test('a heated Curio strengthens the hand that sets it off, then rests', () => {
  const purse = RELIC_POOL.find((r) => r.id === 'beggars-bowl');
  const met = meet('forge-golem', { relics: [purse], gold: 3 });
  assert.equal(met.threat, 'heat');
  assert.equal(met.marked, purse.id);
  const hot = playCards(met, one(met));
  const cold = playCards({ ...met, threat: null, marked: undefined }, one(met));
  assert.ok(Math.abs(hot.dealt - cold.dealt * 1.5) <= 1);
  assert.equal(hot.acted, 'heat');
  assert.equal(hot.run.hushed, purse.id);
  for (let i = 0; i < 20; i++) {
    const two = meet('forge-golem', { relics: RELIC_POOL.filter((r) => ['beggars-bowl', 'gamblers-sleeve'].includes(r.id)), gold: 3, seed: `REST${i}` });
    assert.notEqual(playCards(two, one(two)).run.threat, 'hush', 'a Curio is never silenced twice running');
  }
  const spared = playCards({ ...met, gold: 9 }, one(met));
  assert.equal(spared.acted, null, 'left alone, it stays');
  assert.equal(spared.run.hushed, undefined);
  assert.notEqual(meet('forge-golem', { relics: [] }).threat, 'heat', 'nothing to heat');
  const broke = playCards({ ...met, enemyHp: 500001 }, one(met));
  assert.deepEqual([broke.broke, broke.acted, broke.run.hushed], [true, 'heat', purse.id], 'breaking a phase does not spare it');
  assert.equal(broke.run.overdue, undefined);

  const golem = { ...enemyOf(met), traits: ['armored'], maxHp: 1000, stages: 1 };
  assert.deepEqual([damageDealt(golem, 5000), damageDealt(golem, 5000, true)], [400, 600]);
});

/** Puts these cards in this boss's opening hand, before it makes up its mind. */
const holding = (id, list) => {
  const met = meet(id);
  const template = met.template.map((c) => {
    const at = met.hand.findIndex((h) => h.uid === c.uid);
    return list[at] ? { ...c, rank: list[at][0], element: list[at][1], treatment: list[at][2] } : c;
  });
  const hand = met.hand.map((c) => ({ ...template.find((t) => t.uid === c.uid), id: c.id }));
  return { ...met, template, hand };
};
const hold = (run, i) => run.hand[i].id;
const EIGHT = [[13, 'fire'], [12, 'fire'], [7, 'fire'], [7, 'frost'], [7, 'nature'], [4, 'arcane', 'runed'], [3, 'frost'], [2, 'nature']];

test('the Countess drinks from Face cards kept back, and from nothing else', () => {
  const run = { ...holding('blood-countess', EIGHT), threat: 'thirst', enemyHp: 800000 };
  const left = playCards(run, [hold(run, 7)]);
  assert.equal(left.healed, 100000, '5% for each of two');
  assert.equal(left.acted, 'thirst');
  const broke = playCards({ ...run, enemyHp: 500001 }, [hold(run, 7)]);
  assert.deepEqual([broke.broke, broke.acted, broke.healed], [true, 'thirst', 0]);
  assert.ok([0, 1].every((i) => broke.run.discardPile.some((c) => c.id === hold(run, i))), 'with a fresh phase to heal, it takes them');
  const spent = playCards(run, [hold(run, 0), hold(run, 1)]);
  assert.deepEqual([spent.acted, spent.healed], [null, 0], 'a Court gives it nothing, whatever is drawn next');
});

test('the Frostwarden takes the rest of an element played alone', () => {
  const run = { ...holding('frostwarden', EIGHT), threat: 'freeze' };
  const pure = playCards(run, [hold(run, 0), hold(run, 1)]);
  assert.equal(pure.acted, 'freeze');
  assert.ok(pure.run.discardPile.some((c) => c.id === hold(run, 2)));
  assert.ok(pure.run.hand.some((c) => c.id === hold(run, 3)), 'other elements stay');
  const broke = playCards({ ...run, enemyHp: 500001 }, [hold(run, 0), hold(run, 1)]);
  assert.deepEqual([broke.broke, broke.acted, broke.run.overdue], [true, 'freeze', undefined], 'breaking a phase does not stop it');
  assert.equal(playCards(run, [hold(run, 0), hold(run, 3)]).acted, null, 'a mixed hand is an answer');
});

test('the Iron Bear tears a card from the largest set for good', () => {
  const run = holding('iron-bear', EIGHT);
  const marked = playCards({ ...run, threat: 'steal', gold: 9 }, [hold(run, 7)]).run;
  assert.equal(marked.threat, 'maul');
  assert.equal(marked.hand.find((c) => c.id === marked.marked).rank, 7);
  const uid = marked.hand.find((c) => c.id === marked.marked).uid;
  const torn = playCards(marked, [marked.hand.find((c) => c.rank !== 7).id]);
  assert.equal(torn.acted, 'maul');
  assert.ok(![...torn.run.template, ...torn.run.hand, ...torn.run.discardPile, ...torn.run.drawPile].some((c) => c.uid === uid));
  assert.equal(playCards(marked, [marked.marked]).acted, null);
});

test('the Seraph strips a treated card still held, and has another move with none in hand', () => {
  const run = holding('seraph', EIGHT);
  const at = { ...run, threat: 'purify', marked: hold(run, 5) };
  const clean = playCards(at, [hold(run, 7)]);
  assert.equal(clean.acted, 'purify');
  assert.equal(clean.run.template.find((c) => c.uid === run.hand[5].uid).treatment, undefined);
  assert.equal(clean.run.hand.find((c) => c.id === hold(run, 5)).treatment, undefined);
  assert.equal(playCards(at, [hold(run, 5)]).acted, null);
  assert.notEqual(meet('seraph').threat, 'purify');
});

test('a normal opponent threatens from act III, and only once', () => {
  assert.equal(startFight(ordinary(begin()), 3).threat, null, 'act II normals stay clean');
  const run = startFight(ordinary(begin()), 6);
  assert.ok(run.threat);
  const next = playCards({ ...run, enemyHp: 1e6, encounters: run.encounters.map((e) => ({ ...e, traits: [], maxHp: 1e6 })) }, one(run));
  assert.equal(next.run.phase, 'playing');
  assert.equal(next.run.threat, null);
});

test('a marked card is taken only if it is still held', () => {
  const run = boss({ threat: 'snatch' });
  const marked = run.hand.at(-1).id;
  const held = playCards({ ...run, marked }, one(run));
  assert.equal(held.acted, 'snatch');
  assert.equal(held.run.hand.length, 7);
  assert.equal(playCards({ ...run, marked }, [marked]).acted, null);
  assert.equal(playCards(discardCards({ ...run, marked }, [marked]).run, one(run)).acted, null);
});

test('threats come from the seed, never repeat at once, and stop before the last play', () => {
  const play = () => {
    let run = boss({ enemyHp: 1000 });
    const said = [];
    while (run.phase === 'playing') {
      said.push(run.threat);
      run = playCards(run, one(run)).run;
    }
    return said;
  };
  const said = play();
  assert.deepEqual(said, play());
  assert.equal(said.at(-1), null);
  said.slice(1).forEach((t, i) => assert.notEqual(t, said[i]));
  assert.equal(new Set(THREAT_LIST.map((t) => t.tell)).size, THREAT_LIST.length);
});

test('a save from before stages and threats plays on as it was', () => {
  const run = startFight(begin(), 2);
  const { threat: _t, marked: _m, hushed: _h, ...old } = run;
  const encounters = old.encounters.map(({ stages: _s, ...e }) => e);
  const next = playCards({ ...old, encounters }, one(run));
  assert.equal(next.broke, false);
  assert.equal(next.acted, null);
});

test('a winning play cannot copy with a silenced Wax Seal or grow a silenced Egg', () => {
  const relics = RELIC_POOL.filter(r => ['wax-seal', 'gilded-egg'].includes(r.id));
  const collect = hushed => {
    const run = boss({ relics, hushed, enemyHp: 1, discardsLeft: 1 });
    const shop = openShop(playCards(run, one(run)).run, unlocked);
    return [shop.run.template.length - run.template.length, shop.run.runStats.eggBonus ?? 0];
  };
  assert.deepEqual(collect(), [1, 3]);
  assert.deepEqual(collect('wax-seal'), [0, 3]);
  assert.deepEqual(collect('gilded-egg'), [1, 0]);
});

test('Freeze takes a held Chimera regardless of its original element, but only on a pure Play', () => {
  const run = holding('frostwarden', [[9, 'fire'], [4, 'nature', 'chimera'], [7, 'frost']]);
  const wild = hold(run, 1);
  assert.ok(playCards(run, [hold(run, 0)]).run.discardPile.some(c => c.id === wild));
  assert.ok(playCards(run, [hold(run, 0), hold(run, 2)]).run.hand.some(c => c.id === wild));
});

test('a last Crystal shattering before a snatch cannot strand the next Play', () => {
  const run = boss({ threat: 'snatch' });
  const glass = { ...run.hand[0], treatment: 'crystal', cracked: true };
  const other = run.hand[1];
  const hand = [glass, other];
  const fight = { ...run, hand, template: hand, deckSize: 2, drawPile: [], marked: other.id };
  const next = playCards(fight, [glass.id]).run;
  assert.deepEqual(next.hand.map(c => c.uid), [other.uid]);
  assert.ok(playCards(next, one(next)));
});

test('Heat fires when Essence Extractor strips its first treatment, but not on a plain card', () => {
  const vial = RELIC_POOL.find(r => r.id === 'siphon-vial');
  const run = holding('forge-golem', [[9, 'fire', 'gilded'], [4, 'nature']]);
  const hot = { ...run, relics: [vial], threat: 'heat', marked: vial.id };
  assert.equal(playCards(hot, [hold(hot, 1)]).acted, null);
  const absorbed = playCards(hot, one(hot));
  assert.equal(absorbed.run.runStats.treatmentsAbsorbed, 1);
  assert.equal(absorbed.score.totalMult, 1.5);
  assert.equal(absorbed.run.hushed, vial.id);
});

/** The same boss with its own trait, every card its own rank and of one element. */
const own = (id, element = 'nature', more = {}) => {
  const run = meet(id, {}, [BOSSES.find((e) => e.id === id).signatureTrait]);
  return { ...run, hand: run.hand.map((c, i) => ({ ...c, element, rank: 2 + i, treatment: undefined })), turnsLeft: 9, ...more };
};
const spareOf = (run) => run.hand.find((c) => c.id !== run.marked && !c.rubble && c.rank > 2).id;

test('the Countess turns the lowest Held card into a Queen for the fight, and shows which', () => {
  const run = own('blood-countess');
  const low = run.hand[0];
  const kept = run.hand.filter((c) => c.id !== run.hand[3].id);
  assert.deepEqual([...turningAhead(run, kept)], [[low.id, { rank: 12 }]]);
  const next = playCards(run, [run.hand[3].id]);
  assert.deepEqual([next.bore, next.run.hand.find((c) => c.id === low.id).rank], [true, 12]);
  assert.deepEqual(next.run.template, run.template);
  assert.equal(turningAhead({ ...run, turnsLeft: 1 }, kept).size, 0, 'nothing follows the last play');
});

test('the Frostwarden snows on two cards just drawn, for the fight only', () => {
  const run = own('frostwarden', 'nature', { threat: 'steal', marked: undefined });
  const piled = { ...run, drawPile: run.drawPile.map((c) => ({ ...c, element: 'fire', treatment: undefined })) };
  const next = playCards(piled, piled.hand.slice(0, 3).map((c) => c.id)).run;
  const white = next.hand.filter((c) => c.element === 'frost');
  assert.equal(white.length, 2);
  assert.ok(white.every((c) => !run.hand.some((h) => h.id === c.id)));
  assert.deepEqual(next.template, run.template);
});

test('the Bear mauls after every play, and a Face card thrown to it buys one off', () => {
  const run = own('iron-bear', 'nature', { discardsLeft: 3 });
  assert.equal(run.threat, 'maul');
  const hit = playCards(run, [spareOf(run)]);
  assert.deepEqual([hit.acted, hit.run.threat], ['maul', 'maul']);
  assert.ok(!discardCards(run, [run.hand[0].id]).run.fed);
  const king = { ...run, hand: run.hand.map((c, i) => (i ? c : { ...c, rank: 13 })) };
  const fed = discardCards(king, [king.hand[0].id]).run;
  assert.deepEqual([fed.fed, fed.threat], [true, null]);
  const calm = playCards(fed, [fed.hand[1].id]);
  assert.deepEqual([calm.acted, calm.run.threat, calm.run.fed, calm.run.template.length], [null, 'maul', undefined, run.template.length]);
});

test('the Titan’s boulders take places in the hand until it staggers, and are never cards', () => {
  let run = own('stone-titan', 'nature', { threat: 'steal', marked: undefined });
  const size = run.hand.length;
  run = playCards(run, [run.hand[0].id]).run;
  const stone = run.hand.find((c) => c.uid === 'boulder');
  assert.deepEqual([run.hand.length, Boolean(stone)], [size, true]);
  assert.equal(playCards(run, [stone.id]), null);
  assert.equal(discardCards(run, [stone.id]).run, run);
  for (let i = 0; i < 6; i++) run = playCards({ ...run, turnsLeft: 9, threat: 'steal', marked: undefined }, [spareOf(run)]).run;
  assert.equal(run.hand.filter((c) => c.uid === 'boulder').length, RUBBLE_MAX);
  assert.equal(run.hand.length, size);
  const near = { ...run, encounters: run.encounters.map((e) => ({ ...e, maxHp: 1000 })), enemyHp: 501 };
  const broke = playCards(near, [spareOf(near)]);
  assert.ok(broke.broke && !broke.run.hand.some((c) => c.uid === 'boulder') && broke.run.hand.length === size);
  assert.ok(![...run.template, ...run.drawPile, ...run.discardPile].some((c) => c.uid === 'boulder'));
});

/** A boss of act III with three full bars, and a hand sure to empty one. */
const last = (id, more = {}) => {
  const met = meet(id);
  return { ...met, encounters: met.encounters.map((e, i) => (i === 2 ? { ...e, act: 2, maxHp: 900, stages: 3 } : e)), enemyHp: 601, ...more };
};
const FULL = { maxHp: 900, stages: 3 };

test('the last fifth of a stage holds against a hand that leaves a card to take', () => {
  assert.equal(healthAfter(FULL, 900, 5000, true), 660, 'the last of the first bar');
  assert.equal(healthAfter(FULL, 900, 100, true), 800, 'a smaller hit lands in full');
  assert.equal(healthAfter(FULL, 660, 60, true), 600, 'once it is that low nothing holds');
  assert.equal(healthAfter(FULL, 300, 5000, true), 60, 'not even the last bar is an exception');
});

test('a boss of act III stands its ground until its card is played, and a Discard only moves its eye', () => {
  const run = last('iron-bear', { enemyHp: 900, discardsLeft: 2 });
  const spare = run.hand.filter((c) => c.id !== run.marked);
  const strong = { ...run, encounters: run.encounters.map((e) => ({ ...e, maxHp: 9, stages: 3 })), enemyHp: 9 };
  assert.equal(run.threat, 'maul');
  const left = playCards(strong, [spare[0].id]);
  assert.deepEqual([left.held, left.broke, left.acted], [true, false, 'maul']);
  const answered = playCards(strong, [strong.marked]);
  assert.deepEqual([answered.held, answered.broke, answered.run.threat], [false, true, 'maul'], 'it turns over into its own move');
  const thrown = discardCards(run, [run.marked]).run;
  assert.notEqual(thrown.marked, run.marked);
  assert.ok(thrown.hand.some((c) => c.id === thrown.marked) && standsGround(thrown));
  const before = { ...strong, encounters: strong.encounters.map((e) => ({ ...e, act: 1 })) };
  assert.ok(playCards(before, [spare[0].id]).broke, 'no earlier act does this');
  assert.ok(!standsGround({ ...run, threat: 'steal', marked: undefined }), 'nor a move that takes no card');
  const quiet = playCards({ ...strong, turnsLeft: 1, threat: null, marked: undefined }, [spare[0].id]);
  assert.ok(!quiet.held && quiet.broke, 'nothing holds against the last play');
});

test('an opponent that stood its ground gives itself nothing back on top', () => {
  const treant = last('blight-treant', { enemyHp: 9 });
  const run = { ...treant, encounters: treant.encounters.map((e) => ({ ...e, maxHp: 9, stages: 3, traits: ['mending'], resistance: treant.hand[0].element })) };
  const spare = run.hand.find((c) => c.element === run.hand[0].element && ![run.marked, run.markedToo].includes(c.id));
  const play = playCards(run, [(spare ?? run.hand.find((c) => ![run.marked, run.markedToo].includes(c.id))).id]);
  assert.deepEqual([play.held, play.healed], [true, 0]);
});

test('a normal enemy of act III holds only while its ability has a card to take', () => {
  const foe = ROSTER.find((e) => e.id === 'belfry-owl');
  const base = begin();
  const run = startFight({ ...base, encounters: base.encounters.map((e, i) => (i === 7 ? { ...e, ...foe, maxHp: 10, stages: 2 } : e)) }, 7);
  assert.equal(run.threat, 'hunt');
  assert.ok(playCards(run, [run.hand.find((c) => c.id !== run.marked).id]).held);
  assert.ok(playCards(run, [run.marked]).broke);
});

test('a boss of act III takes both cards it marked, and stands its ground until both are played', () => {
  const titan = last('stone-titan', { enemyHp: 900 });
  const two = titan.hand.filter((c) => c.id !== titan.marked && !c.treatment)[0];
  const run = { ...titan, threat: 'petrify', markedToo: two.id };
  const spare = run.hand.find((c) => ![run.marked, run.markedToo].includes(c.id));
  const turned = playCards(run, [spare.id]).run.hand.filter((c) => [run.marked, run.markedToo].includes(c.id));
  assert.deepEqual(turned.map((c) => c.treatment), ['fossil', 'fossil']);
  const marked = run.hand.filter((c) => [run.marked, run.markedToo].includes(c.id));
  assert.ok(standsGround(run, [marked[0]]), 'one of the two is not enough');
  assert.ok(!standsGround(run, marked));
});
