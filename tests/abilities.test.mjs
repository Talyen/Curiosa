import assert from 'node:assert/strict';
import test from 'node:test';
import { RELIC_POOL } from '../src/game/data.ts';
import { BOSS_FAMILIES, ROSTER } from '../src/game/enemies.ts';
import { ailingIds, canLeave, discardCards, enemyOf, openShop, playCards, scoreCards, startFight, startRun } from '../src/game/run.ts';
import { abilityOf, THREAT_LIST, WEB_MAX } from '../src/game/threats.ts';
import { unlocked } from './run-fixtures.mjs';

/** Act I's second fight against this enemy, with far too much health to fall. */
const meet = (id, more = {}, traits = true) => {
  const run = startRun({ deck: 'vellum', omen: 0, traits, seed: 'ABILITY' });
  const foe = ROSTER.find((e) => e.id === id);
  return startFight({
    ...run, relics: RELIC_POOL.filter((r) => r.evaluate).slice(0, 3), ...more,
    encounters: run.encounters.map((e, i) => (i === 1 ? { ...e, ...foe, traits: [], stages: undefined, maxHp: 1e6 } : e)),
  }, 1);
};
/** Every card its own rank and of one element, so a test says which cards answer an enemy. */
const plain = (run, element = 'nature') => ({ ...run, hand: run.hand.map((c, i) => ({ ...c, element, rank: 2 + i, treatment: undefined })) });
const play = (run, ...ids) => playCards(run, ids);
const free = (run) => run.hand.find((c) => !run.ailing?.ids.includes(c.id) && c.id !== run.marked).id;

test('an ability belongs to one enemy, and its way out is always that enemy’s weakness', () => {
  for (const ability of THREAT_LIST.filter((t) => t.ability)) {
    const foe = ROSTER.find((e) => e.id === ability.by);
    assert.ok(foe, ability.by);
    if (ability.foil) assert.equal(ability.foil, foe.weakness);
    assert.equal(Boolean(ability.foil), Boolean(ability.undone));
  }
  assert.ok(BOSS_FAMILIES['forge-golem'].every((e) => abilityOf(e.id)));
});

test('an enemy with an ability has it before the first play, and none in a first run', () => {
  assert.equal(meet('molten-crawler').ailing.ids.length, 1);
  assert.equal(meet('iron-spider').ailing.ids.length, 2);
  assert.equal(meet('haunted-cage').ailing.kind, 'caged');
  assert.ok(meet('hook-hunter').hooked);
  assert.ok(meet('smoke-wraith').hushed);
  const first = meet('molten-crawler', {}, false);
  assert.equal(first.ailing, undefined);
  assert.equal(first.threat, null);
});

test('a burning card is ash if Held, safe if played, and Frost puts the fire out', () => {
  const run = plain(meet('molten-crawler'));
  const [burning] = run.ailing.ids;
  const uid = run.hand.find((c) => c.id === burning).uid;
  const held = play(run, free(run));
  assert.equal(held.acted, 'ignite');
  assert.ok([...held.run.hand, ...held.run.drawPile, ...held.run.discardPile].every((c) => c.uid !== uid), 'gone for the fight');
  assert.ok(held.run.template.some((c) => c.uid === uid), 'and still in the deck');
  assert.ok(play(run, burning).run.discardPile.some((c) => c.uid === uid));
  const cold = { ...run, hand: run.hand.map((c) => (c.id === free(run) ? { ...c, element: 'frost' } : c)) };
  const doused = play(cold, free(cold));
  assert.deepEqual([doused.foiled, doused.acted, doused.run.ailing], ['ignite', null, undefined]);
  assert.ok(doused.run.hand.some((c) => c.id === burning));
});

test('a caged card can be neither played nor discarded until Fire melts the lock', () => {
  const run = plain(meet('haunted-cage'));
  const [caged] = run.ailing.ids;
  assert.equal(play(run, caged), null);
  assert.equal(discardCards(run, [caged]).run, run);
  const next = play(run, free(run)).run;
  assert.deepEqual(next.ailing.ids, [caged, run.marked], 'the marked card goes the same way');
  const dodged = play(run, run.marked).run;
  assert.deepEqual(dodged.ailing.ids, [caged], 'unless it is played');
  const hot = { ...next, hand: next.hand.map((c) => (c.id === free(next) ? { ...c, element: 'fire' } : c)) };
  const melted = play(hot, free(hot));
  assert.deepEqual([melted.foiled, melted.run.ailing], ['cage', undefined]);
});

test('there is always a hand to play around the cages', () => {
  let run = { ...meet('haunted-cage'), turnsLeft: 12 };
  while (run.turnsLeft > 1) {
    run = plain(run);
    run = play(run, free(run)).run;
    assert.ok(run.hand.length - ailingIds(run, 'caged').length >= 4);
  }
});

test('a web leaves whole or not at all, grows, and is snapped by Frost', () => {
  let run = plain(meet('iron-spider'));
  const [a, b] = run.ailing.ids;
  assert.equal(play(run, a), null);
  assert.equal(discardCards(run, [a]).run, run);
  assert.ok(play(run, a, b));
  assert.equal(discardCards(run, [a, b]).run.ailing && ailingIds(discardCards(run, [a, b]).run, 'webbed').length, 0);
  assert.equal(play(run, a, b).run.ailing.ids.length, 2, 'it spins another');
  run = { ...run, turnsLeft: 12 };
  for (let i = 0; i < 5; i++) run = plain(play(run, free(run)).run);
  assert.equal(run.ailing.ids.length, WEB_MAX);
  assert.ok(canLeave(run, run.ailing.ids));
  const cold = { ...run, hand: run.hand.map((c) => (c.id === free(run) ? { ...c, element: 'frost' } : c)) };
  assert.equal(play(cold, free(cold)).foiled, 'web');
});

test('a branded card is Fire for the fight, and only the fight', () => {
  const run = plain(meet('brander'));
  const { marked } = run;
  const next = play(run, free(run)).run;
  const card = next.hand.find((c) => c.id === marked);
  assert.equal(card.element, 'fire');
  assert.notEqual(next.template.find((c) => c.uid === card.uid).element, undefined);
  assert.deepEqual(next.template, run.template);
  assert.notEqual(play(run, marked).run.discardPile.at(-1).element, 'fire', 'played in time, it keeps its own');
});

test('a hooked Curio is dragged off in two plays unless Nature breaks the chain', () => {
  const run = plain(meet('hook-hunter'), 'arcane');
  const { id } = run.hooked;
  const one = play(run, free(run)).run;
  assert.deepEqual([one.hooked, one.hushed], [{ id, left: 1 }, undefined]);
  const two = play(plain(one, 'arcane'), one.hand[0].id).run;
  assert.deepEqual([two.hooked.left, two.hushed, two.threat], [0, id, null]);
  const three = play({ ...two, turnsLeft: 3 }, two.hand[0].id).run;
  assert.equal(three.hushed, id, 'it stays gone');
  const won = openShop({ ...three, enemyHp: 0 }, unlocked).run;
  assert.ok(won.relics.some((r) => r.id === id) && !won.hushed && !won.hooked, 'and comes back after the fight');
  const freed = play(plain(run, 'nature'), run.hand[0].id);
  assert.deepEqual([freed.foiled, freed.run.hooked], ['hook', undefined]);
});

test('smoke drifts along the shelf, and leaves a lone Curio every other play', () => {
  let run = meet('smoke-wraith');
  const seen = [];
  for (let i = 0; i < 4; i++) {
    seen.push(run.relics.findIndex((r) => r.id === run.hushed));
    run = play({ ...run, turnsLeft: 4 }, run.hand[0].id).run;
  }
  assert.deepEqual(seen, [0, 1, 2, 0]);
  let lone = meet('smoke-wraith', { relics: RELIC_POOL.filter((r) => r.evaluate).slice(0, 1) });
  const silent = [];
  for (let i = 0; i < 4; i++) {
    silent.push(Boolean(lone.hushed));
    lone = play({ ...lone, turnsLeft: 4 }, lone.hand[0].id).run;
  }
  assert.deepEqual(silent, [true, false, true, false]);
});

test('breaking a stage frees everything', () => {
  for (const id of ['molten-crawler', 'haunted-cage', 'iron-spider']) {
    let run = plain(meet(id));
    const encounters = run.encounters.map((e, i) => (i === 1 ? { ...e, maxHp: 1000, stages: 2 } : e));
    run = { ...run, encounters, enemyHp: 501 };
    const broke = play(run, free(run));
    assert.ok(broke.broke && broke.acted === null && broke.run.ailing === undefined, id);
  }
});

test('a run never opens against an enemy that needs a Curio, and abilities replace a trait', () => {
  for (let i = 0; i < 120; i++) {
    const run = startRun({ deck: 'vellum', omen: 0, traits: true, seed: `OPEN${i}` });
    assert.ok(!abilityOf(run.encounters[0].id)?.onCurios);
    for (const e of run.encounters) if (!e.isBoss && abilityOf(e.id)) assert.equal(e.traits.length, 0);
  }
});

test('with nothing to take, an enemy that wants Curios leaves the player be', () => {
  for (const id of ['hook-hunter', 'smoke-wraith']) {
    const run = meet(id, { relics: [] });
    assert.equal(run.threat, null);
    assert.ok(scoreCards(run, [run.hand[0]]) && enemyOf(run).id === id);
  }
});
