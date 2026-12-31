import { KEYWORD_GLOSSARY, meaningOf, splitAtHands } from '../src/game/glossary.ts';
import assert from 'node:assert/strict';
import test from 'node:test';
import { RELIC_POOL } from '../src/game/data.ts';
import { buildFightDeck, createDeckTemplate, DECKS } from '../src/game/decks.ts';
import { evaluatePokerScore, POKER_HAND_DEFS } from '../src/game/pokerEngine.ts';
import {
  CURIO_CONDITIONS, DECK_CONDITIONS, STARTING_CURIOS,
} from '../src/game/progress.ts';
import { fightRules, runRules } from '../src/game/rules.ts';
import { damageDealt, mendingHeal, TRAIT_LIST } from '../src/game/traits.ts';
import { createRng } from '../src/game/rng.ts';
import { enemy } from './fixtures.mjs';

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
  const nacre = buildFightDeck(createDeckTemplate('nacre'), 'nacre', createRng(3).next);
  assert.equal(nacre.length, 52);
  assert.equal(new Set(nacre.map(c => c.id)).size, 52);
});

test('fight and run rules combine deck, traits and Omens', () => {
  assert.deepEqual(fightRules(enemy(), 'vellum', 0), { plays: 4, discards: 3, handSize: 8, bitterResistance: false });
  const boss = enemy({ tier: 'boss', isBoss: true });
  assert.deepEqual(fightRules(boss, 'iron', 5), { plays: 3, discards: 2, handSize: 8, bitterResistance: true }, 'the Candle waits for Act II');
  const later = { ...boss, act: 1 };
  assert.deepEqual(fightRules(later, 'iron', 1), { plays: 3, discards: 1, handSize: 8, bitterResistance: false });
  assert.deepEqual(fightRules(later, 'iron', 5), { plays: 3, discards: 1, handSize: 8, bitterResistance: true });
  assert.deepEqual([runRules('reliquary').curioOffers, runRules('reliquary').maxCurios], [2, 4]);
  const marginalia = runRules('marginalia');
  assert.deepEqual([marginalia.tomeCost, marginalia.tomeOffers, marginalia.priceBump], [2, 2, 1]);
  const porcelain = runRules('porcelain');
  assert.deepEqual(
    [porcelain.satchelSize, porcelain.reagentDiscount, porcelain.guaranteedSpecimen, porcelain.priceBump, porcelain.tomeCost],
    [3, 1, true, 1, 4]
  );
});

test('scoring applies Iron, Crownless, Dampening, Fickle, and Exacting', () => {
  const card = (rank, element, id = `${element}${rank}`) => ({ id, rank, element });
  const base = { relics: [], patternLevels: {}, discardsLeft: 0, turnsLeft: 1, gold: 0 };
  const pair = [card(10, 'arcane', 'a'), card(10, 'fire', 'b')];
  const plain = evaluatePokerScore({ ...base, selectedCards: pair, enemy: enemy() });
  assert.equal(plain.cardPower, 20);
  const faces = [card(13, 'fire', 'k1'), card(13, 'frost', 'k2')];
  assert.equal(evaluatePokerScore({ ...base, selectedCards: faces, enemy: enemy({ traits: ['dull'] }) }).cardPower, 0);
  const runedKing = { ...card(13, 'fire', 'rk'), treatment: 'runed' };
  const runedKingScore = evaluatePokerScore({ ...base, selectedCards: [runedKing], enemy: enemy({ traits: ['dull'] }) });
  assert.deepEqual([runedKingScore.cardPower, runedKingScore.cardMult], [0, 1], 'Crownless suppresses treatments on face cards');
  assert.equal(evaluatePokerScore({ ...base, selectedCards: pair, enemy: enemy({ traits: ['dull'] }) }).cardPower, 20);
  assert.equal(evaluatePokerScore({ ...base, selectedCards: pair, enemy: enemy({ traits: ['austere'] }) }).baseMult, 1);
  assert.equal(evaluatePokerScore({ ...base, selectedCards: [card(5, 'fire', 'h')], enemy: enemy({ traits: ['austere'] }) }).baseMult, 1);
  assert.equal(evaluatePokerScore({ ...base, selectedCards: pair, enemy: enemy(), multScale: 1.5 }).baseMult, 3);
  assert.equal(damageDealt(enemy({ traits: ['armored'] }), 500), 40);
  assert.equal(mendingHeal(enemy({ traits: ['mending'] }), ['arcane']), 10);

  const eightPair = [card(8, 'fire', 'e1'), card(8, 'nature', 'e2')];
  const normalPair = evaluatePokerScore({ ...base, selectedCards: eightPair, enemy: enemy() });
  const ficklePair = evaluatePokerScore({ ...base, selectedCards: eightPair, enemy: enemy({ traits: ['fickle'] }), fightHands: ['pair'] });
  assert.equal(ficklePair.finalDamage, Math.round(normalPair.finalDamage * 0.5));
  const exactingPair = evaluatePokerScore({ ...base, selectedCards: eightPair, enemy: enemy({ traits: ['exacting'] }) });
  assert.equal(exactingPair.finalDamage, Math.round(normalPair.finalDamage * 0.5));
});

test('each resisted card costs more until half of the hand is left, or a quarter in a Bitter Tide', () => {
  const base = { relics: [], patternLevels: {}, discardsLeft: 0, turnsLeft: 1, gold: 0, enemy: enemy() };
  const score = (bitterResistance, elements) => evaluatePokerScore({ ...base, bitterResistance, selectedCards: elements.map((element, i) => ({ id: `c${i}`, rank: 10, element })) }).elementalMult;
  const cards = [1, 2, 3, 5].map((n) => Array(n).fill('arcane'));
  assert.deepEqual(cards.map((c) => score(false, c)), [0.75, 0.5, 0.5, 0.5]);
  assert.deepEqual(cards.map((c) => score(true, c)), [0.5, 0.25, 0.25, 0.25]);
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
