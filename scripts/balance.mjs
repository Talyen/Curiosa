// Plays whole runs with a simple bot and reports how far it gets.
//
//   npm run balance                      every deck at Omen 0 and V, plus a new player's first run
//   npm run balance -- --runs=400        more runs per row (slower, steadier)
//   npm run balance -- --decks=iron --omens=0,3
//
// The bot plays the highest-damage hand, discards when a weak hand won't win in time, buys
// the rarest Curio it can afford and studies Tomes for the hands it plays most. A careful player
// does better, so read its win rate as a floor and compare rows, not absolute numbers.

import { pickRandomShopRelics, RELIC_POOL } from '../src/game/data.ts';
import { buildFightDeck, createDeckTemplate, DECKS } from '../src/game/decks.ts';
import { createEncounters } from '../src/game/enemies.ts';
import { evaluatePokerScore, POKER_HAND_ORDER } from '../src/game/pokerEngine.ts';
import { STARTING_CURIOS } from '../src/game/progress.ts';
import { fightRules, ROMAN, runRules } from '../src/game/rules.ts';
import { damageDealt, mendingHeal, TRAITS } from '../src/game/traits.ts';

const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')));
const RUNS = Number(args.runs ?? 150);
const DECK_IDS = args.decks && args.decks !== 'all' ? args.decks.split(',') : DECKS.map((d) => d.id);
const OMEN_LEVELS = (args.omens ?? '0,5').split(',').map(Number);

const RARITY = { common: 0, uncommon: 1, rare: 2 };
const WEAK_HANDS = new Set(['high_card', 'pair', 'two_pair']);
const SLOTS = ['I·N', 'I·E', 'I·B', 'II·N', 'II·E', 'II·B', 'III·N', 'III·E', 'III·B'];

function* subsets(hand) {
  for (let mask = 1; mask < 1 << hand.length; mask++) {
    let bits = 0;
    for (let m = mask; m; m &= m - 1) bits++;
    if (bits <= 5) yield hand.filter((_, i) => mask & (1 << i));
  }
}

function bestPlay(hand, ctx) {
  let best = null;
  for (const cards of subsets(hand)) {
    const score = evaluatePokerScore({ ...ctx, selectedCards: cards });
    if (!best || score.finalDamage > best.score.finalDamage) best = { cards, score };
  }
  return best;
}

function playFight(run, enemy, trophies) {
  const limits = fightRules(enemy, run.deck, run.omen);
  const pile = buildFightDeck(run.template, run.deck, enemy);
  const draw = (n) => {
    if (pile.length < n) pile.push(...buildFightDeck(run.template, run.deck, enemy));
    return pile.splice(0, n);
  };
  let hand = draw(limits.handSize);
  let hp = enemy.maxHp;
  let discards = limits.discards;
  let discarded = 0;

  for (let plays = limits.plays; plays > 0; plays--) {
    const ctx = () => ({
      relics: run.relics, patternLevels: run.levels, enemy, discardsLeft: discards, turnsLeft: plays,
      gold: run.gold, multScale: run.rules.multScale, bitterResistance: run.rules.bitterResistance,
      playsTotal: limits.plays, cardsDiscarded: discarded, trophies,
    });
    let best = bestPlay(hand, ctx());
    while (discards > 0 && WEAK_HANDS.has(best.score.patternKey) && best.score.finalDamage * plays < hp) {
      const scoring = new Set(best.score.scoringIds);
      const toss = hand.filter((c) => !scoring.has(c.id)).sort((a, b) => a.rank - b.rank).slice(0, 5);
      if (!toss.length) break;
      discards--;
      discarded += toss.length;
      hand = hand.filter((c) => !toss.includes(c)).concat(draw(toss.length));
      best = bestPlay(hand, ctx());
    }
    run.played[best.score.patternKey] = (run.played[best.score.patternKey] ?? 0) + 1;
    const dealt = damageDealt(enemy, best.score.finalDamage);
    if (dealt >= hp) return { won: true, playsLeft: plays - 1 };
    hp -= dealt;
    const scoringEls = best.cards.filter((c) => best.score.scoringIds.includes(c.id)).map((c) => c.element);
    hp = Math.min(enemy.maxHp, hp + mendingHeal(enemy, scoringEls));
    hand = hand.filter((c) => !best.cards.includes(c)).concat(draw(best.cards.length));
  }
  return { won: false, hpLeft: hp / enemy.maxHp };
}

function shop(run, pool, tomes) {
  const priced = (r) => ({ ...r, cost: r.cost + run.rules.priceBump });
  let offers = pickRandomShopRelics(run.relics.map((r) => r.id), run.rules.curioOffers, pool).map(priced);
  const buyCurios = () => {
    for (const r of [...offers].sort((a, b) => RARITY[b.rarity] - RARITY[a.rarity] || b.cost - a.cost)) {
      if (run.relics.length >= run.rules.maxCurios || r.cost > run.gold) continue;
      run.gold -= r.cost;
      run.relics.push(r);
      offers = offers.filter((o) => o !== r);
    }
  };
  buyCurios();
  if (run.relics.length < run.rules.maxCurios && run.gold >= run.rules.rerollCost + 6) {
    run.gold -= run.rules.rerollCost;
    offers = pickRandomShopRelics(run.relics.map((r) => r.id), run.rules.curioOffers, pool).map(priced);
    buyCurios();
  }
  if (!tomes) return;
  const favorites = Object.entries(run.played).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k]) => k);
  const kinds = POKER_HAND_ORDER.filter((k) => k !== 'high_card').sort(() => Math.random() - 0.5).slice(0, run.rules.tomeOffers);
  for (const kind of kinds) {
    if (favorites.includes(kind) && run.gold >= run.rules.tomeCost) {
      run.gold -= run.rules.tomeCost;
      run.levels[kind] = (run.levels[kind] ?? 1) + 1;
    }
  }
}

function playRun({ deck, omen, pool, tomes, traits }) {
  const rules = runRules(deck, omen);
  const run = {
    deck, omen, rules, gold: 4, played: {},
    template: createDeckTemplate(deck),
    relics: deck === 'reliquary'
      ? [RELIC_POOL.filter((r) => r.rarity === 'common' && pool.includes(r.id))[0]].filter(Boolean)
      : [],
    levels: {},
  };
  const lineup = createEncounters(Math.random, { traits, omen });
  const traitLog = [];
  for (const [i, enemy] of lineup.entries()) {
    const trophies = lineup.slice(0, i).filter((e) => e.tier !== 'normal').length;
    const result = playFight(run, enemy, trophies);
    for (const t of enemy.traits) traitLog.push([t, result.won]);
    if (!result.won) return { cleared: i, hpLeft: result.hpLeft, traitLog };
    if (i === lineup.length - 1) return { cleared: 9, traitLog };
    run.gold += enemy.rewardGold + result.playsLeft;
    shop(run, pool, tomes);
  }
}

function report(label, setup) {
  const ends = new Array(10).fill(0);
  const traits = {};
  let closeness = 0;
  for (let i = 0; i < RUNS; i++) {
    const r = playRun(setup);
    ends[r.cleared]++;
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
  return traits;
}

console.log(`Curiosa balance: ${RUNS} bot runs per row\n`);
console.log('First run (Vellum, starting Curios, no Tomes or traits)');
report('  Vellum', { deck: 'vellum', omen: 0, pool: STARTING_CURIOS, tomes: false, traits: false });

const allTraits = {};
const everything = RELIC_POOL.map((r) => r.id);
for (const omen of OMEN_LEVELS) {
  console.log(`\nEverything unlocked, ${omen ? `Omen ${ROMAN[omen]}` : 'no Omen'}`);
  for (const deck of DECK_IDS) {
    const traits = report(`  ${deck}`, { deck, omen, pool: everything, tomes: true, traits: true });
    for (const [t, v] of Object.entries(traits)) {
      allTraits[t] ??= { faced: 0, lost: 0 };
      allTraits[t].faced += v.faced;
      allTraits[t].lost += v.lost;
    }
  }
}

console.log('\nTraits: share of fights lost when the enemy had the trait');
for (const [t, v] of Object.entries(allTraits).sort((a, b) => b[1].lost / b[1].faced - a[1].lost / a[1].faced)) {
  console.log(`  ${TRAITS[t].name.padEnd(12)} ${Math.round((v.lost / v.faced) * 100)}%  (${v.faced} fights)`);
}
