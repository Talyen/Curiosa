import { unlocked } from './run-fixtures.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { STARTING_CURIOS } from '../src/game/progress.ts';
import { ENEMY_POOLS } from '../src/game/enemies.ts';
import { RELIC_POOL } from '../src/game/data.ts';
import { discardCards, enemyOf, fightRulesOf, openShop, playCards, scoreCards, startFight, startRun } from '../src/game/run.ts';
import { fitStages, phaseBounds, phaseIndexOf, stageFloor, stageMarks, stageTop, THREAT_LIST, THREATS } from '../src/game/threats.ts';

const begin = (extra = {}) => startRun({ deck: 'vellum', omen: 0, curios: STARTING_CURIOS, traits: true, seed: 'THREATEN', ...extra });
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

test('stage limits and threat eligibility hold across the campaign', () => {
  for (const deck of ['vellum', 'iron']) {
    for (let i = 0; i < 3; i++) {
      const run = begin({ deck, omen: 6, seed: `STAGE${i}` });
      run.encounters.forEach((_, at) => {
        const fight = startFight(run, at);
        assert.ok((enemyOf(fight).stages ?? 1) < fightRulesOf(fight).plays);
        assert.ok(!(enemyOf(fight).traits.includes('armored') && enemyOf(fight).stages > 1), 'Armored is limit enough');
        assert.equal(Boolean(fight.threat), enemyOf(fight).tier !== 'normal' || enemyOf(fight).act >= 2);
        assert.ok(enemyOf(fight).isBoss || !THREATS[fight.threat]?.boss, 'only a boss mends or hushes');
      });
    }
  }
});

test('a hand stops at the end of a phase, calls off the threat, grants +1 Play and +1 Discard on bosses, and changes resistance', () => {
  const run = boss({ enemyHp: 501, threat: 'steal' });
  const before = enemyOf(run);
  const play = playCards(run, one(run));
  assert.ok(play.broke && !play.isLethal && play.acted === null);
  assert.equal(play.run.enemyHp, 500);
  assert.equal(play.run.gold, 9);
  assert.equal(play.run.turnsLeft, 4, 'breaking a boss phase grants +1 Play');
  assert.equal(play.run.discardsLeft, 3, 'breaking a boss phase grants +1 Discard');
  const clutch = playCards(boss({ enemyHp: 501, turnsLeft: 1, threat: 'steal' }), one(run));
  assert.equal(clutch.run.phase, 'playing', 'breaking a boss phase on the last play keeps the fight going');
  assert.equal(clutch.run.turnsLeft, 1);
  const key = RELIC_POOL.find((r) => r.id === 'clockwork-key');
  const keyed = playCards(boss({ enemyHp: 501, discardsLeft: 0, relics: [key] }), one(run));
  assert.equal(keyed.run.discardsLeft, 0, 'Clockwork Key keeps discards at 0 on phase break');
  const after = enemyOf(play.run);
  assert.equal(after.weakness, before.weakness);
  assert.ok(![before.weakness, before.resistance].includes(after.resistance));
  assert.ok(playCards({ ...run, enemyHp: 1 }, one(run)).isLethal);
});

test('each threat is carried out after a hand that breaks nothing', () => {
  const after = (threat, more = {}) => playCards(boss({ threat, ...more }), one(boss(more)));
  assert.equal(after('steal').run.gold, 7);
  assert.equal(after('sap').run.discardsLeft, 1);
  assert.equal(after('sap', { discardsLeft: 0 }).acted, null);
  const mended = after('mend', { enemyHp: 800 });
  assert.equal(mended.run.enemyHp, mended.hpAfter + 100);
  assert.equal(after('mend', { enemyHp: 499 }).run.enemyHp, 500, 'never past a broken stage');

  const braced = after('brace').run;
  const plain = scoreCards({ ...braced, braced: false }, [braced.hand[0]]).finalDamage;
  assert.equal(scoreCards(braced, [braced.hand[0]]).finalDamage, Math.round(plain * 0.75));
  assert.equal(playCards({ ...braced, threat: 'steal' }, one(braced)).run.braced, false);

  const purse = RELIC_POOL.find((r) => r.id === 'gilded-coinpurse');
  const hushed = after('hush', { relics: [purse] }).run;
  assert.equal(hushed.hushed, purse.id);
  assert.equal(scoreCards(hushed, [hushed.hand[0]]).relicTriggers.length, 0);
});

test('the Stone Titan opens with its own move, and makes a held card a Fossil for the run', () => {
  const base = begin();
  const titan = ENEMY_POOLS.boss.find((e) => e.id === 'stone-titan');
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

test('a normal opponent threatens from act III, and only once', () => {
  assert.equal(startFight(begin(), 3).threat, null, 'act II normals stay clean');
  const run = startFight(begin(), 6);
  assert.ok(run.threat);
  assert.equal(startFight(begin({ traits: false }), 6).threat, null, 'a first run is left alone');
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
  const { threat: _t, marked: _m, braced: _b, hushed: _h, ...old } = run;
  const encounters = old.encounters.map(({ stages: _s, ...e }) => e);
  const next = playCards({ ...old, encounters }, one(run));
  assert.equal(next.broke, false);
  assert.equal(next.acted, null);
});

test('a winning play cannot collect a silenced Die or grow a silenced Egg', () => {
  const relics = RELIC_POOL.filter(r => ['minting-die', 'gilded-egg'].includes(r.id));
  const collect = hushed => {
    const run = boss({ relics, hushed, enemyHp: 1 });
    const shop = openShop(playCards(run, one(run)).run, unlocked);
    return [shop.bounty.mintingBonus, shop.run.runStats.eggBonus ?? 0];
  };
  assert.deepEqual(collect(), [2, 3]);
  assert.deepEqual(collect('minting-die'), [0, 3]);
  assert.deepEqual(collect('gilded-egg'), [2, 0]);
});
