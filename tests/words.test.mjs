import assert from 'node:assert/strict';
import test from 'node:test';
import { wantedBy } from '../src/game/curioCards.ts';
import { RELIC_POOL } from '../src/game/data.ts';
import { mendAhead, startFight, startRun, enemyOf } from '../src/game/run.ts';
import { TRAIT_LIST } from '../src/game/traits.ts';
import { moveRule, THREAT_LIST } from '../src/game/threats.ts';

const card = (rank, element, more = {}) => ({ id: `${rank}-${element}`, uid: `${rank}-${element}`, rank, element, ...more });
const foe = { weakness: 'fire', resistance: 'frost' };
const curio = (id) => RELIC_POOL.find((r) => r.id === id);

test('a Curio points at the cards its rule names, and only those', () => {
  const hand = [card(13, 'fire'), card(3, 'frost'), card(9, 'nature', { treatment: 'chimera' }), card(12, 'arcane', { treatment: 'fossil' }), card(14, 'nature', { pin: 'iron' })];
  const points = (...ids) => wantedBy(ids.map(curio), ids[0], hand, foe);
  assert.deepEqual(points('ember-signet'), ['13-fire', '9-nature'], 'a Chimera is every element');
  assert.deepEqual(points('ward-breaker'), ['3-frost'], 'and never Resisted');
  assert.deepEqual(points('court-mirror'), ['13-fire'], 'a Fossil has no rank');
  assert.deepEqual(points('dragonscale-brooch'), ['14-nature']);
  assert.deepEqual(points('pincushion'), ['14-nature']);
  assert.deepEqual(points('mirror-frame', 'collectors-loupe'), ['3-frost'], 'a mirror is about its neighbor');
  assert.deepEqual(points('lone-wolf'), [], 'a rule about the whole hand points at nothing');
});

test('an opponent says what its move does, and leaves the amounts to the fight', () => {
  const enemy = { id: 'x', act: 2, isBoss: true, stages: 3, maxHp: 900, weakness: 'fire', resistance: 'frost', traits: [] };
  for (const { id } of THREAT_LIST) assert.doesNotMatch(moveRule(id, enemy), /\d%/, id);
  for (const trait of TRAIT_LIST) assert.doesNotMatch(trait.rule(enemy), /\d%/, trait.id);
});

test('the health the Treant would absorb shows once the chosen cards would feed it', () => {
  const fight = startFight(startRun({ deck: 'vellum', omen: 0, seed: 'WORDS' }), 2);
  const run = { ...fight, threat: null, rooted: undefined, encounters: fight.encounters.map((e, i) => (i === 2 ? { ...e, traits: ['mending'], resistance: 'nature', maxHp: 1000 } : e)) };
  assert.equal(enemyOf(run).resistance, 'nature');
  assert.equal(mendAhead(run), 0);
  assert.equal(mendAhead(run, [], [card(7, 'nature')]), 0.1);
  assert.equal(mendAhead(run, [], [card(7, 'fire')]), 0);
});
