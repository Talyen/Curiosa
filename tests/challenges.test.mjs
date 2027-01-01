import test from 'node:test';
import assert from 'node:assert/strict';
import { enemyOf, enterFight, fightRulesOf, playCards, rulesOf, startFight } from '../src/game/run.ts';
import { threatRule } from '../src/game/threats.ts';
import { damageDealt, TRAITS } from '../src/game/traits.ts';
import { CHALLENGES } from '../src/game/challenges.ts';
import { applyEvent, hasChallenges, hasFinishedRun, newProfile } from '../src/game/progress.ts';
import { seeded, begin } from './run-fixtures.mjs';

test('Shifting Table swaps affinities after a play', () => {
  const shiftRun = begin({ challenge: 'shifting-table' });
  const eBefore = enemyOf(shiftRun);
  const afterShift = playCards({ ...shiftRun, enemyHp: 9999 }, [shiftRun.hand[0].id], seeded(14)).run;
  assert.equal(enemyOf(afterShift).weakness, eBefore.resistance);
  assert.equal(enemyOf(afterShift).resistance, eBefore.weakness);
});

test('All In gives every normal enemy two stages, lends the Mark, and pays nothing extra', () => {
  const plain = begin({ seed: 'STAKES' });
  const raised = begin({ seed: 'STAKES', challenge: 'all-in' });
  assert.ok(raised.relics.some((r) => r.id === 'wager-coin'));
  for (const [i, foe] of raised.encounters.entries()) {
    assert.deepEqual(foe.traits, plain.encounters[i].traits);
    if (!foe.isBoss) assert.equal(foe.stages, 2);
    assert.equal(foe.maxHp, plain.encounters[i].maxHp);
    assert.equal(foe.rewardGold, plain.encounters[i].rewardGold);
  }
});

test('a challenge replaces the selected deck and Omen even when started from an advanced setup', () => {
  const run = begin({ challenge: 'minimalist', deck: 'iron', omen: 6 });
  assert.equal(run.deck, 'vellum');
  assert.equal(run.omen, 0);
  assert.equal(rulesOf(run).priceBump, 0);
  assert.equal(run.encounters[1].stages ?? 1, 1, 'nor does it keep the Omen\'s stages');
});

test('arriving in Act III opens challenges before a fight ends', () => {
  const run = begin({ seed: 'ARRIVAL' });
  const arrive = (profile, index) => enterFight(startFight(run, index)).events.reduce((p, e) => applyEvent(p, e).profile, profile);
  const second = arrive(newProfile(), 3);
  assert.equal(hasChallenges(second), false);
  const third = arrive(second, 6);
  assert.equal(hasChallenges(third), true);
  assert.equal(hasFinishedRun(third), false);
});

test('the opening deal credits challenge holdings before the first Play', () => {
  const dealt = enterFight(begin({ challenge: 'all-in' })).events.reduce((p, e) => applyEvent(p, e).profile, newProfile());
  assert.equal(dealt.stats.runs, 1);
  assert.equal(dealt.stats.wins, 0);
});

test('Minimalist removes low cards and leaves two plays in every fight', () => {
  const mini = begin({ challenge: 'minimalist' });
  assert.equal(mini.template.length, 28);
  assert.ok(mini.template.every(c => c.rank >= 8));
  mini.encounters.forEach((_, i) => assert.equal(fightRulesOf(startFight(mini, i)).plays, 2));
});

test('Alchemist’s Gambit has room for the Mortar and nothing else', () => {
  const run = begin({ challenge: 'alchemists-gambit' });
  assert.deepEqual(run.relics.map((r) => r.id), ['alchemists-mortar']);
  assert.equal(rulesOf(run).maxCurios, 1);
});

test('each challenge opens one thing, and only winning it does', () => {
  for (const { id, deck, opens } of CHALLENGES) {
    const end = { type: 'run-won', deck, omen: 0 };
    const owned = (event) => { const { profile } = applyEvent(newProfile(), event); return [...profile.curios, ...profile.decks]; };
    assert.ok(owned({ ...end, challenge: id }).includes(opens), id);
    assert.ok(!owned(end).includes(opens), id);
    assert.ok(!owned({ ...end, type: 'run-lost', act: 3, bestDamage: 1, challenge: id }).includes(opens), id);
  }
});

test('two full hits always beat an Armored boss in Minimalist, and its rules say so', () => {
  const golems = Array.from({ length: 30 }, (_, i) => begin({ challenge: 'minimalist', seed: `ARMOR${i}` }))
    .flatMap((run) => run.encounters).filter((e) => e.traits.includes('armored'));
  assert.ok(golems.length > 0);
  for (const golem of golems) {
    assert.ok(damageDealt(golem, 1e9) * 2 >= golem.maxHp);
    assert.match(TRAITS.armored.rule(golem), /50%/);
    assert.match(threatRule('heat', golem), /That hit can take 60% of its health/);
  }
  const plain = begin({ seed: 'ARMOR0' }).encounters.map((e) => ({ ...e, traits: ['armored'] }))[2];
  assert.equal(damageDealt(plain, 1e9), Math.ceil(plain.maxHp * 0.4), 'other runs keep the usual cap');
});
