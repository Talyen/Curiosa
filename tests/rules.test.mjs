import { KEYWORD_GLOSSARY, meaningOf, splitAtHands } from '../src/game/glossary.ts';
import assert from 'node:assert/strict';
import test from 'node:test';
import { RELIC_POOL } from '../src/game/data.ts';
import { buildFightDeck, createDeckTemplate, DECKS } from '../src/game/decks.ts';
import { evaluatePokerScore, POKER_HAND_DEFS } from '../src/game/pokerEngine.ts';
import {
  applyEvent, CURIO_CONDITIONS, DECK_CONDITIONS, newProfile, parseProfile, STARTING_CURIOS,
} from '../src/game/progress.ts';
import { fightRules, MAX_OMEN, runRules } from '../src/game/rules.ts';
import { damageDealt, mendingHeal, TRAIT_LIST } from '../src/game/traits.ts';
import { createRng } from '../src/game/rng.ts';
import { curio, enemy } from './fixtures.mjs';

test('every Curio and deck is either available from the start or has one condition', () => {
  const sources = [...STARTING_CURIOS, ...CURIO_CONDITIONS.map(c => c.id)];
  assert.deepEqual(sources.sort(), RELIC_POOL.map(r => r.id).sort());
  assert.deepEqual(DECK_CONDITIONS.map(c => c.id).sort(), DECKS.map(d => d.id).filter(id => id !== 'vellum').sort());
});

test('deck templates', () => {
  assert.equal(createDeckTemplate('vellum').length, 52);
  const lode = createDeckTemplate('lodestone', createRng(1).next);
  assert.equal(lode.length, 52);
  const counts = {};
  for (const c of lode) counts[c.element] = (counts[c.element] ?? 0) + 1;
  assert.equal(Math.max(...Object.values(counts)), 18);
  const attuned = createDeckTemplate('lodestone', createRng(2).next, 'frost');
  assert.equal(attuned.filter(c => c.element === 'frost').length, 18);
  const nacre = buildFightDeck(createDeckTemplate('nacre'), 'nacre', enemy(), createRng(3).next);
  assert.equal(nacre.length, 52);
  assert.equal(new Set(nacre.map(c => c.id)).size, 52);
  const elusive = buildFightDeck(createDeckTemplate('vellum'), 'vellum', enemy({ traits: ['elusive'] }), createRng(4).next);
  assert.equal(elusive.filter(c => c.element === 'frost').length, 7);
});

test('fight and run rules combine deck, traits and Omens', () => {
  assert.deepEqual(fightRules(enemy(), 'vellum', 0), { plays: 4, discards: 3, handSize: 8, bitterResistance: false });
  const boss = enemy({ tier: 'boss', isBoss: true, traits: ['fleeting'] });
  assert.deepEqual(fightRules(boss, 'iron', 5), { plays: 2, discards: 1, handSize: 8, bitterResistance: true }, 'both Omens apply in Act I');
  const later = { ...boss, act: 1 };
  assert.deepEqual(fightRules(later, 'iron', 1), { plays: 2, discards: 1, handSize: 8, bitterResistance: false });
  assert.deepEqual(fightRules(later, 'iron', 5), { plays: 2, discards: 1, handSize: 8, bitterResistance: true });
  assert.equal(fightRules(enemy({ traits: ['crowding', 'relentless'] }), 'vellum', 0).handSize, 7);
  assert.deepEqual([runRules('reliquary', 0).curioOffers, runRules('reliquary', 0).maxCurios], [2, 4]);
  const coin = (omen) => [runRules('vellum', omen).tomeCost, runRules('vellum', omen).rerollCost, runRules('vellum', omen).priceBump];
  assert.deepEqual([coin(2), coin(3)], [[4, 2, 0], [4, 2, 1]]);
  const marginalia = runRules('marginalia', 0);
  assert.deepEqual([marginalia.tomeCost, marginalia.tomeOffers, marginalia.priceBump], [2, 3, 1]);
  const porcelain = runRules('porcelain', 0);
  assert.deepEqual(
    [porcelain.satchelSize, porcelain.reagentDiscount, porcelain.guaranteedSpecimen, porcelain.priceBump, porcelain.tomeCost],
    [3, 1, true, 1, 4]
  );
});

test('scoring applies Iron, Warded and Thick Hide', () => {
  const card = (rank, element, id = `${element}${rank}`) => ({ id, rank, element });
  const base = { relics: [], patternLevels: {}, discardsLeft: 0, turnsLeft: 1, gold: 0 };
  const pair = [card(10, 'arcane', 'a'), card(10, 'fire', 'b')];
  const plain = evaluatePokerScore({ ...base, selectedCards: pair, enemy: enemy() });
  assert.equal(plain.cardPower, 20);
  assert.equal(evaluatePokerScore({ ...base, selectedCards: pair, enemy: enemy({ traits: ['warded'] }) }).cardPower, 10);
  assert.equal(evaluatePokerScore({ ...base, selectedCards: pair, enemy: enemy({ traits: ['thick-hide'] }) }).cardPower, 0);
  const faces = [card(13, 'fire', 'k1'), card(13, 'frost', 'k2')];
  assert.equal(evaluatePokerScore({ ...base, selectedCards: faces, enemy: enemy({ traits: ['dull'] }) }).cardPower, 0);
  const runedKing = { ...card(13, 'fire', 'rk'), treatment: 'runed' };
  const runedKingScore = evaluatePokerScore({ ...base, selectedCards: [runedKing], enemy: enemy({ traits: ['dull'] }) });
  assert.deepEqual([runedKingScore.cardPower, runedKingScore.cardMult], [0, 1], 'Crownless suppresses treatments on face cards');
  const etchedResisted = { ...card(10, 'arcane', 'ea'), treatment: 'etched' };
  assert.equal(evaluatePokerScore({ ...base, selectedCards: [etchedResisted], enemy: enemy({ traits: ['warded'] }) }).cardPower, 0, 'Warded suppresses treatments on resisted cards');
  assert.equal(evaluatePokerScore({ ...base, selectedCards: pair, enemy: enemy({ traits: ['dull'] }) }).cardPower, 20);
  assert.equal(evaluatePokerScore({ ...base, selectedCards: pair, enemy: enemy({ traits: ['austere'] }) }).baseMult, 1);
  assert.equal(evaluatePokerScore({ ...base, selectedCards: [card(5, 'fire', 'h')], enemy: enemy({ traits: ['austere'] }) }).baseMult, 1);
  assert.equal(evaluatePokerScore({ ...base, selectedCards: pair, enemy: enemy(), multScale: 1.5 }).baseMult, 3);
  assert.equal(damageDealt(enemy({ traits: ['armored'] }), 500), 40);
  assert.equal(mendingHeal(enemy({ traits: ['mending'] }), ['arcane']), 10);
});

test('each resisted card costs more until a quarter of the hand is left', () => {
  const base = { relics: [], patternLevels: {}, discardsLeft: 0, turnsLeft: 1, gold: 0, enemy: enemy() };
  const hand = (...elements) => evaluatePokerScore({ ...base, selectedCards: elements.map((element, i) => ({ id: `c${i}`, rank: 10, element })) }).elementalMult;
  assert.deepEqual([
    hand('arcane'), hand('arcane', 'arcane'), hand('arcane', 'arcane', 'arcane'), hand('arcane', 'arcane', 'arcane', 'arcane'),
  ], [0.75, 0.5, 0.25, 0.25]);
});

test('new Curios read the run and fight from the scoring context', () => {
  const card = (rank, element, id = `${element}${rank}`) => ({ id, rank, element });
  const base = { patternLevels: {}, discardsLeft: 0, turnsLeft: 4, gold: 0, playsTotal: 4, enemy: enemy() };
  const mult = (relics, extra = {}, cards = [card(5, 'arcane')]) =>
    evaluatePokerScore({ ...base, relics, selectedCards: cards, ...extra }).totalMult;
  assert.equal(mult([curio('ward-breaker')]), 1);
  assert.equal(mult([curio('collectors-loupe')]), 5);
  assert.equal(mult([curio('collectors-loupe')], {}, [card(6, 'arcane')]), 1);
  const pair = [card(9, 'fire', 'a'), card(9, 'frost', 'b')];
  assert.equal(mult([curio('mimics-tooth')], {}, pair), 2);
  assert.equal(mult([curio('mimics-tooth')], {}, [...pair, card(9, 'nature', 'c')]), 4);
  const arcaneTrip = [card(9, 'arcane', 'a'), card(9, 'arcane', 'b'), card(9, 'fire', 'c')];
  assert.equal(mult([curio('astral-astrolabe')], {}, arcaneTrip), 4);
  const arcaneFlush = [2, 4, 6, 8, 10].map((r, i) => card(r, i % 2 ? 'frost' : 'arcane', `af${i}`));
  assert.equal(mult([curio('astral-astrolabe')], {}, arcaneFlush), 5);
  const stone = { ...card(5, 'fire', 'f1'), treatment: 'fossil' };
  assert.equal(evaluatePokerScore({ ...base, relics: [curio('amber-matrix')], selectedCards: [stone] }).cardPower, 100);
  assert.equal(mult([curio('chimera-crest')], {}, [{ ...card(5, 'fire', 'c1'), treatment: 'chimera' }]), 1);
  const bare = evaluatePokerScore({ ...base, relics: [], selectedCards: pair, heldCards: [{ ...card(9, 'frost', 't1'), treatment: 'talisman' }] });
  const cord = evaluatePokerScore({
    ...base,
    relics: [curio('velvet-cord')],
    selectedCards: pair,
    heldCards: [{ ...card(9, 'frost', 't1'), treatment: 'talisman' }],
  });
  assert.equal(cord.totalPower - bare.totalPower, 0);
  assert.equal(cord.totalMult - bare.totalMult, 4);
});

test('retrigger, scaling xMult, elemental rule-bender Curios, and behavioral traits work', () => {
  const card = (rank, element, extra = {}) => ({ id: `${element}${rank}${extra.treatment ?? ''}`, rank, element, ...extra });
  const base = { patternLevels: {}, discardsLeft: 0, turnsLeft: 4, gold: 0, playsTotal: 4, enemy: enemy() };

  // Brass Metronome retriggers every second scoring card; Royal Summons retriggers Face cards.
  const metro = evaluatePokerScore({ ...base, relics: [curio('metronome')], selectedCards: [card(10, 'nature'), card(10, 'fire', { treatment: 'runed' })] });
  assert.equal(metro.cardSteps.length, 3);
  assert.equal(metro.totalMult, 2 + 4 + 4);

  const bell = evaluatePokerScore({
    ...base,
    relics: [curio('court-mirror')],
    selectedCards: [card(13, 'fire'), card(13, 'nature')],
  });
  assert.equal(bell.cardSteps.length, 4);

  // Scaling xMult Curios.
  assert.equal(evaluatePokerScore({ ...base, relics: [curio('prism-shard')], selectedCards: [card(5, 'fire')], shatters: 4 }).totalMult, 2.2);
  assert.equal(evaluatePokerScore({ ...base, relics: [curio('alchemists-mortar')], selectedCards: [card(5, 'fire')], reagentsUsed: 5 }).totalMult, 2.5);
  assert.equal(evaluatePokerScore({ ...base, relics: [curio('wager-coin')], selectedCards: [card(5, 'fire')], wagersWon: 2 }).totalMult, 1.8);

  // Ward Breaker turns Resisted cards into Weakness hits.
  const breaker = evaluatePokerScore({ ...base, relics: [curio('ward-breaker')], selectedCards: [card(5, 'arcane'), card(5, 'arcane', { id: 'a2' })] });
  assert.equal(breaker.elementalMult, 1.5);
  assert.equal(breaker.hitWeakness, true);
  assert.equal(breaker.hitResistance, false);

  // Tuning Fork repeats the matching card without doubling weakness.
  const fork = evaluatePokerScore({ ...base, relics: [curio('resonant-tuning-fork')], selectedCards: [card(5, 'frost'), card(5, 'frost', { id: 'f2' })] });
  assert.equal(fork.elementalMult, 1.5);
  assert.equal(fork.cardSteps.length, 3);
  const nullP = evaluatePokerScore({ ...base, relics: [curio('null-prism')], selectedCards: [card(5, 'arcane'), card(5, 'arcane', { id: 'a2' })] });
  assert.equal(nullP.elementalMult, 1);

  // Fickle and Exacting halve damage when triggered.
  const normalPair = evaluatePokerScore({ ...base, relics: [], selectedCards: [card(8, 'fire'), card(8, 'nature')] });
  const ficklePair = evaluatePokerScore({ ...base, relics: [], selectedCards: [card(8, 'fire'), card(8, 'nature')], enemy: enemy({ traits: ['fickle'] }), fightHands: ['pair'] });
  assert.equal(ficklePair.finalDamage, Math.round(normalPair.finalDamage * 0.5));
  const exactingPair = evaluatePokerScore({ ...base, relics: [], selectedCards: [card(8, 'fire'), card(8, 'nature')], enemy: enemy({ traits: ['exacting'] }) });
  assert.equal(exactingPair.finalDamage, Math.round(normalPair.finalDamage * 0.5));
});

test('unlocks add options only, and Omens open one at a time', () => {
  const second = { type: 'fight-won', tier: 'normal', second: true, lethalCards: 2, playsLeft: 1, discardsLeft: 1, allWeakness: false };
  let p = applyEvent(newProfile(), second).profile;
  assert.deepEqual(p.mechanics, ['apothecary']);
  let r = applyEvent(p, { type: 'fight-won', tier: 'boss', lethalCards: 1, playsLeft: 2, discardsLeft: 1, allWeakness: false });
  assert.deepEqual(r.unlocked.map(u => u.id).sort(), ['imperial', 'iron', 'lone-wolf', 'tomes']);
  assert.ok(!applyEvent(p, { ...second, second: false, allWeakness: true }).profile.decks.includes('nacre'), 'an opening fight brings no deck');
  assert.ok(applyEvent(p, { ...second, second: false, tier: 'boss', allWeakness: true }).profile.decks.includes('nacre'));
  p = r.profile;
  r = applyEvent(p, { type: 'run-won', deck: 'vellum', omen: 0 });
  assert.deepEqual(r.unlocked.map(u => u.id), ['lodestone', 'midnight', 'hearth', 'mulberry'], 'a first win adds one deck and cosmetic tables');
  const lost = { type: 'run-lost', deck: 'vellum', omen: 0, act: 1, bestDamage: 9 };
  assert.deepEqual(applyEvent(r.profile, { ...lost, act: 4, endless: true }).unlocked, [], 'the same run, played on');
  assert.deepEqual(applyEvent(r.profile, { type: 'run-won', deck: 'vellum', omen: 0 }).unlocked.map(u => u.id), ['traits']);
  r = applyEvent(r.profile, lost);
  assert.deepEqual(r.unlocked.map(u => u.id), ['traits'], 'a loss moves things on too');
  assert.deepEqual(applyEvent(r.profile, lost).unlocked, []);
  assert.equal(applyEvent(r.profile, { type: 'run-won', deck: 'iron', omen: 3 }).profile.omen, 1, 'a Daily Deal can’t skip Omens');
  r = applyEvent(r.profile, { type: 'run-won', deck: 'vellum', omen: 0 });
  assert.deepEqual(r.unlocked.map(u => u.id), ['omens', '1']);
  assert.equal(r.profile.omen, 1);
  p = r.profile;
  assert.equal(applyEvent(p, { type: 'run-won', deck: 'vellum', omen: 0 }).profile.omen, 1);
  for (let i = 1; i <= MAX_OMEN + 1; i++) p = applyEvent(p, { type: 'run-won', deck: 'iron', omen: p.omen }).profile;
  assert.equal(p.omen, MAX_OMEN);
  assert.equal(p.stats.deckBestOmen?.vellum, 0);
  assert.equal(p.stats.deckBestOmen?.iron, MAX_OMEN);
  assert.ok(applyEvent(p, { type: 'holdings', curios: 0, gold: 0, tomes: 0, changed: 8 }).profile.decks.includes('porcelain'));
  assert.deepEqual(parseProfile(JSON.parse(JSON.stringify(p))), p);
  assert.deepEqual(parseProfile({ version: 9 }), newProfile());
});

test('every trait reads plainly for one enemy and for any', () => {
  for (const trait of TRAIT_LIST) {
    for (const rule of [trait.rule(), trait.rule(enemy())]) {
      const plain = rule.replace(/\{[brgek]:([^}]+)\}/g, '$1');
      assert.match(plain, /^[A-Z0-9][^{}]+$/);
      assert.doesNotMatch(plain, /\.(?!\d)|[;:]/);
    }
    assert.doesNotMatch(trait.rule(), /undefined|Fire|Frost|Nature|Arcane/);
  }
});

test('six special words are the limit, and every one is in use', () => {
  const words = Object.keys(KEYWORD_GLOSSARY);
  assert.ok(words.length <= 6, 'a new word has to take the place of an old one');
  const rules = RELIC_POOL.map((r) => r.description).join(' ');
  for (const word of words) assert.ok(rules.includes(`{k:${word}}`), `${word} is defined but no Curio uses it`);
  assert.equal(meaningOf('Talismans').term, 'Talisman');
  assert.equal(meaningOf('Curio'), undefined);
  assert.doesNotMatch(rules, /\bruns?\b|quenched/i, 'a run is the whole game');
});

test('reminders explain new treatments without repeating unrelated scoring rules', () => {
  assert.match(meaningOf('Talisman').note, /red.thread.*on that play, before Curios/);
  assert.match(meaningOf('Crystal').note, /Shatters/);
  assert.equal(meaningOf('Gilded'), undefined);
  assert.equal(meaningOf('Fossil'), undefined);
  for (const relic of RELIC_POOL) {
    const terms = new Set([...relic.description.matchAll(/\{k:([^}]+)\}/g)]
      .map((match) => meaningOf(match[1])?.term).filter(Boolean));
    assert.ok(terms.size <= 1, relic.name);
  }
});

test('a poker hand is known by name wherever a rule says it', () => {
  const hands = (text) => splitAtHands(text).filter((_, i) => i % 2);
  for (const { name } of Object.values(POKER_HAND_DEFS)) assert.deepEqual(hands(`Tome of ${name}.`), [name]);
  assert.deepEqual(hands('Flushes and Straights need only 4 cards.'), ['Flushes', 'Straights']);
  assert.deepEqual(hands('High Card and Pair lose card Power.'), ['High Card', 'Pair']);
  assert.deepEqual(hands('Fire pairs with Frost. Secret hand.'), []);
  assert.deepEqual(RELIC_POOL.flatMap((r) => hands(r.name)), [], 'a Curio must not be taken for a hand');
});
