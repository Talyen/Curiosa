import assert from 'node:assert/strict';
import test from 'node:test';
import { CHALLENGES } from '../src/game/challenges.ts';
import { DECKS } from '../src/game/decks.ts';
import { ROSTER } from '../src/game/enemies.ts';
import { applyEvent, completeProfile, parseProfile } from '../src/game/progress.ts';
import {
  answerEvent, applyFromSatchel, applyShopReagent, buyCurio, buyReagent, buySpecimen, discardCards, enemyOf, enterFight,
  fightRulesOf, keepOpening, leaveCrate, leaveTrophy, moveCurio, openCrate, openLock, openShop, openingPicks, passEvent,
  playCards, rerollShop, sellCurio, sellReagent, startFight, startRun, studyTome, takeBack, takeTrophy,
} from '../src/game/run.ts';
import { loadRun, saveRun } from '../src/storage.ts';
import { seeded } from './run-fixtures.mjs';

// A player who presses anything, right or wrong, through whole runs with every deck, challenge and opponent. Nobody has to
// think of a case for a rule to be met here, so a new one is covered from the start. Failures name the seed to replay.

/** What a save keeps. Deals can't be taken back after one, and nothing there is the same as nothing said. */
const kept = (run) => Object.fromEntries(Object.entries(JSON.parse(JSON.stringify({ ...run, takeBacks: undefined }))).filter(([, held]) => held !== null));

/** Whether two runs hold the same. It is asked after thousands of moves, so the slow account of what differs waits for a fault. */
function same(a, b) {
  if (a === b || (a ?? null) === (b ?? null)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b || Array.isArray(a) !== Array.isArray(b)) return false;
  for (const key in a) if (!same(a[key], b[key])) return false;
  for (const key in b) if (!(key in a) && (b[key] ?? null) !== null) return false;
  return true;
}

/** A collection is kept in the game's own order, so only what is in it counts. */
const contents = (profile) => JSON.parse(JSON.stringify(profile), (_, held) => (Array.isArray(held) && held.every((x) => typeof x === 'string') ? held.sort() : held));

function check(run, where) {
  const whole = (n, what) => assert.ok(Number.isFinite(n) && n >= 0, `${where}: ${what} is ${n}`);
  for (const what of ['gold', 'enemyHp', 'turnsLeft', 'discardsLeft', 'rerollCost', 'deckSize']) whole(run[what], what);
  const unique = (list, what) => assert.equal(new Set(list).size, list.length, `${where}: ${what} twice`);
  unique(run.template.map((c) => c.uid), 'a deck card');
  unique(run.relics.map((r) => r.id), 'a Curio');
  assert.ok(run.template.length, `${where}: the deck is empty`);
  if (run.phase === 'playing') {
    unique([...run.hand, ...run.drawPile].map((c) => c.id), 'a drawn card');
    assert.ok(run.turnsLeft === 0 || run.enemyHp === 0 || run.hand.length, `${where}: there is nothing to play`);
  }
}

/** Plays a run to its end, and returns the opponents met. */
function playRun(options, chance, where) {
  const pick = (list) => list[Math.floor(chance() * list.length)];
  const some = (list, most) => [...list].sort(() => chance() - 0.5).slice(0, 1 + Math.floor(chance() * most));
  const ids = (list, most) => some(list, most).map((c) => c.id);
  const met = [];
  let profile = completeProfile();
  let run;
  let moves = 0;

  const transition = new Set(['start', 'opening', 'enter', 'shop', 'next fight']);

  /** Takes a move in, holds it to the rules, and verifies reload persistence on phase transitions and sampled moves. */
  const take = (move, what) => {
    if (!move || move.run === run) return false;
    const at = `${where}, move ${++moves} (${what})`;
    for (const event of move.events ?? []) ({ profile } = applyEvent(profile, event));
    check(move.run, at);
    run = move.run;
    if (run.phase === 'defeat') return true;
    if (transition.has(what) || run.phase === 'victory' || moves % 4 === 0) {
      saveRun(run, false);
      const loaded = loadRun(false);
      assert.ok(loaded, `${at}: the save was refused`);
      if (!same(loaded, { ...run, takeBacks: undefined })) assert.deepEqual(kept(loaded), kept(run), `${at}: the save changed the run`);
      if (chance() < 0.3) run = loaded;
    }
    return true;
  };

  take({ run: startRun(options), events: [] }, 'start');
  if (run.opening) take(keepOpening(run, run.opening.slice(0, openingPicks(run))), 'opening');
  for (;;) {
    met.push(enemyOf(run).id);
    take(enterFight(run), 'enter');
    for (let turn = 0; run.phase === 'playing' && run.enemyHp > 0; turn++) {
      assert.ok(turn < 300, `${where}: the fight against ${enemyOf(run).name} never ends`);
      const roll = chance();
      if (run.locked?.length && roll < 0.2) take(openLock(run, run.locked[0]), 'unlock');
      else if (roll < 0.2) take(applyFromSatchel(run, Math.floor(chance() * 3), ids(run.hand, 3)), 'reagent');
      else if (roll < 0.45) take(discardCards(run, ids(run.hand, 5)), 'discard');
      else {
        // A careless hand would seldom get past Act I, so a tired opponent usually falls to it.
        if (run.turnsLeft === 1 && chance() < 0.97) run = { ...run, enemyHp: 1 };
        // One that is stuck can still leave a single card free.
        if (!take(playCards(run, ids(run.hand, 5)), 'play')) for (const card of run.hand) if (take(playCards(run, [card.id]), 'play one')) break;
      }
      assert.ok(run.turnsLeft <= fightRulesOf(run).plays + 20, `${where}: plays grow without end`);
    }
    if (run.phase !== 'playing') return { met, phase: run.phase, profile };

    take(openShop(run, profile), 'shop');
    if (run.trophy && !take(takeTrophy(run, Math.floor(chance() * 3), some(run.shopSample, 3).map((c) => c.uid)), 'trophy')) take(leaveTrophy(run), 'no trophy');
    if (run.event && !take(answerEvent(run, Math.floor(chance() * 2), profile), `answer ${run.event}`)) take(passEvent(run), 'pass');
    run = { ...run, gold: run.gold + 20 };
    const deals = [
      () => buyCurio(run, pick([...run.shopRelics, ...(run.crate?.items ?? [])].filter(Boolean))?.id),
      () => sellCurio(run, pick(run.relics)?.id),
      () => moveCurio(run, pick(run.relics)?.id, 0),
      () => buyReagent(run, pick(run.apothecary)?.id),
      () => sellReagent(run, 0),
      () => applyShopReagent(run, 0, some(run.shopSample ?? [], 3).map((c) => c.uid)),
      () => studyTome(run, pick(run.shrineOffers)?.id),
      () => buySpecimen(run),
      () => openCrate(run, profile),
      () => leaveCrate(run),
      () => rerollShop(run, profile),
      () => takeBack(run),
    ];
    for (let i = 0; i < 14; i++) {
      const deal = Math.floor(chance() * deals.length);
      take(deals[deal](), `deal ${deal}`);
    }
    take({ run: startFight(run), events: [] }, 'next fight');
  }
}

test('whole runs keep to the rules and survive a reload after every move', (t) => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const items = new Map();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key) => items.get(key) ?? null, setItem: (key, value) => items.set(key, String(value)), removeItem: (key) => items.delete(key),
  } });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  });

  const met = new Set();
  let wins = 0;
  // Enough for each deck to meet every challenge, and then until everyone has been met. RUNS=600 looks harder.
  const least = Number(process.env.RUNS ?? DECKS.length * CHALLENGES.length);
  const unmet = () => ROSTER.filter((e) => !met.has(e.id)).map((e) => e.name);
  for (let i = 0; i < least || (i < 300 && (!wins || unmet().length)); i++) {
    const deck = DECKS[i % DECKS.length].id;
    // Every other run is a challenge's own.
    const challenge = i % 2 ? CHALLENGES[(i >> 1) % CHALLENGES.length].id : undefined;
    const seed = `WHOLE-${i + 1}`;
    const { met: seen, phase, profile } = playRun({ deck, omen: i % 7, challenge, opening: !challenge && i % 4 === 0, seed }, seeded(i + 1), `${seed} ${deck}`);
    for (const id of seen) met.add(id);
    wins += phase === 'victory';
    assert.deepEqual(contents(parseProfile(JSON.parse(JSON.stringify(profile)))), contents(profile), `${seed}: the profile changed when saved`);
  }
  assert.ok(wins, 'no run reached its end');
  assert.deepEqual(unmet(), [], 'never met');
});
