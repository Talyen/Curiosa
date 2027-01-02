import assert from 'node:assert/strict';
import test from 'node:test';
import { RELIC_POOL } from '../src/game/data.ts';
import { BOSS_FAMILIES, ROSTER } from '../src/game/enemies.ts';
import { ailingIds, aimedAt, applyFromSatchel, canLeave, discardCards, enemyOf, openShop, openLock, playCards, scoreCards, startFight, startRun, stillPicked, turningAhead } from '../src/game/run.ts';
import { abilityOf, THREAT_LIST, WEB_MAX } from '../src/game/threats.ts';
import { loadRun, saveRun } from '../src/storage.ts';
import { unlocked } from './run-fixtures.mjs';

/** Act I's second fight against this enemy, with far too much health to fall. */
const meet = (id, more = {}) => {
  const run = startRun({ deck: 'vellum', omen: 0, seed: 'ABILITY' });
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
    if (!['duel', 'stoke', 'call', 'offer', 'blades', 'bite'].includes(ability.id)) assert.equal(Boolean(ability.foil), Boolean(ability.undone));
  }
  for (const boss of ['forge-golem', 'frostwarden', 'blight-treant', 'blood-countess', 'iron-bear', 'seraph', 'stone-titan']) assert.ok(BOSS_FAMILIES[boss].every((e) => abilityOf(e.id)), boss);
});

test('an enemy with an ability has it before the first play, in a first run too', () => {
  assert.equal(meet('molten-crawler').ailing.ids.length, 1);
  assert.equal(meet('iron-spider').ailing.ids.length, 2);
  assert.equal(meet('haunted-cage').ailing.kind, 'caged');
  assert.ok(meet('hook-hunter').hooked);
  assert.ok(meet('smoke-wraith').hushed);
  const first = meet('molten-crawler', {}, false);
  assert.equal(first.ailing.ids.length, 1);
  assert.equal(first.threat, 'ignite');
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

test('a web drags off whatever is left behind, grows, and is snapped by Frost', () => {
  let run = plain(meet('iron-spider'));
  const [a, b] = run.ailing.ids;
  const lone = play(run, a);
  assert.ok(lone.acted === 'web' && lone.run.discardPile.some((c) => c.id === b));
  assert.equal(ailingIds(lone.run, 'webbed').length, 2, 'it starts again with two');
  const thrown = discardCards(run, [a]).run;
  assert.ok(thrown.discardPile.some((c) => c.id === b) && !ailingIds(thrown, 'webbed').length);
  assert.ok(!ailingIds(discardCards(run, [a, b]).run, 'webbed').length);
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
  for (const id of ['molten-crawler', 'haunted-cage', 'iron-spider', 'icicle-lurker', 'frost-jelly']) {
    let run = plain(meet(id));
    const encounters = run.encounters.map((e, i) => (i === 1 ? { ...e, maxHp: 1000, stages: 2 } : e));
    run = { ...run, encounters, enemyHp: 501 };
    const broke = play(run, free(run));
    assert.ok(broke.broke && broke.acted === null && broke.run.ailing === undefined, id);
  }
});

test('a run never opens against an enemy that needs a Curio', () => {
  for (let i = 0; i < 120; i++) {
    const run = startRun({ deck: 'vellum', omen: 0, seed: `OPEN${i}` });
    assert.ok(!abilityOf(run.encounters[0].id)?.onCurios);
  }
});

test('with nothing to take, an enemy that wants Curios leaves the player be', () => {
  for (const id of ['hook-hunter', 'smoke-wraith']) {
    const run = meet(id, { relics: [] });
    assert.equal(run.threat, null);
    assert.ok(scoreCards(run, [run.hand[0]]) && enemyOf(run).id === id);
  }
});

const ranks = (run) => run.hand.map((c) => c.rank);
const byId = (run, id) => run.hand.find((c) => c.id === id);

test('ice holds the outer cards, creeps inward, always leaves four free, and only Fire thaws it', () => {
  const run = plain(meet('icicle-lurker'));
  const [left, right] = run.ailing.ids;
  assert.equal(play(run, left), null);
  assert.equal(discardCards(run, [right]).run, run);
  const laid = { ...run, hand: [byId(run, left), ...run.hand.filter((c) => !run.ailing.ids.includes(c.id)), byId(run, right)] };
  const next = play(laid, laid.hand[3].id).run;
  assert.deepEqual(next.ailing.ids, [left, right, laid.hand[1].id, laid.hand[6].id], 'the next cards in, and none has thawed');
  assert.equal(play(next, left), null);
  assert.equal(play(next, free(next)).run.ailing.ids.length, 4, 'four cards stay free');
  const hot = { ...laid, hand: laid.hand.map((c, i) => (i === 3 ? { ...c, element: 'fire' } : c)) };
  const thawed = play(hot, hot.hand[3].id);
  assert.deepEqual([thawed.foiled, thawed.run.ailing], ['ice', undefined]);
});

test('the Cave Stalker resists what hit it most, and never resists its own weakness', () => {
  const run = plain(meet('cave-stalker'), 'fire');
  const red = play(run, run.hand[0].id);
  assert.deepEqual([red.acted, enemyOf(red.run).resistance, enemyOf(red.run).weakness], ['camouflage', 'fire', 'arcane']);
  const again = play(plain(red.run, 'fire'), red.run.hand[0].id);
  assert.equal(again.acted, null, 'the same color changes nothing');
  const own = enemyOf(play(plain(run, 'arcane'), run.hand[0].id).run);
  assert.deepEqual([own.resistance, own.weakness], ['arcane', 'nature']);
});

test('the Duelist cuts the marked card unless a higher one than his scores', () => {
  const run = { ...plain(meet('frozen-duelist')), duel: 6 };
  const marked = run.hand.at(-1).id;
  const set = { ...run, marked };
  const low = play(set, set.hand[0].id);
  assert.ok(low.acted === 'duel' && !byId(low.run, marked) && low.run.discardPile.some((c) => c.id === marked));
  const high = play(set, set.hand.find((c) => c.rank === 7).id);
  assert.deepEqual([high.foiled, high.acted, Boolean(byId(high.run, marked))], ['duel', null, true]);
  assert.ok(play(set, set.hand.find((c) => c.rank === 6).id).acted === 'duel', 'a tie is not enough');
  assert.ok(ranks(high.run).length && high.run.duel >= 6 && high.run.duel <= 12);
});

test('tangled cards can be played but not discarded, until Nature scores', () => {
  const run = plain(meet('frost-jelly'), 'arcane');
  const [a, b, c] = run.ailing.ids;
  assert.equal(discardCards(run, [a]).run, run);
  assert.notEqual(discardCards(run, [free(run)]).run, run);
  const one = play(run, a);
  assert.ok(one && byId(one.run, b) && byId(one.run, c), 'the others stay');
  assert.equal(one.run.ailing.ids.length, 3, 'and it reaches for another');
  const green = dyed(run, a, 'nature');
  const freed = play(green, a);
  assert.deepEqual([freed.foiled, freed.run.ailing], ['tangle', undefined]);
});

test('the moth wraps the marked card, and it hatches into two Frost copies for the fight', () => {
  const run = { ...plain(meet('frost-moth')), turnsLeft: 9 };
  const { marked } = run;
  const { uid, rank } = byId(run, marked);
  const spun = play(run, free(run)).run;
  assert.deepEqual(ailingIds(spun, 'cocooned'), [marked]);
  assert.equal(play(spun, marked), null);
  assert.equal(discardCards(spun, [marked]).run, spun);
  const out = play(spun, spun.marked).run;
  const pair = out.hand.filter((c) => c.uid === uid);
  assert.deepEqual(pair.map((c) => [c.rank, c.element]), [[rank, 'frost'], [rank, 'frost']]);
  assert.notEqual(pair[0].id, pair[1].id);
  assert.deepEqual(out.template, run.template);
  assert.ok(!ailingIds(play(run, marked).run, 'cocooned').length, 'played, it gets away');
});

test('the Blizzard leaves nothing that was Held, and the hand is full again', () => {
  const run = plain(meet('blizzard'));
  const next = play(run, run.hand[0].id);
  assert.equal(next.acted, 'gale');
  assert.ok(run.hand.every((c) => !byId(next.run, c.id)));
  assert.equal(next.run.hand.length, run.hand.length);
});

/** A fight where the marked card has just been branded, with its deck card set as given. */
const branded = (spec) => {
  const start = plain(meet('brander'));
  const { uid } = start.hand.find((c) => c.id === start.marked);
  const run = {
    ...start,
    hand: start.hand.map((c) => (c.uid === uid ? { ...c, ...spec } : c)),
    template: start.template.map((c) => (c.uid === uid ? { ...c, treatment: undefined, ...spec } : c)),
  };
  return { run: play(run, free(run)).run, id: start.marked, uid };
};
const use = (run, reagent, ...ids) => applyFromSatchel({ ...run, satchel: [reagent] }, 0, ids).run;

test('Salts dye a branded card even back to the element it has in the deck', () => {
  const { run, id, uid } = branded({ element: 'frost' });
  assert.equal(byId(run, id).element, 'fire');
  const salted = use(run, 'rime-salts', id);
  assert.deepEqual([salted.satchel.length, byId(salted, id).element], [0, 'frost']);
  assert.equal(salted.template.find((c) => c.uid === uid).element, 'frost');
  assert.deepEqual(ailingIds(salted, 'branded'), [], 'it no longer reads as Branded');
});

test('another reagent leaves a branded card Fire, even one that Salts had fixed', () => {
  const { run, id, uid } = branded({ element: 'frost', infused: true });
  const pinned = use(run, 'iron-pin', id);
  assert.deepEqual([byId(pinned, id).element, byId(pinned, id).pin], ['fire', 'iron']);
  assert.deepEqual(ailingIds(pinned, 'branded'), [id]);
  assert.equal(pinned.template.find((c) => c.uid === uid).element, 'frost');
});

test('burning a card out of a web lets go of what is left', () => {
  const run = plain(meet('iron-spider'));
  const [a, b] = run.ailing.ids;
  const burned = use(run, 'brimstone', a);
  assert.equal(burned.ailing, undefined);
  assert.ok(play(burned, b));
});

test('Ace Up the Sleeve beats the Duelist with a low card, unless it is silenced', () => {
  const sleeve = RELIC_POOL.filter((r) => r.id === 'gamblers-sleeve');
  const run = { ...plain(meet('frozen-duelist', { relics: sleeve })), duel: 12 };
  const low = run.hand[0].id;
  const set = { ...run, marked: run.hand.at(-1).id };
  assert.equal(play(set, low).foiled, 'duel');
  assert.equal(play({ ...set, hushed: 'gamblers-sleeve' }, low).acted, 'duel');
});

test('an enemy with an ability has two stages from Act II and one before', () => {
  let later = 0;
  for (let i = 0; i < 40; i++) {
    const { encounters } = startRun({ deck: 'vellum', omen: 0, seed: `STAGES${i}` });
    encounters.forEach((enemy, place) => {
      if (enemy.isBoss) return;
      const able = Boolean(abilityOf(enemy.id)) && place >= 3;
      const second = Boolean(enemy.second) && place >= 3;
      if (able) later++;
      assert.equal(enemy.stages ?? 1, able || second ? 2 : 1, `${enemy.id} at ${place}`);
      assert.deepEqual(enemy.traits, []);
    });
  }
  assert.ok(later > 0);
});

const fire = (run, id) => ({ ...run, hand: run.hand.map((c) => (c.id === id ? { ...c, element: 'fire' } : c)) });

test('mushrooms turn the next Held card to their own rank, until Fire burns them off', () => {
  const run = plain(meet('spore-cap'));
  const sick = run.hand[3];
  const set = { ...run, threat: 'spores', ailing: { kind: 'spored', ids: [sick.id] } };
  const said = turningAhead(set, set.hand.slice(1));
  assert.deepEqual([...said], [[set.hand[4].id, { rank: sick.rank }]], 'and it is shown first');
  const next = play(set, set.hand[0].id);
  assert.deepEqual(next.run.ailing.ids, [sick.id, set.hand[4].id]);
  assert.deepEqual([byId(next.run, sick.id).rank, byId(next.run, set.hand[4].id).rank], [sick.rank, sick.rank]);
  assert.deepEqual(next.run.template, run.template);
  const past = play(set, set.hand[4].id).run;
  assert.equal(byId(past, set.hand[5].id).rank, sick.rank, 'playing the next card passes it on to the one after');
  const hot = fire(set, set.hand[0].id);
  const burned = play(hot, hot.hand[0].id);
  assert.deepEqual([burned.foiled, burned.run.ailing], ['spores', undefined]);
});

test('the heron takes the marked card only when something else is discarded', () => {
  const run = plain(meet('blight-heron'));
  const watched = play(run, free(run)).run;
  const mark = watched.marked;
  assert.ok(byId(watched, mark));
  const other = watched.hand.find((c) => c.id !== mark).id;
  const struck = discardCards(watched, [other]).run;
  assert.ok(!byId(struck, mark) && struck.hand.length === watched.hand.length - 1);
  assert.ok(byId(struck, struck.marked), 'it watches another');
  const given = discardCards(watched, [mark]).run;
  assert.equal(given.hand.length, watched.hand.length);
  assert.ok(byId(play(watched, other).run, mark), 'a play does not set it off');
});

test('the Sentinel regrows until Fire, and then burns without ending a stage', () => {
  const run = { ...plain(meet('wicker-sentinel')), enemyHp: 5e5 };
  const grown = play(run, run.hand[0].id);
  assert.ok(grown.acted === 'regrow' && grown.run.enemyHp > 5e5);
  const hot = fire(run, run.hand[0].id);
  const lit = play(hot, hot.hand[0].id);
  assert.deepEqual([lit.foiled, lit.run.alight, lit.run.threat], ['regrow', true, 'smolder']);
  const burned = play(lit.run, lit.run.hand[0].id);
  assert.ok(burned.acted === 'smolder' && burned.healed < 0 && burned.run.enemyHp < lit.run.enemyHp - 7e4);
  const low = play({ ...lit.run, enemyHp: 5000 }, lit.run.hand[0].id);
  assert.equal(low.run.enemyHp, 1);
});

test('the toad swallows up to three cards and Frost brings them all back', () => {
  let run = plain(meet('mire-toad'));
  run = { ...run, turnsLeft: 9 };
  const eaten = [];
  for (let i = 0; i < 4; i++) {
    if (run.marked) eaten.push(run.marked);
    run = plain(play(run, run.hand.find((c) => c.id !== run.marked).id).run);
  }
  assert.equal(run.swallowed.length, 3);
  assert.deepEqual([run.threat, run.marked], ['gulp', undefined], 'full, and still answering to Frost');
  const cold = plain(run, 'frost');
  const spat = play(cold, cold.hand[0].id);
  assert.equal(spat.foiled, 'gulp');
  assert.equal(spat.run.swallowed, undefined);
  assert.equal(spat.run.hand.length, 11);
  assert.ok(eaten.every((id) => byId(spat.run, id)));
});

test('a gnawed card has no element for the fight, and a reagent can dye it again', () => {
  const run = plain(meet('blight-beetle'), 'arcane');
  const gray = { ...run, hand: run.hand.map((c, i) => ({ ...c, pale: i === 0 })) };
  const five = gray.hand.slice(0, 5);
  const ranks = [2, 4, 6, 8, 10];
  const set = { ...gray, hand: gray.hand.map((c, i) => (i < 5 ? { ...c, rank: ranks[i] } : c)) };
  assert.equal(scoreCards(set, set.hand.slice(0, 5)).patternKey, 'high_card', 'a Flush needs all five');
  assert.equal(scoreCards(set, [set.hand[0]]).hitWeakness, false);
  const salted = applyFromSatchel({ ...gray, satchel: ['ember-salts'] }, 0, [five[0].id]).run;
  assert.ok(!byId(salted, five[0].id).pale && byId(salted, five[0].id).element === 'fire');
  const split = applyFromSatchel({ ...gray, satchel: ['quicksilver'] }, 0, [five[0].id]).run;
  const copy = split.drawPile.find((c) => c.uid === split.template.at(-1).uid);
  assert.ok(copy.pale && !split.template.at(-1).pale, 'a copy is as gray as its original, for this fight');
  const next = play({ ...run, marked: run.hand[3].id, threat: 'gnaw' }, run.hand[0].id).run;
  assert.ok(byId(next, run.hand[3].id).pale && !next.template.some((c) => c.pale));
});

test('an enemy quiet before the last play speaks up when Wind-Up Tree wins one back', () => {
  const key = RELIC_POOL.find((r) => r.id === 'clockwork-key');
  const last = { ...plain(meet('molten-crawler', { relics: [key] })), turnsLeft: 1, threat: null, discardsLeft: 2 };
  const second = discardCards(last, [free(last)]).run;
  assert.deepEqual([second.turnsLeft, second.threat], [1, null], 'still the last play');
  const won = discardCards(second, [free(second)]).run;
  assert.deepEqual([won.turnsLeft, won.threat], [2, 'ignite']);
  const [burning] = won.ailing.ids;
  assert.ok(!play(won, free(won)).run.hand.some((c) => c.id === burning), 'and does what it says');
});

test('the ferryman takes the marked cards that are Held, and brings them back on top of a full hand', () => {
  const run = { ...plain(meet('fen-ferryman')), turnsLeft: 9 };
  const [a, b] = run.boarding;
  assert.deepEqual([run.threat, run.boarding.length, aimedAt(run)], ['ferry', 2, [a, b]]);
  const other = run.hand.find((c) => !run.boarding.includes(c.id)).id;
  const out = play(run, other);
  assert.deepEqual([out.acted, out.run.aboard.map((c) => c.id).sort((x, y) => x.localeCompare(y)), out.run.threat], ['ferry', [a, b].sort((x, y) => x.localeCompare(y)), 'moor']);
  assert.ok(!byId(out.run, a) && out.run.hand.length === run.hand.length - 2, 'and their places stay empty');
  assert.equal(discardCards(out.run, [out.run.hand[0].id]).run.hand.length, run.hand.length - 2);
  const back = play(out.run, out.run.hand[0].id);
  assert.deepEqual([back.acted, back.run.aboard, back.run.hand.length], ['moor', undefined, run.hand.length + 2]);
  assert.ok(byId(back.run, a) && byId(back.run, b) && back.run.threat === 'ferry');
  const one = play(run, a).run;
  assert.deepEqual(one.aboard.map((c) => c.id), [b], 'playing one leaves the other to go alone');
  const none = play(run, a, b);
  assert.deepEqual([none.run.aboard, none.run.threat], [undefined, 'ferry']);
});

test('a staggered ferryman gives back who he has, and nobody is lost between fights', () => {
  let run = { ...plain(meet('fen-ferryman')), turnsLeft: 9 };
  run = play(run, run.hand.find((c) => !run.boarding.includes(c.id)).id).run;
  const [a] = run.aboard;
  const encounters = run.encounters.map((e, i) => (i === 1 ? { ...e, maxHp: 1000, stages: 2 } : e));
  const broke = play({ ...run, encounters, enemyHp: 501 }, run.hand[0].id);
  assert.ok(broke.broke && !broke.run.aboard && byId(broke.run, a.id));
  const won = play({ ...run, enemyHp: 1 }, run.hand[0].id).run;
  assert.ok(openShop(won, unlocked).run.template.some((c) => c.uid === a.uid));
});

const dyed = (run, id, element) => ({ ...run, hand: run.hand.map((c) => (c.id === id ? { ...c, element } : c)) });

test('the serpent bites off the marked card unless its Weakness scores, and changes that after each play', () => {
  let run = { ...plain(meet('blood-serpent')), turnsLeft: 12 };
  assert.equal(enemyOf(run).weakness, 'frost', 'it arrives in its own skin');
  for (let i = 0; i < 8; i++) {
    const was = enemyOf(run).weakness;
    const now = enemyOf(play(run, run.hand[0].id).run);
    assert.ok(now.weakness !== was && now.weakness !== now.resistance);
    run = { ...run, encounters: run.encounters.map((e, at) => (at === 1 ? { ...e, weakness: now.weakness } : e)) };
  }
  const set = { ...plain(meet('blood-serpent')), turnsLeft: 9 };
  const { uid } = byId(set, set.marked);
  const bitten = play(set, free(set));
  assert.equal(bitten.acted, 'bite');
  assert.ok([...bitten.run.hand, ...bitten.run.drawPile, ...bitten.run.discardPile].every((c) => c.uid !== uid), 'gone for the fight');
  assert.ok(bitten.run.template.some((c) => c.uid === uid), 'and still in the deck');
  const cold = dyed(set, free(set), 'frost');
  const driven = play(cold, free(cold));
  assert.deepEqual([driven.foiled, driven.acted, Boolean(byId(driven.run, set.marked))], ['bite', null, true]);
  assert.notEqual(enemyOf(driven.run).weakness, 'frost', 'it changes its skin all the same');
});

test('the angel comes closer with each discard, and takes every Face card on the third', () => {
  const run = { ...plain(meet('stone-angel')), discardsLeft: 5 };
  const court = { ...run, hand: run.hand.map((c, i) => ({ ...c, rank: i < 3 ? 11 + i : 2 + i })) };
  const [one, two, three] = court.hand.slice(5).map((c) => c.id);
  const nobles = court.hand.slice(0, 3).map((c) => c.id);
  const near = discardCards(discardCards(court, [one]).run, [two]).run;
  assert.equal(near.steps, 2);
  assert.deepEqual([aimedAt(court).length, aimedAt(near).filter((id) => nobles.includes(id)).length], [0, 3], 'one step away it reaches for them');
  assert.deepEqual(aimedAt({ ...near, discardsLeft: 0 }), [], 'with no Discard left it can come no closer');
  assert.ok(nobles.every((id) => near.hand.some((c) => c.id === id)));
  assert.equal(play(near, two === near.hand[0].id ? near.hand[1].id : near.hand[0].id).run.steps, 2, 'a play neither helps nor hurts');
  const taken = discardCards(near, [three]).run;
  assert.ok(nobles.every((id) => !taken.hand.some((c) => c.id === id)));
  assert.equal(taken.steps, undefined, 'and it starts again');
});

test('a wed card is discarded if its partner leaves alone, by play or by discard', () => {
  const run = plain(meet('ghost-bride'));
  const [a, b] = run.ailing.ids;
  const lone = play(run, a);
  assert.equal(lone.acted, 'wed');
  assert.ok(lone.run.discardPile.some((c) => c.id === b));
  const couple = lone.run.ailing.ids.map((id) => byId(lone.run, id).rank);
  assert.deepEqual(couple.sort((x, y) => x - y), [Math.min(...ranks(lone.run)), Math.max(...ranks(lone.run))], 'the highest and the lowest');
  assert.equal(lone.run.ailing.ids.length, 2, 'and two more are wed');
  assert.ok(!discardCards(run, [a]).run.hand.some((c) => c.id === b));
  const both = play(run, a, b);
  assert.equal(both.acted, null);
  assert.ok(both.run.discardPile.some((c) => c.id === b));
  const neither = play(run, free(run)).run;
  assert.deepEqual(neither.ailing.ids, [a, b], 'they stay married');
});

test('the moth sits on one Curio until Fire draws it to the next', () => {
  const run = plain(meet('death-moth'));
  const sat = run.hushed;
  assert.ok(sat);
  const still = play(run, run.hand[0].id);
  assert.deepEqual([still.run.hushed, still.acted], [sat, null]);
  const lit = play(dyed(run, run.hand[0].id, 'fire'), run.hand[0].id);
  const at = run.relics.findIndex((r) => r.id === sat);
  assert.deepEqual([lit.run.hushed, lit.acted], [run.relics[(at + 1) % 3].id, 'snuff']);
  const lone = plain(meet('death-moth', { relics: run.relics.slice(0, 1) }));
  const dark = play(dyed(lone, lone.hand[0].id, 'fire'), lone.hand[0].id).run;
  assert.equal(dark.hushed, undefined, 'a lone Curio is free for a play');
  assert.equal(play(plain(dark), dark.hand[0].id).run.hushed, run.relics[0].id);
});

test('the knight gets back up once, unless Arcane is in the hand that fells it', () => {
  const run = { ...plain(meet('tomb-knight')), enemyHp: 1 };
  assert.equal(run.threat, 'rise');
  const up = play(run, run.hand[0].id);
  assert.deepEqual([up.isLethal, up.broke, up.acted, up.run.enemyHp], [false, false, 'rise', 25e4]);
  assert.equal(up.run.threat, null);
  assert.ok(play({ ...up.run, enemyHp: 1 }, up.run.hand[0].id).isLethal);
  assert.ok(play(dyed(run, run.hand[0].id, 'arcane'), run.hand[0].id).isLethal);
  const last = { ...run, turnsLeft: 1 };
  assert.equal(play(last, last.hand[0].id).run.phase, 'defeat', 'and there may be no play left to do it with');
});

test('the owl wants the highest card, and looks to the next when that one is thrown away', () => {
  const run = plain(meet('belfry-owl'));
  const best = (r) => [...r.hand].sort((a, b) => b.rank - a.rank)[0].id;
  const marked = best(run);
  assert.equal(meet('belfry-owl').marked, best(meet('belfry-owl')));
  const aimed = { ...run, marked };
  const taken = play(aimed, run.hand[0].id);
  assert.equal(taken.acted, 'hunt');
  assert.ok(![...taken.run.hand, ...taken.run.drawPile, ...taken.run.discardPile].some((c) => c.id === marked));
  assert.equal(play(aimed, marked).acted, null);
  const next = discardCards(aimed, [marked]).run;
  assert.equal(next.marked, best(next));
});

test('the heron never takes a Fossil for the highest card, whatever rank it had', () => {
  const run = plain(meet('blight-heron'));
  const [stone, ...rest] = run.hand;
  const hand = [{ ...stone, rank: 14, treatment: 'fossil' }, ...rest.map((c, i) => ({ ...c, rank: 2 + i }))];
  const next = play({ ...run, hand, drawPile: run.drawPile.map((c) => ({ ...c, rank: 2 })) }, hand[1].id).run;
  assert.equal(next.marked, hand.at(-1).id);
});

test('the saw leaves two halves of the highest card, and a low card is beneath it', () => {
  const run = plain(meet('log-reaver'));
  const queen = { ...run, hand: run.hand.map((c, i) => ({ ...c, rank: i === 7 ? 12 : 2 + (i % 2) })) };
  const marked = queen.hand[7];
  const cut = play({ ...queen, marked: marked.id }, queen.hand[0].id);
  assert.equal(cut.acted, 'saw');
  const halves = cut.run.hand.filter((c) => c.uid === marked.uid);
  assert.deepEqual(halves.map((c) => c.rank), [6, 6]);
  assert.notEqual(halves[0].id, halves[1].id);
  assert.equal(cut.run.hand.length, 9);
  assert.ok(cut.run.template.some((c) => c.uid === marked.uid && c.rank === run.template.find((t) => t.uid === c.uid).rank), 'the deck keeps it whole');
  const low = { ...queen, marked: undefined, hand: queen.hand.map((c) => ({ ...c, rank: 3 })), drawPile: queen.drawPile.map((c) => ({ ...c, rank: 2 })) };
  assert.equal(play(low, low.hand[0].id).run.threat, null, 'nothing left to saw');
  assert.equal(play({ ...queen, marked: marked.id }, marked.id).acted, null);
  const stone = { ...queen, hand: queen.hand.map((c, i) => ({ ...c, rank: i === 7 ? 14 : 5, ...(i === 7 && { treatment: 'fossil' }) })) };
  assert.notEqual(discardCards(stone, [stone.hand[0].id]).run.marked, stone.hand[7].id, 'a Fossil has no rank to halve');
});

test('the scout aims at the biggest set, and shoots all of it that is Held, but nothing drawn since', () => {
  const run = plain(meet('ridge-scout'));
  const ranks = [9, 9, 9, 13, 2, 3, 4, 5];
  const set = { ...run, sight: 9, hand: run.hand.map((c, i) => ({ ...c, rank: ranks[i] })), drawPile: run.drawPile.map((c) => ({ ...c, rank: 9 })) };
  const nines = set.hand.slice(0, 3).map((c) => c.id);
  assert.deepEqual(aimedAt(set), nines);
  const shot = play(set, nines[0]);
  assert.equal(shot.acted, 'aim');
  assert.ok(nines.slice(1).every((id) => !byId(shot.run, id)));
  assert.ok(shot.run.hand.some((c) => c.rank === 9), 'a 9 drawn since is safe');
  assert.equal(shot.run.sight, 13, 'with no set left, the highest card');
  assert.equal(play(set, ...nines).acted, null);
  const spread = play({ ...set, drawPile: set.drawPile.map((c) => ({ ...c, rank: 8 })) }, ...nines).run;
  assert.equal(spread.sight, 8);
});

test('the hound brings one card back from every Discard, so a card thrown alone goes nowhere', () => {
  const run = plain(meet('briar-hound'));
  const [a, b, c] = run.hand;
  const lone = discardCards(run, [a.id]).run;
  assert.deepEqual([lone.hand.length, lone.discardPile.length, lone.discardsLeft], [8, 0, run.discardsLeft - 1]);
  assert.equal(lone.hand.find((x) => x.uid === a.uid).rank, a.rank);
  assert.deepEqual(lone.ailing, { kind: 'chewed', ids: [lone.hand.find((x) => x.uid === a.uid).id] });
  const three = discardCards(run, [a.id, b.id, c.id]).run;
  assert.deepEqual([three.hand.length, three.discardPile.length], [8, 2]);
  assert.equal(three.hand.filter((x) => [a, b, c].some((y) => y.uid === x.uid)).length, 1);
  const knife = { ...run, relics: [RELIC_POOL.find((r) => r.id === 'carving-knife')] };
  assert.equal(discardCards(knife, [a.id]).run.template.length, run.template.length, 'the knife never gets to it');
});

test('each Discard sets a Held card alight, and Frost thrown in puts every fire out until the next play', () => {
  const run = { ...plain(meet('hearth-stalker')), discardsLeft: 4, turnsLeft: 9 };
  const lit = discardCards(run, [run.hand[0].id]).run;
  const [spark] = ailingIds(lit, 'burning');
  assert.ok(ailingIds(lit, 'burning').length === 1 && byId(run, spark), 'never a card just drawn');
  assert.equal(ailingIds(discardCards(lit, [lit.hand.find((c) => c.id !== spark).id]).run, 'burning').length, 2, 'the first burns on');
  const { uid } = byId(lit, spark);
  const held = play(lit, lit.hand.find((c) => c.id !== spark).id);
  assert.equal(held.acted, 'stoke');
  assert.ok([...held.run.hand, ...held.run.drawPile, ...held.run.discardPile].every((c) => c.uid !== uid));
  assert.ok(play(lit, spark).run.discardPile.some((c) => c.uid === uid), 'played, it is safe');
  const cold = dyed(lit, lit.hand.find((c) => c.id !== spark).id, 'frost');
  const out = discardCards(cold, [cold.hand.find((c) => c.element === 'frost').id]).run;
  assert.deepEqual([out.doused, out.threat, ailingIds(out, 'burning').length], [true, null, 0]);
  assert.ok(!ailingIds(discardCards(out, [out.hand.at(-1).id]).run, 'burning').length, 'another Discard is safe');
  const again = play(out, out.hand[0].id).run;
  assert.deepEqual([again.threat, again.doused], ['stoke', undefined], 'then it draws again');
});

test('the net hauls in what is still under it, and lands on three more', () => {
  const run = plain(meet('gorge-angler'));
  assert.equal(run.ailing.ids.length, 3);
  const [a, b, c] = run.ailing.ids;
  const hauled = play(run, a);
  assert.equal(hauled.acted, 'net');
  assert.ok([b, c].every((id) => !byId(hauled.run, id) && hauled.run.discardPile.some((x) => x.id === id)));
  assert.equal(hauled.run.ailing.ids.length, 3);
  assert.equal(play(run, a, b, c).acted, null);
});

test('padlocked Curios do nothing until each toll is paid, and are free after the fight', () => {
  const purse = RELIC_POOL.filter((r) => r.evaluate).slice(0, 3);
  const run = { ...plain(meet('toll-keeper', { relics: purse })), gold: 3 };
  assert.equal(run.locked.length, 2);
  assert.equal(run.threat, 'lock');
  const [first, second] = run.locked;
  const paid = openLock(run, first).run;
  assert.deepEqual([paid.gold, paid.locked, paid.threat], [1, [second], 'lock']);
  assert.equal(openLock(paid, second).run, paid, 'not for less');
  const both = openLock({ ...paid, gold: 2 }, second).run;
  assert.deepEqual([both.gold, both.locked, both.threat], [0, [], null]);
  assert.equal(play(both, both.hand[0].id).run.locked.length, 0, 'an open lock stays open');
  assert.deepEqual(play(run, run.hand[0].id).run.locked, run.locked);
  const heavy = RELIC_POOL.find((r) => r.id === 'beggars-bowl');
  const bowl = { ...run, relics: [heavy], locked: [heavy.id] };
  assert.equal(scoreCards(bowl, [bowl.hand[0]]).relicTriggers.length, 0);
  assert.equal(scoreCards({ ...bowl, locked: [] }, [bowl.hand[0]]).relicTriggers.length, 1);
  assert.equal(openShop({ ...run, enemyHp: 0 }, unlocked).run.locked, undefined);
});

test('the cantor pays a Discard for the hand she calls, takes one for any other, and never calls the same twice', () => {
  const run = { ...plain(meet('veiled-cantor')), discardsLeft: 2 };
  assert.ok(run.called);
  const pair = { ...run, called: 'pair', hand: run.hand.map((c, i) => (i < 2 ? { ...c, rank: 9 } : c)) };
  const sung = play(pair, pair.hand[0].id, pair.hand[1].id);
  assert.deepEqual([sung.foiled, sung.acted, sung.run.discardsLeft], ['call', null, 3]);
  assert.notEqual(sung.run.called, 'pair');
  const refused = play(pair, pair.hand[5].id);
  assert.deepEqual([refused.foiled, refused.acted, refused.run.discardsLeft], [null, 'call', 1]);
  assert.equal(play({ ...pair, discardsLeft: 0 }, pair.hand[5].id).acted, null, 'with none left there is nothing to take');
  const flush = { ...run, called: 'flush', hand: run.hand.map((c, i) => ({ ...c, rank: 2 + i })) };
  assert.equal(play(flush, ...flush.hand.slice(0, 5).map((c) => c.id)).foiled, 'call', 'a Straight Flush is a Flush');
  const last = { ...pair, encounters: pair.encounters.map((e, i) => (i === 1 ? { ...e, stages: 2 } : e)), enemyHp: 5e5 + 1 };
  const broke = play(last, last.hand[0].id, last.hand[1].id);
  assert.deepEqual([broke.broke, broke.run.discardsLeft], [true, 4], 'the hand that staggers her still answers her');
  assert.equal(play({ ...pair, turnsLeft: 2 }, pair.hand[5].id).run.called, undefined, 'she is silent before a last play');
});

test('the templar gilds a card each play, and takes Gilded cards still Held, but none drawn since', () => {
  const run = plain(meet('gilded-templar'));
  assert.equal(meet('gilded-templar').hand.filter((c) => c.treatment === 'gilded').length, 1);
  const [gold] = run.hand;
  const due = { ...run, hand: run.hand.map((c) => (c === gold ? { ...c, treatment: 'gilded' } : c)), drawPile: run.drawPile.map((c) => ({ ...c, treatment: 'gilded' })) };
  assert.deepEqual(aimedAt(due), [gold.id]);
  const taken = play(due, due.hand[1].id);
  assert.equal(taken.acted, 'tithe');
  assert.ok(![...taken.run.hand, ...taken.run.discardPile, ...taken.run.drawPile].some((c) => c.id === gold.id));
  assert.ok(taken.run.template.some((c) => c.uid === gold.uid), 'the deck still has it');
  assert.equal(taken.run.hand.filter((c) => c.treatment === 'gilded').length, 2, 'one drawn, and one newly gilded');
  const paid = play(due, gold.id);
  assert.deepEqual([paid.acted, paid.run.gold], [null, due.gold + 1]);
  assert.equal(paid.run.template.find((c) => c.uid === gold.uid).treatment, run.template.find((c) => c.uid === gold.uid).treatment, 'its gold is only for this fight');
});

test("the Inquisitor's fire spreads to the cards beside a burning one, and Frost puts it out", () => {
  const met = plain(meet('flame-inquisitor'), 'nature');
  assert.equal(ailingIds(meet('flame-inquisitor'), 'burning').length, 1, 'he arrives with one card alight');
  const colors = ['nature', 'arcane', 'nature', 'arcane', 'fire', 'nature', 'nature', 'frost'];
  const hand = met.hand.map((c, i) => ({ ...c, element: colors[i] }));
  const at = (...is) => is.map((i) => hand[i].id);
  const court = (...lit) => ({ ...met, hand, ailing: { kind: 'burning', ids: at(...lit) } });
  const burning = (move) => ailingIds(move.run, 'burning');
  assert.deepEqual(aimedAt(court(2)), at(1, 3), 'the cards on either side are next');
  assert.deepEqual(aimedAt(court(0)), at(1), 'at the end of the hand there is only one');
  assert.deepEqual(aimedAt(court(3)), at(2), 'a Fire card does not catch');
  assert.deepEqual(aimedAt(court(2), [hand[1]]), at(0, 3), 'a card that leaves closes the gap');
  const spread = play(court(2), hand[6].id);
  assert.equal(spread.acted, 'accuse');
  assert.deepEqual(burning(spread), at(1, 3));
  assert.ok(![...spread.run.hand, ...spread.run.discardPile].some((c) => c.id === hand[2].id), 'the one that burned is ash');
  const gone = burning(play(court(2), hand[2].id));
  assert.equal(gone.length, 1, 'with the burning card played, he accuses another');
  assert.ok(!gone.includes(hand[2].id));
  const cold = play(court(2), hand[7].id);
  assert.deepEqual([cold.foiled, cold.acted, burning(cold).length], ['accuse', null, 0]);
});

test('the light moves the colors of Held cards one card along, and the last comes round to the first', () => {
  const run = plain(meet('hymnal-wraith'));
  const colors = ['nature', 'fire', 'frost', 'arcane', 'fire', 'fire', 'nature', 'frost'];
  const hand = run.hand.map((c, i) => ({ ...c, element: colors[i], ...(i === 3 && { treatment: 'fossil' }) }));
  const next = play({ ...run, hand }, hand[0].id);
  assert.equal(next.acted, 'stain');
  const now = hand.slice(1).map((c) => next.run.hand.find((h) => h.id === c.id).element);
  assert.deepEqual(now, ['frost', 'fire', 'arcane', 'frost', 'fire', 'fire', 'nature']);
  assert.ok(next.run.ailing.ids.every((id) => hand.some((c) => c.id === id)));
  assert.equal(play(run, run.hand[0].id).acted, null, 'one color has nowhere to go');
});

test('the archivist keeps a Curio and lends another, until she is staggered or the fight ends', () => {
  const run = plain(meet('reliquary-archivist'));
  const { took, lent } = run.loan;
  const own = RELIC_POOL.filter((r) => r.evaluate).slice(0, 3).map((r) => r.id);
  assert.ok(own.includes(took.id) && !own.includes(lent));
  assert.ok(run.relics.some((r) => r.id === lent) && !run.relics.some((r) => r.id === took.id));
  assert.equal(play(run, run.hand[0].id).run.loan.lent, lent);
  const shop = openShop({ ...run, enemyHp: 0 }, unlocked).run;
  assert.deepEqual([shop.relics.map((r) => r.id), shop.loan], [own, undefined]);
  const staged = { ...run, encounters: run.encounters.map((e, i) => (i === 1 ? { ...e, stages: 2 } : e)), enemyHp: 5e5 + 1 };
  const broke = play(staged, run.hand[0].id).run;
  assert.deepEqual([broke.relics.map((r) => r.id), broke.loan, broke.threat], [own, undefined, null]);
  assert.deepEqual(play({ ...run, turnsLeft: 1 }, run.hand[0].id).run.relics.map((r) => r.id), own, 'a lost run ends with its own');
  assert.equal(meet('reliquary-archivist', { relics: [] }).loan, undefined);
  const items = new Map();
  const before = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k) => items.get(k) ?? null, setItem: (k, v) => items.set(k, v), removeItem: (k) => items.delete(k) } });
  try {
    saveRun({ ...run, loan: { took: { ...took, cost: 3, finish: 'weightless' }, lent } }, false);
    const back = loadRun(false).loan;
    assert.deepEqual([back.lent, back.took.id, back.took.cost, back.took.finish, typeof back.took.evaluate], [lent, took.id, 3, 'weightless', typeof took.evaluate]);
  } finally {
    if (before) Object.defineProperty(globalThis, 'localStorage', before); else delete globalThis.localStorage;
  }
});

test('Rubble fills a seat until it is discarded, and never goes into the deck', () => {
  const run = plain(meet('cloister-statue'));
  const seeded = meet('cloister-statue');
  const stones = (r) => r.hand.filter((c) => c.rubble);
  assert.deepEqual([seeded.hand.length, stones(seeded).length], [8, 1]);
  assert.equal(seeded.hand.length - 1 + seeded.drawPile.length, seeded.deckSize, 'the card it pushed out is still to come');
  let now = seeded;
  for (let i = 0; i < 3; i++) now = playCards({ ...now, turnsLeft: 9 }, [now.hand.find((c) => !c.rubble).id]).run;
  assert.deepEqual([now.hand.length, stones(now).length], [8, 3], 'no more than three');
  const [stone] = stones(now);
  const card = now.hand.find((c) => !c.rubble);
  assert.equal(playCards(now, [stone.id, card.id]), null);
  assert.equal(scoreCards(now, [stone]), null);
  const knife = { ...now, relics: [RELIC_POOL.find((r) => r.id === 'carving-knife')] };
  const clear = discardCards(knife, [stone.id]).run;
  assert.deepEqual([clear.hand.length, stones(clear).length, clear.template.length, clear.discarded], [8, 2, now.template.length, now.discarded]);
  assert.ok(![...clear.discardPile, ...clear.drawPile].some((c) => c.rubble));
  const staged = { ...now, encounters: now.encounters.map((e, i) => (i === 1 ? { ...e, stages: 2 } : e)), enemyHp: 5e5 + 1 };
  const broke = play(staged, card.id).run;
  assert.deepEqual([broke.hand.length, stones(broke).length], [8, 0], 'staggering it clears them');
  assert.equal(run.threat, 'crumble');
});

test('the wyrm dives after a play, and only a discard brings it up, unless there are none left', () => {
  const run = { ...plain(meet('canyon-wyrm')), discardsLeft: 2 };
  assert.equal(run.under, undefined, 'it is there to be hit as it arrives');
  const dived = play(run, run.hand[0].id);
  assert.deepEqual([dived.acted, dived.run.under], ['burrow', true]);
  assert.equal(play(dived.run, dived.run.hand[0].id), null);
  const up = discardCards(dived.run, [dived.run.hand[0].id]).run;
  assert.ok(play(up, up.hand[0].id).dealt > 0);
  const spent = play({ ...run, discardsLeft: 0 }, run.hand[0].id).run;
  assert.ok(!spent.under && play(spent, spent.hand[0].id));
  const staged = { ...run, encounters: run.encounters.map((e, i) => (i === 1 ? { ...e, stages: 2 } : e)), enemyHp: 5e5 + 1 };
  assert.ok(!play(staged, run.hand[0].id).run.under, 'staggered, it stays up');
});

test('the idol turns a Held card to Rubble for the fight, unless the element it wants is scored or discarded', () => {
  const run = plain(meet('stone-idol'));
  assert.deepEqual([run.threat, Boolean(run.wanted)], ['offer', true]);
  assert.ok(run.hand.some((c) => c.id === run.marked), 'the card at risk is marked');
  const asked = { ...run, wanted: 'nature', marked: run.hand[4].id, discardsLeft: 3 };
  assert.equal(play(asked, asked.marked).acted, null, 'playing the marked card saves it');
  const paid = play(asked, run.hand[0].id);
  assert.deepEqual([paid.foiled, paid.acted, paid.run.hand.filter((c) => c.rubble).length], ['offer', null, 0], 'scoring it pleases the idol too');
  const hungry = { ...asked, wanted: 'fire' };
  const hurt = play(hungry, run.hand[0].id);
  assert.deepEqual([hurt.acted, hurt.run.hand.length, hurt.run.hand.filter((c) => c.rubble).length], ['offer', 8, 1]);
  assert.equal(hurt.run.template.length, run.template.length);
  const gone = run.hand[4];
  assert.equal(hurt.run.hand.find((c) => c.rubble).uid, gone.uid, 'the card itself is what turned');
  const given = discardCards(asked, [run.hand[1].id]).run;
  assert.deepEqual([given.fed, given.marked], [true, undefined]);
  const pleased = play(given, given.hand[0].id);
  assert.deepEqual([pleased.acted, pleased.run.hand.filter((c) => c.rubble).length, pleased.run.fed], [null, 0, undefined]);
  assert.ok(!discardCards({ ...asked, wanted: 'frost' }, [run.hand[1].id]).run.fed);
  let now = asked;
  for (let i = 0; i < 6; i++) now = play({ ...now, turnsLeft: 9, wanted: 'arcane' }, now.hand.find((c) => !c.rubble && c.id !== now.marked).id).run;
  assert.equal(now.hand.filter((c) => c.rubble).length, 3);
});

test('a stung card is cracked Crystal for the fight, and leaves the deck only if it scores', () => {
  const run = plain(meet('crystal-scorpion'));
  assert.equal(meet('crystal-scorpion').hand.filter((c) => c.treatment === 'crystal' && c.cracked).length, 1);
  const marked = run.hand.find((c) => c.id === run.marked);
  const target = { ...run, marked: run.hand[7].id };
  const stung = play(target, run.hand[0].id);
  const glass = stung.run.hand.find((c) => c.id === run.hand[7].id);
  assert.deepEqual([stung.acted, glass.treatment, glass.cracked], ['sting', 'crystal', true]);
  assert.ok(marked && !stung.run.template.find((c) => c.uid === glass.uid).treatment);
  const broken = play(stung.run, glass.id);
  assert.equal(broken.score.cardSteps[0].crystal, 'shatter');
  assert.ok(!broken.run.template.some((c) => c.uid === glass.uid));
  assert.ok(!play(target, run.hand[7].id).run.hand.some((c) => c.id === run.hand[7].id));
});

test('each blade the sentinel holds cuts a Held card, and scoring its element knocks it away for good', () => {
  const run = plain(meet('jade-sentinel'));
  assert.equal(run.blades.length, 4);
  const one = play(run, run.hand[0].id);
  assert.deepEqual([one.acted, one.run.blades.length, one.run.hand.length], ['blades', 3, 5]);
  assert.ok(run.hand.slice(5).every((c) => !one.run.hand.some((h) => h.id === c.id)), 'the highest go first');
  const colors = ['fire', 'frost', 'nature', 'arcane'];
  const four = { ...run, hand: run.hand.map((c, i) => ({ ...c, element: colors[i % 4], rank: i < 4 ? 9 : c.rank })) };
  const all = play(four, ...four.hand.slice(0, 4).map((c) => c.id));
  assert.deepEqual([all.acted, all.foiled, all.run.blades, all.run.threat, all.run.hand.length], [null, 'blades', [], null, 8]);
  const chimera = { ...run, hand: run.hand.map((c, i) => (i ? c : { ...c, treatment: 'chimera' })) };
  assert.equal(play(chimera, chimera.hand[0].id).foiled, 'blades');
});

test('the charmed card goes with the next hand and can’t be discarded', () => {
  const run = plain(meet('lapis-cobra'));
  const [charmed] = run.ailing.ids;
  const other = free(run);
  assert.equal(play(run, other), null);
  assert.equal(discardCards(run, [charmed]).run, run);
  assert.ok(discardCards(run, [charmed, other]).run.hand.some((c) => c.id === charmed), 'the rest go without it');
  const next = play(run, charmed, other);
  assert.equal(next.acted, 'gaze');
  assert.ok(next.run.ailing.ids.length === 1 && next.run.ailing.ids[0] !== charmed);
});

test('cards picked while a discard leaves stay picked, unless they have gone or been caught', () => {
  const run = plain(meet('lapis-cobra'));
  const [charmed] = run.ailing.ids;
  const ids = run.hand.map((c) => c.id).filter((id) => id !== charmed);
  assert.deepEqual(stillPicked(run, ['gone', charmed, ids[0], ids[1]]), ids.slice(0, 2));
  assert.equal(stillPicked(run, ids).length, 4, 'the charmed card takes one of the five places');
  assert.equal(stillPicked({ ...run, ailing: undefined }, run.hand.map((c) => c.id)).length, 5);
});

test('the orchid grows in the lowest card, and heals each time that card is Held', () => {
  const run = { ...plain(meet('marble-orchid')), enemyHp: 5e5 };
  const lowest = { ...run, ailing: { kind: 'blooming', ids: [run.hand[0].id] } };
  const grown = play(lowest, run.hand[7].id);
  assert.deepEqual([grown.acted, grown.run.hand.find((c) => c.id === run.hand[0].id).rank], ['bloom', 3]);
  assert.equal(grown.healed, 6e4);
  const picked = play(lowest, run.hand[0].id);
  assert.deepEqual([picked.acted, picked.healed, picked.run.ailing.ids.length], [null, 0, 1]);
  const ace = { ...lowest, hand: lowest.hand.map((c, i) => (i ? c : { ...c, rank: 14 })) };
  assert.deepEqual([play(ace, run.hand[7].id).healed, play(ace, run.hand[7].id).acted], [0, null]);
  const shown = meet('marble-orchid');
  assert.equal(shown.hand.find((c) => c.id === shown.ailing.ids[0]).rank, Math.min(...shown.hand.map((c) => c.rank)));
});
