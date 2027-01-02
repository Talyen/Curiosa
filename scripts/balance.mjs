// Plays whole runs with a simple bot and reports how far it gets.
//
// On the owner's Mac it plays at most 30 runs a row. Longer reports play on GitHub, with the same options:
//   gh workflow run balance.yml --ref <branch> -f args='--paired --careful'
//
//   npm run balance -- --paired --shape-first   try a targeted first-shop edit before buying Curios
//   npm run balance -- --paired          same seeds per row and strategy, plus build and threat diagnostics
//   npm run balance                      every deck at Omen 0 and V, plus a new player's first run
//   npm run balance -- --runs=400        more runs per row (slower, steadier)
//   npm run balance -- --decks=iron --omens=0,3
//   npm run balance -- --challenges      each challenge beside its own deck, with everything unlocked and with little. Name some with --challenges=minimalist,all-in
//   npm run balance -- --tension         how close each of the nine fights came
//   npm run balance -- --only=first      just the new player's run, or --only=unlocked for the rest
//   npm run balance -- --mix             the hands played, and the Curios carried to a win
//   npm run balance -- --events=off     the bot passes everyone it meets
//   npm run balance -- --opening=off    nothing is laid out before the first fight
//   npm run balance -- --ordered         the bot lays Curios that add before ones that multiply
//   npm run balance -- --careful         the bot also buys, sells and orders Curios to suit its deck (slower)
//   npm run balance -- --commit          careful, and it leans to Curios that go with the ones it has
//   npm run balance -- --decisions       whether the run's build changes which cards are played, act by act
//   npm run balance -- --offers          how often the bot takes each Curio it could buy, and how many wins carry it
//   npm run balance -- --career=25       how many things each run unlocks, over that many runs in a row by one player
//   npm run balance -- --career=25 --finds   and which run each thing is usually found in
//   npm run balance -- --slips=0.3       the bot often misses its best hand, to stand in for a player who loses more
//   npm run balance -- --jobs=1          one run at a time. Otherwise rows are shared among the processor's cores
//
// The bot plays the same moves as the app, from src/game/run.ts, so it can't drift from the rules.
// It plays the highest-damage hand, discards when a weak hand won't win in time, buys
// the dearest Curio it can afford, studies Tomes for the hands it plays most, and spends spare gold on
// reagents and specimens. It uses a reagent as soon as it draws a fitting card, and passes over Curios
// that build on cards it doesn't have. --reagents=off leaves the Apothecary
// shut, to see what it adds. A careful player does better, so read its win rate as a floor and compare rows, not absolute numbers.

import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker } from 'node:worker_threads';
import { createRng, seedToState } from '../src/game/rng.ts';
import { companions, RELIC_POOL } from '../src/game/data.ts';
import { CHALLENGES } from '../src/game/challenges.ts';
import { DECKS } from '../src/game/decks.ts';
import { applyEvent, completeProfile, hasChallenges, hasFinishedRun, newProfile } from '../src/game/progress.ts';
import { canApply, REAGENTS, trophyOf } from '../src/game/reagents.ts';
import { slotsUsed } from '../src/game/finishes.ts';
import { playsByLevel } from '../src/game/pokerEngine.ts';
import { ROMAN } from '../src/game/rules.ts';
import {
  aimedAt, ailingIds, boundIds, answerEvent, applyFromSatchel, applyShopReagent, buyCurio, buyReagent, buySpecimen, canPlay, isUnder, discardCards, enemyOf, enterFight, fightRulesOf, keepOpening, leaveCrate, moveCurio, openingPicks, openLock, openCrate, openShop, passEvent, playCards,
  rerollShop, rulesOf, sellCurio, sellValue, scoreCards, startFight, startRun, standsGround, studyTome, TIES, takeTrophy,
} from '../src/game/run.ts';
import { gritMark, healthAfter, stageFloor } from '../src/game/threats.ts';
import { damageDealt, TRAITS } from '../src/game/traits.ts';
import { enterGate } from './heavy-gate.mjs';

const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')));
const paired = 'paired' in args;
let sample = Math.random;
let counters;
let firstEdit = new Set();
const RUNS = Number(args.runs ?? 150);
/** Runs in a row by one player, who keeps what they unlock. */
const CAREER = 'career' in args ? Number(args.career ?? 25) : 0;
/** The most runs a row may play on the owner's Mac: enough to see that a refactor changed nothing. */
const LOCAL_RUNS = 30;
if (isMainThread && !process.env.CI && !(RUNS * Math.max(1, CAREER) <= LOCAL_RUNS)) {
  console.error(`Reports of more than ${LOCAL_RUNS} runs a row play on GitHub. Commit, push the branch, then:
  gh workflow run balance.yml --ref <branch> -f args='${process.argv.slice(2).join(' ')}'
  gh run download <run id> -n balance -D <folder>      once it passes
Here, compare a refactor with --paired --runs=${LOCAL_RUNS} --omens=0.`);
  process.exit(1);
}
if (isMainThread) await enterGate();
/** Half the cores locally so another heavy job has the rest; all cores on a dedicated CI runner. */
const CORES = process.env.CI ? availableParallelism() : Math.floor(availableParallelism() / 2);
const JOBS = Math.max(1, Number(args.jobs ?? Math.min(RUNS, CORES)));
const DECISIONS = 'decisions' in args;
const SLIPS = Number(args.slips ?? 0);
const STARTS = { fresh: newProfile, complete: completeProfile };
/** Skip the new player's run, or play only that. */
const ONLY = args.only;
const DECK_IDS = args.decks && args.decks !== 'all' ? args.decks.split(',') : DECKS.map((d) => d.id);
const OMEN_LEVELS = (args.omens ?? '0,5').split(',').map(Number);

const APOTHECARY = args.reagents !== 'off';
const COMMITS = 'commit' in args;
const CAREFUL = COMMITS || 'careful' in args;
const ORDERED = CAREFUL || 'ordered' in args;
const MEETS = args.events !== 'off';

const WEAK_HANDS = new Set(['high_card', 'pair', 'two_pair']);
const SLOTS = ['I·1', 'I·2', 'I·B', 'II·1', 'II·2', 'II·B', 'III·1', 'III·2', 'III·B'];

function* subsets(hand) {
  for (let mask = 1; mask < 1 << hand.length; mask++) {
    let bits = 0;
    for (let m = mask; m; m &= m - 1) bits++;
    if (bits <= 5) yield hand.filter((_, i) => mask & (1 << i));
  }
}

const idsOf = (cards) => cards.map((c) => c.id);

function bestPlay(run) {
  let best = null;
  for (const cards of subsets(run.hand)) {
    if (run.ailing && !canPlay(run, idsOf(cards))) continue;
    const score = scoreCards(run, cards);
    // Rubble can't be played.
    if (!score) continue;
    if (!best || score.finalDamage > best.score.finalDamage) best = { cards, score };
  }
  return best;
}

/** What a hand would leave it with. */
const leftBy = (run, { cards, score }) => {
  const enemy = enemyOf(run);
  return healthAfter(enemy, run.enemyHp, damageDealt(enemy, score.finalDamage, score.heated), standsGround(run, cards, score));
};

/** The best hand, unless the opponent would stand its ground against it and another leaves it weaker. */
function answering(run, best) {
  if (!standsGround(run, best.cards, best.score)) return best;
  let left = leftBy(run, best);
  for (const cards of subsets(run.hand)) {
    if (run.ailing && !canPlay(run, idsOf(cards))) continue;
    const score = scoreCards(run, cards);
    if (!score || standsGround(run, cards, score)) continue;
    const play = { cards, score };
    const now = leftBy(run, play);
    if (now < left || (now === left && score.finalDamage > best.score.finalDamage)) [best, left] = [play, now];
  }
  return best;
}

/** What it plays after a slip: the best hand without its strongest card. */
function slip(run, best) {
  if (!SLIPS || sample() >= SLIPS) return best;
  const missed = best.score.scoringIds[0];
  const rest = run.hand.filter((c) => c.id !== missed);
  const worse = rest.length ? bestPlay({ ...run, hand: rest }) : null;
  return worse && canPlay(run, idsOf(worse.cards)) ? worse : best;
}

/** The bot leaves tied cards where they are when it discards, and those that can't go. */
const leaves = (run, card) => !boundIds(run).includes(card.id) && !TIES.some((kind) => ailingIds(run, kind).includes(card.id));

/** Which cards in hand the bot would use a reagent on: strong cards gain, weak cards burn. */
function reagentTargets(run, reagent) {
  const enemy = enemyOf(run);
  const usable = run.hand.filter((c) => !c.rubble && canApply(reagent, c, run.deck));
  const strong = [...usable].sort((a, b) => b.rank - a.rank);
  switch (reagent.effect.kind) {
    case 'burn':
      return usable.filter((c) => !c.treatment && c.rank < 8).sort((a, b) => a.rank - b.rank);
    case 'infuse': {
      // Toward the element the deck already leans to, unless this enemy resists it.
      const count = (el) => run.template.filter((c) => c.element === el).length;
      const { element } = reagent.effect;
      const leads = ['fire', 'frost', 'nature', 'arcane'].every((el) => count(el) <= count(element));
      return element === enemy.weakness || (leads && element !== enemy.resistance) ? strong : [];
    }
    case 'treat': {
      const plain = strong.filter((c) => !c.treatment || c.cracked);
      // Stone and charms don't need a good card under them.
      return ['fossil', 'talisman'].includes(reagent.effect.treatment) ? plain.reverse() : plain;
    }
    case 'pin': {
      const bare = strong.filter((c) => !c.pin && c.treatment !== 'talisman');
      if (reagent.effect.pin === 'copper') return bare.filter((c) => !c.treatment).reverse();
      return bare.sort((a, b) => Number(Boolean(b.treatment)) - Number(Boolean(a.treatment)));
    }
    case 'distil': {
      const worst = strong.filter((c) => !c.treatment && !c.pin).at(-1);
      const best = [...strong].sort((a, b) => Number(Boolean(b.treatment)) - Number(Boolean(a.treatment)))[0];
      return worst && worst !== best ? [worst, best] : [];
    }
    default:
      return strong;
  }
}

function useReagents(run) {
  for (let slot = run.satchel.length - 1; slot >= 0; slot--) {
    const reagent = REAGENTS[run.satchel[slot]];
    const targets = reagentTargets(run, reagent).slice(0, reagent.targets);
    run = applyFromSatchel(run, slot, idsOf(targets)).run;
  }
  return run;
}

/** Everything the best hand doesn't use, lowest first. */
const looseCards = (run, best) => run.hand.filter((c) => !best.score.scoringIds.includes(c.id) && c.treatment !== 'talisman')
  .sort((a, b) => a.rank - b.rank).slice(0, 5);

/** Of drawing to what it has, to a Flush or to a Straight, the discard that deals most over a few guesses at the next cards. */
function likeliestDiscard(run, best) {
  const keep = (kept) => run.hand.filter((c) => !kept.includes(c) && c.treatment !== 'talisman').sort((a, b) => a.rank - b.rank).slice(0, 5);
  const options = [looseCards(run, best)];
  const suited = ['fire', 'frost', 'nature', 'arcane'].map((el) => run.hand.filter((c) => c.element === el && c.treatment !== 'fossil'))
    .sort((a, b) => b.length - a.length)[0];
  if (suited.length >= 3) options.push(keep(suited));
  for (let low = 2; low <= 10; low++) {
    const run5 = [];
    for (const c of run.hand) if (c.rank >= low && c.rank <= low + 4 && !run5.some((k) => k.rank === c.rank)) run5.push(c);
    if (run5.length >= 4) { options.push(keep(run5)); break; }
  }
  const real = options.filter((o) => o.length);
  if (real.length < 2) return real[0] ?? [];
  const guess = (toss) => {
    const held = run.hand.filter((c) => !toss.includes(c));
    let sum = 0;
    for (let i = 0; i < 5; i++) {
      const pile = [...run.drawPile];
      const drawn = toss.flatMap(() => (pile.length ? pile.splice(Math.floor(sample() * pile.length), 1) : []));
      sum += bestPlay({ ...run, hand: [...held, ...drawn], discardsLeft: run.discardsLeft - 1 }).score.finalDamage;
    }
    return sum;
  };
  return real.map((toss) => [guess(toss), toss]).sort((a, b) => b[0] - a[0])[0][1];
}

/** What the run has made of its deck by the start of a fight, and what each play owes to it. */
const buildOf = (run) => ({
  act: enemyOf(run).act,
  changed: run.template.filter((c) => c.treatment || c.pin || c.infused).length,
  size: run.template.length,
  levels: Object.values(run.pokerLevels).reduce((sum, level) => sum + level - 1, 0),
});

/** The same hand judged with no Curios and no Tomes. A build that matters should often want other cards. */
function weighBuild(run, best) {
  const bare = bestPlay({ ...run, relics: [], pokerLevels: {} });
  const scoring = (play) => [...play.score.scoringIds].sort((a, b) => a.localeCompare(b)).join();
  return {
    act: enemyOf(run).act,
    kind: best.score.patternKey,
    sameCards: scoring(best) === scoring(bare),
    sameKind: best.score.patternKey === bare.score.patternKey,
    times: best.score.finalDamage / bare.score.finalDamage,
  };
}

/** Plays until the fight is won or the run is over. `note` records each move's progress. */
function playFight(run, played, note, hits, weighed) {
  while (run.phase === 'playing' && run.enemyHp > 0) {
    // A Curio is worth more than its toll.
    for (const id of run.locked ?? []) run = note(openLock(run, id));
    run = useReagents(run);
    let best = bestPlay(run);
    while (
      run.discardsLeft > 0 && WEAK_HANDS.has(best.score.patternKey) &&
      best.score.finalDamage * run.turnsLeft < run.enemyHp
    ) {
      const toss = (CAREFUL ? likeliestDiscard(run, best) : looseCards(run, best)).filter((c) => !run.rooted?.includes(c.id) && leaves(run, c));
      if (!toss.length) break;
      run = note(discardCards(run, idsOf(toss)));
      best = bestPlay(run);
    }
    // Nothing can be hit under the sand, so something is thrown to bring it up.
    if (isUnder(run)) {
      const loose = looseCards(run, best);
      run = note(discardCards(run, idsOf(loose.length ? loose : [run.hand.at(-1)])));
      best = bestPlay(run);
    }
    const wanted = best;
    if (paired && standsGround(run, wanted.cards, wanted.score)) counters[`asked:${enemyOf(run).isBoss ? 'boss' : 'normal'}`] = (counters[`asked:${enemyOf(run).isBoss ? 'boss' : 'normal'}`] ?? 0) + 1;
    best = answering(run, best);
    // With no hand that answers it, the marked card is thrown away if the best hand would otherwise have broken the stage.
    while (standsGround(run, best.cards, best.score) && run.discardsLeft > 0 && best.score.finalDamage >= run.enemyHp - stageFloor(enemyOf(run), run.enemyHp)) {
      const toss = run.hand.filter((c) => aimedAt(run, best.cards).includes(c.id) && !best.cards.includes(c) && !run.rooted?.includes(c.id) && leaves(run, c)).slice(0, 5);
      if (!toss.length) break;
      run = note(discardCards(run, idsOf(toss)));
      best = answering(run, bestPlay(run));
      if (paired) counters.tossed = (counters.tossed ?? 0) + Number(enemyOf(run).act === 2);
    }
    if (paired && enemyOf(run).act === 2) {
      const free = bestPlay({ ...run, ailing: undefined, rooted: undefined });
      const key = (play) => [...play.score.scoringIds].sort((a, b) => a.localeCompare(b)).join();
      const where = enemyOf(run).isBoss ? 'boss' : 'normal';
      counters[`late:${where}`] = (counters[`late:${where}`] ?? 0) + 1;
      counters[`swayed:${where}`] = (counters[`swayed:${where}`] ?? 0) + Number(key(free) !== key(best) || (wanted !== best && !run.hand.some((c) => c.id === wanted.cards[0].id)));
      counters[`held:${where}`] = (counters[`held:${where}`] ?? 0) + Number(standsGround(run, best.cards, best.score) && leftBy(run, best) === gritMark(enemyOf(run), run.enemyHp));
    }
    best = slip(run, best);
    played[best.score.patternKey] = (played[best.score.patternKey] ?? 0) + 1;
    hits.push(best.score.finalDamage / enemyOf(run).maxHp);
    if (DECISIONS) weighed.push(weighBuild(run, best));
    const move = playCards(run, idsOf(best.cards));
    if (paired) {
      counters.hands++;
      if (run.hand.some(card => firstEdit.has(card.uid))) counters.available++;
      if (move.cards.some(card => firstEdit.has(card.uid) && move.score.scoringIds.includes(card.id))) counters.used++;
      if (run.threat) counters.threats++;
      if (move.broke && run.threat && !run.overdue) counters.interrupts++;
      if (move.acted) counters.answered++;
      if (move.cards.some(c => (c.treatment || c.pin || c.infused) && move.score.scoringIds.includes(c.id))) counters.edited++;
    }
    run = note(move);
  }
  return run;
}

/** Curios that do nothing until the deck has the cards they build on. */
const NEEDS = {
  'assayers-scale': (deck) => deck.filter((c) => c.treatment === 'gilded').length >= 2,
  pincushion: (deck) => deck.filter((c) => c.pin).length >= 2,
  'curators-seal': (deck) => deck.filter((c) => c.treatment || c.pin).length >= 4,
  'amber-matrix': (deck) => deck.some((c) => c.treatment === 'fossil'),
  'prism-shard': (deck, run) => (run.runStats.shatters ?? 0) >= 1 || deck.some((c) => c.treatment === 'crystal'),
  'alchemists-mortar': (_deck, run) => (run.runStats.reagentsUsed ?? 0) >= 2,
  'wager-coin': (_deck, run) => (run.runStats.finalPlayWins ?? 0) >= 1,
  'siphon-vial': (deck) => deck.filter((c) => c.treatment).length >= 3,
  // It rewards planning a discard, which this bot never does.
  'lingering-censer': () => false,
};

/** Eight-card hands from the player's own deck, to judge a Curio on. */
const sampleHands = (run, n = 5) => Array.from({ length: n }, () => {
  const deck = [...run.template];
  return Array.from({ length: 8 }, (_, i) => {
    const [card] = deck.splice(Math.floor(sample() * deck.length), 1);
    return { ...card, id: `sample-${i}` };
  });
});

/** What these Curios would deal over the sample hands, with a fight's discards partly spent. */
function worth(run, relics, hands) {
  // The next opponent is hidden, so the last one stands in for it.
  const at = orderCurios({ ...run, relics });
  return hands.reduce((sum, hand, i) => sum + Math.log(bestPlay({ ...at, hand, discardsLeft: i % 3, fightDiscards: 2 - (i % 3), turnsLeft: 4 - (i % 4) }).score.finalDamage), 0);
}

/** What a player sticking to a build would put up with to keep it whole. */
const BELONGS = 0.8;
const fits = (relic, kept) => (companions(kept.map((r) => r.id)).includes(relic.id) ? BELONGS : 0);

/** Buys, or trades a carried Curio for, whatever adds most to the sample hands. */
function buyCuriosCarefully(run) {
  for (;;) {
    const hands = sampleHands(run);
    const now = worth(run, run.relics, hands);
    const full = slotsUsed(run.relics) >= rulesOf(run).maxCurios;
    let best = null;
    for (const offer of run.shopRelics) {
      if (!offer) continue;
      const sellable = run.relics.filter((r) => !(run.boundCurios ?? []).includes(r.id));
      for (const out of full ? sellable : [null]) {
        if (run.gold + (out ? sellValue(out, run) : 0) < offer.cost) continue;
        const kept = run.relics.filter((r) => r !== out);
        const gain = worth(run, [...kept, offer], hands) - now + (COMMITS ? fits(offer, kept) - (out ? fits(out, kept) : 0) : 0);
        if (gain > (full ? 0.6 : 0.2) && gain > (best?.gain ?? 0)) best = { offer, out, gain };
      }
    }
    if (!best) return orderCurios(run);
    if (best.out) run = sellCurio(run, best.out.id).run;
    run = buyCurio(run, best.offer.id).run;
  }
}

/** The first Curios. The plain bot takes whatever comes first, which any player would beat, and the careful one what suits its deck. */
function openWith(run) {
  let ids = run.opening;
  if (CAREFUL) {
    const hands = sampleHands(run);
    const gain = Object.fromEntries(ids.map((id) => [id, worth(run, [RELIC_POOL.find((r) => r.id === id)], hands)]));
    ids = ids.toSorted((a, b) => gain[b] - gain[a]);
  }
  return keepOpening(run, ids.slice(0, openingPicks(run))).run;
}

/** Counts what the bot could have bought from this shelf, and what it left with. Crates and trophies aren't counted. */
function buyCurios(run) {
  const full = slotsUsed(run.relics) >= rulesOf(run).maxCurios;
  const sales = CAREFUL ? run.relics.filter((r) => !(run.boundCurios ?? []).includes(r.id)).map((r) => sellValue(r, run)) : [];
  const purse = full ? (sales.length ? run.gold + Math.max(...sales) : -1) : run.gold;
  const within = run.shopRelics.filter((r) => r && r.cost <= purse);
  const after = pickCurios(run);
  for (const { id } of within) {
    counters[`seen:${id}`] = (counters[`seen:${id}`] ?? 0) + 1;
    if (after.relics.some((r) => r.id === id)) counters[`took:${id}`] = (counters[`took:${id}`] ?? 0) + 1;
  }
  return after;
}

function pickCurios(run) {
  if (CAREFUL) return buyCuriosCarefully(run);
  const offers = run.shopRelics.filter((r) => r && (NEEDS[r.id]?.(run.template, run) ?? true))
    .sort((a, b) => b.cost - a.cost);
  for (const r of offers) run = buyCurio(run, r.id).run;
  return ORDERED ? orderCurios(run) : run;
}

/** Lays the Curios that add before the ones that multiply, with Enchanted Mirror copying the last of them. */
function orderCurios(run) {
  const multiplies = (r) => Number(r.description.includes('{x:×') || r.description.includes('{r:×'));
  const others = run.relics.filter((r) => r.id !== 'mirror-frame')
    .sort((a, b) => multiplies(a) - multiplies(b));
  const mirrors = run.relics.filter((r) => r.id === 'mirror-frame');
  const order = mirrors.length && others.length
    ? [...others.slice(0, -1), ...mirrors, others[others.length - 1]]
    : [...others, ...mirrors];
  order.forEach((r, i) => { run = moveCurio(run, r.id, i).run; });
  return run;
}

/** Opens a crate it has room for, and takes what it would have bought. */
function openBox(run, unlocked) {
  if (!run.crate) return run;
  const kind = run.crate.kind ?? 'curio';
  if (kind === 'curio' && slotsUsed(run.relics) >= rulesOf(run).maxCurios) return run;
  if (kind === 'apothecary' && run.satchel.length >= rulesOf(run).satchelSize) return run;
  const open = openCrate(run, unlocked).run;
  if (open.crate?.items) {
    const best = [...open.crate.items].sort((a, b) => Number(Boolean(b.finish)) - Number(Boolean(a.finish)) || b.cost - a.cost)[0];
    const taken = buyCurio(open, best.id).run;
    return taken === open ? leaveCrate(open).run : taken;
  }
  if (open.crate?.reagents?.length) {
    const taken = buyReagent(open, 'crate-reagent-0').run;
    return taken === open ? leaveCrate(open).run : taken;
  }
  if (open.crate?.tomes?.length) {
    const taken = studyTome(open, 'crate-tome-0').run;
    return taken === open ? leaveCrate(open).run : taken;
  }
  return run;
}

/** Takes the change that reaches most of the cards laid out. A careful player judges each on hands from the deck it would leave. */
function pickTrophy(run) {
  if (!run.trophy) return run;
  const taken = run.trophy.map((id, i) => {
    const reagent = trophyOf(id);
    const cards = reagentTargets({ ...run, hand: run.shopSample }, reagent).slice(0, reagent.targets);
    return { cards, after: takeTrophy(run, i, cards.map((c) => c.uid)).run };
  }).filter((t) => t.after !== run);
  if (!taken.length) return run;
  if (!CAREFUL) return taken.sort((a, b) => b.cards.length - a.cards.length)[0].after;
  return taken.map((t) => [worth(t.after, t.after.relics, sampleHands(t.after, 10)), t.after]).sort((a, b) => b[0] - a[0])[0][1];
}

function shop(run, unlocked, played) {
  const payout = openShop(run, unlocked);
  if (paired) {
    counters.shops++;
    counters.bank += run.gold;
    counters.interest += payout.bounty.interest;
    if (run.encounterIndex === 0 && !payout.run.shopRelics.some(r => r && r.cost <= payout.run.gold)) counters.pricedOut++;
  }
  run = payout.run;
  run = pickTrophy(run);
  // It takes the first thing anyone offers, except what would leave it slower.
  if (run.event) run = MEETS && run.event !== 'philosophers-salt' ? answerEvent(run, 0, unlocked).run : run;
  if (run.event) run = passEvent(run).run;
  if (APOTHECARY && 'shape-first' in args && run.encounterIndex === 0 && run.shopSample) {
    for (const offer of run.apothecary) {
      const reagent = REAGENTS[offer.reagent];
      if (!['pin', 'treat', 'infuse'].includes(reagent.effect.kind)) continue;
      const cards = reagentTargets({ ...run, hand: run.shopSample }, reagent).slice(0, reagent.targets);
      const uids = cards.map(card => card.uid);
      const packed = buyReagent(run, offer.id).run;
      if (packed === run) continue;
      const edited = applyShopReagent(packed, packed.satchel.length - 1, uids).run;
      if (edited === packed) continue;
      firstEdit = new Set(uids);
      counters.shaped++;
      run = edited;
      break;
    }
  }
  run = openBox(buyCurios(run), unlocked);
  if (slotsUsed(run.relics) < rulesOf(run).maxCurios && run.gold >= run.rerollCost + 6) {
    run = buyCurios(rerollShop(run, unlocked).run);
  }
  const favorites = Object.entries(playsByLevel(played)).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k]) => k);
  for (const tome of run.shrineOffers) if (favorites.includes(tome.patternKey)) run = studyTome(run, tome.id).run;
  if (!APOTHECARY) return run;
  for (const offer of run.apothecary) run = buyReagent(run, offer.id).run;
  return buySpecimen(run).run;
}

function playRun({ deck, omen, start, challenge, profile: kept }, seed) {
  const weighed = [];
  const builds = [];
  // Unlocks arrive during the run, as they do for a player.
  let profile = kept ?? STARTS[start]();
  const unlocks = [];
  const note = ({ run, events }) => {
    for (const e of events) {
      const result = applyEvent(profile, e);
      profile = result.profile;
      unlocks.push(...result.unlocked);
    }
    return run;
  };
  note({ events: [{ type: 'run-started', deck }] });
  firstEdit.clear();
  const played = {};
  const traitLog = [];
  const fights = [];
  // A first run has nothing to choose, as in the app.
  let run = startRun({ deck, omen, seed, challenge, opening: (kept ? hasFinishedRun(kept) : start === 'complete') && !args.start && args.opening !== 'off' });
  if (run.opening) run = openWith(run);
  // Some Curios can only be judged by starting with them, since the bot can't see what they grow into.
  if (args.start) run = { ...run, relics: args.start.split(',').map((id) => RELIC_POOL.find((r) => r.id === id)) };
  for (;;) {
    note(enterFight(run));
    const hits = [];
    builds.push(buildOf(run));
    run = playFight(run, played, note, hits, weighed);
    fights.push({ index: run.encounterIndex, best: Math.max(...hits), lost: run.phase === 'defeat', playsUsed: fightRulesOf(run).plays - run.turnsLeft, playsLeft: run.turnsLeft, hpLeft: run.enemyHp / enemyOf(run).maxHp, boss: enemyOf(run).isBoss });
    const enemy = enemyOf(run);
    const won = run.phase !== 'defeat';
    for (const t of enemy.traits) traitLog.push([t, won]);
    if (!won) return { cleared: run.encounterIndex, hpLeft: run.enemyHp / enemy.maxHp, traitLog, fights, played, weighed, builds, curios: run.relics.map((r) => r.id), profile, unlocks };
    if (run.phase === 'victory') return { cleared: run.encounters.length, traitLog, fights, played, weighed, builds, curios: run.relics.map((r) => r.id), profile, unlocks };
    run = startFight(shop(run, profile, played));
  }
}

/** One player's runs in a row. They climb the Omens, try the decks they own in turn, and take a challenge now and then. */
function playCareer(index) {
  let profile = newProfile();
  return Array.from({ length: CAREER }, (_, i) => {
    const open = i % 3 === 2 && hasChallenges(profile) ? CHALLENGES.find((c) => !profile.stats.challengeClears?.includes(c.id)) : undefined;
    const setup = open ? { deck: open.deck, omen: 0, challenge: open.id } : { deck: profile.decks[i % profile.decks.length], omen: profile.omen };
    const result = playRun({ ...setup, profile }, paired ? `CAREER-${index + 1}-${i + 1}` : undefined);
    profile = result.profile;
    // The first Omen speaks for Omens as a whole, as it does at the end of a run.
    return { won: result.cleared >= 9, unlocks: result.unlocks.filter((u) => u.id !== 'omens').map((u) => `${u.kind}:${u.id}`) };
  });
}

/** Plays this worker's share: every `step`th run, from the `from`th. */
function playShare({ setup, from, step }) {
  counters = { shaped: 0, available: 0, used: 0, hands: 0, edited: 0, threats: 0, interrupts: 0, answered: 0, shops: 0, bank: 0, interest: 0, pricedOut: 0 };
  const results = [];
  for (let i = from; i < RUNS; i += step) {
    if (paired) sample = createRng(seedToState(`BOT-${i + 1}`)).next;
    results.push([i, CAREER ? playCareer(i) : playRun(setup, paired ? `TABLE-${i + 1}` : undefined)]);
  }
  return { results, counted: counters };
}

let pool;
const workers = () => (pool ??= Array.from({ length: JOBS }, () => new Worker(new URL(import.meta.url), { argv: process.argv.slice(2) })));
const closeWorkers = () => Promise.all((pool ?? []).map((w) => w.terminate()));

const workOn = (worker, share) => new Promise((resolve, reject) => {
  const onMessage = (result) => {
    worker.off('error', onError);
    resolve(result);
  };
  const onError = (error) => {
    worker.off('message', onMessage);
    reject(error);
  };
  worker.once('message', onMessage);
  worker.once('error', onError);
  worker.postMessage(share);
});

/** Every run of a row in order, however many cores shared them, and what was counted along the way. */
async function playRuns(setup) {
  const shares = JOBS === 1
    ? [playShare({ setup, from: 0, step: 1 })]
    : await Promise.all(workers().map((worker, from) => workOn(worker, { setup, from, step: JOBS })));
  const counted = {};
  for (const share of shares) for (const [k, n] of Object.entries(share.counted)) counted[k] = (counted[k] ?? 0) + n;
  return { results: shares.flatMap((s) => s.results).sort((a, b) => a[0] - b[0]).map(([, r]) => r), counted };
}

const share = (n, of) => `${Math.round((n / Math.max(1, of)) * 100)}%`;
const mean = (list, of) => list.reduce((sum, item) => sum + of(item), 0) / Math.max(1, list.length);

/** Whether the player had anything to decide. These are the gates in Docs/CompetitivePlan.md. */
function reportDecisions(results) {
  const weighed = results.flatMap((r) => r.weighed);
  const builds = results.flatMap((r) => r.builds);
  for (const act of [0, 1, 2]) {
    const plays = weighed.filter((w) => w.act === act);
    if (!plays.length) continue;
    const at = builds.filter((b) => b.act === act);
    const times = plays.map((p) => p.times).sort((a, b) => a - b);
    console.log(`    act ${ROMAN[act + 1].padEnd(3)} same cards as with no build ${share(plays.filter((p) => p.sameCards).length, plays.length).padStart(4)}` +
      `   same kind of hand ${share(plays.filter((p) => p.sameKind).length, plays.length).padStart(4)}` +
      `   build multiplies a hit ${times[times.length >> 1].toFixed(1)}×   changed cards ${mean(at, (b) => b.changed).toFixed(1)} of ${mean(at, (b) => b.size).toFixed(0)}` +
      `   levels ${mean(at, (b) => b.levels).toFixed(1)}`);
  }
  const last = results.flatMap((r) => (r.builds[8] ? [r.builds[8]] : []));
  const normals = results.flatMap((r) => r.fights.filter((f) => f.index === 6));
  console.log(`    High Card, Pair and Two Pair ${share(weighed.filter((w) => WEAK_HANDS.has(w.kind)).length, weighed.length)} of plays` +
    `   act III normals won in one ${share(normals.filter((f) => !f.lost && f.playsUsed === 1).length, normals.length)}` +
    `   changed cards at the last boss ${mean(last, (b) => b.changed).toFixed(1)}`);
}

/** A Curio nobody takes isn't in the game. One in most wins is crowding out the rest. */
function reportOffers(counted, mix) {
  const rows = RELIC_POOL.map(({ id, name, cost }) => ({ name, cost, seen: counted[`seen:${id}`] ?? 0, took: counted[`took:${id}`] ?? 0, wins: mix.curios[id] ?? 0 }))
    .sort((a, b) => a.took / Math.max(1, a.seen) - b.took / Math.max(1, b.seen));
  console.log('    Curio                         price  taken when within reach   in wins');
  for (const r of rows) {
    console.log(`    ${r.name.padEnd(28)} ${`$${r.cost}`.padStart(6)}  ${(r.seen ? `${share(r.took, r.seen).padStart(5)} of ${r.seen}` : '    not offered').padEnd(24)} ${share(r.wins, mix.wins).padStart(6)}`);
  }
}

/** How many things the runs of a career end with, and what the busiest and emptiest look like. */
async function reportCareers() {
  const { results: careers } = await playRuns({});
  const spread = (runs) => {
    const part = (from, to) => share(runs.filter((r) => r.unlocks.length >= from && r.unlocks.length <= to).length, runs.length).padStart(5);
    return `${mean(runs, (r) => r.unlocks.length).toFixed(1).padStart(5)}  ${part(0, 0)} ${part(1, 2)} ${part(3, 5)} ${part(6, 9)} ${part(10, Infinity)}   most ${String(Math.max(...runs.map((r) => r.unlocks.length))).padStart(2)}   won ${share(runs.filter((r) => r.won).length, runs.length).padStart(4)}`;
  };
  console.log(`${'Run'.padEnd(10)}  mean      0   1-2   3-5   6-9   10+`);
  const row = (label, from, to) => console.log(`${label.padEnd(10)} ${spread(careers.flatMap((c) => c.slice(from, to)))}`);
  for (let i = 0; i < Math.min(10, CAREER); i++) row(String(i + 1), i, i + 1);
  for (let i = 10; i < CAREER; i += 5) row(`${i + 1} to ${Math.min(CAREER, i + 5)}`, i, i + 5);
  row('First 10', 0, 10);
  row('All', 0, CAREER);
  if (!('finds' in args)) return;
  const found = {};
  for (const career of careers) career.forEach((r, i) => r.unlocks.forEach((id) => { (found[id] ??= []).push(i + 1); }));
  console.log('\nThing found                      careers   typical run');
  for (const [id, runs] of Object.entries(found).sort((a, b) => mean(a[1], Number) - mean(b[1], Number))) {
    console.log(`${id.padEnd(32)} ${share(runs.length, careers.length).padStart(6)}   ${runs.sort((a, b) => a - b)[runs.length >> 1]}`);
  }
}

async function report(label, setup) {
  const { results, counted } = await playRuns(setup);
  const ends = Array.from({ length: 10 }, () => 0);
  const traits = {};
  let closeness = 0;
  const mix = { hands: {}, curios: {}, wins: 0 };
  const tension = SLOTS.map(() => ({ faced: 0, lost: 0, last: 0, first: 0, best: [] }));
  for (const r of results) {
    ends[r.cleared]++;
    for (const [kind, n] of Object.entries(r.played)) mix.hands[kind] = (mix.hands[kind] ?? 0) + n;
    if (r.cleared >= 9) {
      mix.wins++;
      for (const id of r.curios) mix.curios[id] = (mix.curios[id] ?? 0) + 1;
    }
    r.fights.forEach(f => {
      if (f.index >= tension.length) return;
      const t = tension[f.index];
      t.faced++;
      t.best.push(f.best);
      if (f.lost) t.lost++;
      else if (f.playsLeft === 0) t.last++;
      else if (f.playsUsed === 1) t.first++;
    });
    if (r.cleared < 9) closeness += 1 - r.hpLeft;
    for (const [t, won] of r.traitLog) {
      traits[t] ??= { faced: 0, lost: 0 };
      traits[t].faced++;
      if (!won) traits[t].lost++;
    }
  }
  const pct = (n) => `${Math.round((n / RUNS) * 100)}%`.padStart(4);
  const deaths = SLOTS.map((s, i) => (ends[i] ? `${s} ${pct(ends[i]).trim()}` : null)).filter(Boolean).join(', ');
  const losses = RUNS - ends[9];
  const close = losses ? `${Math.round((closeness / losses) * 100)}%` : '–';
  console.log(`${label.padEnd(26)} win ${pct(ends[9])}   losing fights ended ${close.padStart(4)} done   lost at: ${deaths}`);
  if (paired) {
    const c = counted;
    if ('shape-first' in args) console.log(`    first-shop edits in ${c.shaped}/${RUNS} runs, targeted cards in hand on ${c.available} plays, scored on ${c.used}`);
    const perShop = n => (n / Math.max(1, c.shops)).toFixed(2);
    console.log(`    edited card scored on ${c.edited}/${c.hands} plays, threats ${c.threats}, broken ${c.interrupts}, acted ${c.answered}, mean bank ${perShop(c.bank)}, interest ${perShop(c.interest)}, unaffordable first shelves ${c.pricedOut}`);
  }
  if (paired) {
    for (const where of ['normal', 'boss']) {
      const plays = counted[`late:${where}`] ?? 0;
      console.log(`    act III ${where.padEnd(6)} its move would catch the best hand ${share(counted[`asked:${where}`] ?? 0, plays)}, it changed the hand played ${share(counted[`swayed:${where}`] ?? 0, plays)}, and held a stage ${share(counted[`held:${where}`] ?? 0, plays)}   (${plays} plays)`);
    }
    console.log(`    act III discards thrown to answer it ${((counted.tossed ?? 0) / RUNS).toFixed(2)} a run`);
  }
  if (DECISIONS) reportDecisions(results);
  if ('mix' in args || DECISIONS) {
    const total = Object.values(mix.hands).reduce((a, b) => a + b, 0);
    const top = (counts, of, n) => Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, n)
      .map(([id, c]) => `${id} ${Math.round((c / of) * 100)}%`).join(', ');
    console.log(`    ${(total / RUNS).toFixed(1)} plays a run: ${top(mix.hands, total, 10)}`);
    if (mix.wins) console.log(`    carried to a win: ${top(mix.curios, mix.wins, 14)}`);
  }
  if ('offers' in args) reportOffers(counted, mix);
  if ('tension' in args) {
    for (const [i, t] of tension.entries()) {
      if (!t.faced) continue;
      t.best.sort((a, b) => a - b);
      const reach = (p) => `${t.best[Math.floor(p * (t.best.length - 1))].toFixed(1)}×`;
      const part = (n) => share(n, t.faced).padStart(4);
      console.log(`    ${SLOTS[i].padEnd(6)} lost ${part(t.lost)}   won on the last play ${part(t.last)}   won in one ${part(t.first)}   best hit ${reach(0.5)}, top tenth ${reach(0.9)}   (${t.faced})`);
    }
  }
  if ('tension' in args) {
    const fights = results.flatMap((r) => r.fights);
    for (const [name, of] of [['normal', fights.filter((f) => !f.boss)], ['boss', fights.filter((f) => f.boss)]]) {
      const part = (is) => share(of.filter(is).length, of.length).padStart(4);
      // Close is won on the last play, or lost with under a quarter of its health to go.
      console.log(`    ${name.padEnd(6)} easy ${part((f) => !f.lost && f.playsLeft > 1)}   one Play to spare ${part((f) => !f.lost && f.playsLeft === 1)}   close ${part((f) => (f.lost ? f.hpLeft < 0.25 : f.playsLeft < 1))}   lost by far ${part((f) => f.lost && f.hpLeft >= 0.25)}`);
    }
  }
  return traits;
}

if (!isMainThread) parentPort.on('message', (share) => parentPort.postMessage(playShare(share)));
else {
  try {
    console.log(CAREER ? `Curiosa unlocks: ${RUNS} careers of ${CAREER} runs\n` : `Curiosa balance: ${RUNS} bot runs per row\n`);
    if (CAREER) {
      await reportCareers();
    } else if ('challenges' in args) {
      const asked = CHALLENGES.filter((c) => !args.challenges || args.challenges.split(',').includes(c.id));
      for (const start of ['complete', 'fresh']) {
        console.log(start === 'complete' ? 'Everything unlocked' : '\nNothing unlocked yet');
        for (const deck of new Set(asked.map((c) => c.deck))) {
          await report(`  ${deck}`, { deck, omen: 0, start });
          for (const c of asked.filter((c) => c.deck === deck)) await report(`    ${c.name}`, { deck, omen: 0, start, challenge: c.id });
        }
      }
    } else {
      if (ONLY !== 'unlocked') {
        console.log('First run (Vellum, nothing unlocked yet)');
        await report('  Vellum', { deck: 'vellum', omen: 0, start: 'fresh' });
      }

      const allTraits = {};
      for (const omen of ONLY === 'first' ? [] : OMEN_LEVELS) {
        console.log(`\nEverything unlocked, ${omen ? `Omen ${ROMAN[omen]}` : 'no Omen'}`);
        for (const deck of DECK_IDS) {
          const traits = await report(`  ${deck}`, { deck, omen, start: 'complete' });
          for (const [t, v] of Object.entries(traits)) {
            allTraits[t] ??= { faced: 0, lost: 0 };
            allTraits[t].faced += v.faced;
            allTraits[t].lost += v.lost;
          }
        }
      }

      console.log('\nTraits: share of fights lost against the boss with each');
      for (const [t, v] of Object.entries(allTraits).sort((a, b) => b[1].lost / b[1].faced - a[1].lost / a[1].faced)) {
        console.log(`  ${TRAITS[t].name.padEnd(12)} ${Math.round((v.lost / v.faced) * 100)}%  (${v.faced} fights)`);
      }
    }
  } finally {
    await closeWorkers();
  }
}
