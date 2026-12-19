import assert from 'node:assert/strict';
import test from 'node:test';
import { buildFightDeck, createDeckTemplate } from '../src/game/decks.ts';
import { evaluatePokerScore } from '../src/game/pokerEngine.ts';
import {
  applyReagent, canApply, crystalChanges, REAGENTS, REAGENT_LIST, reviseFight, stockApothecary,
} from '../src/game/reagents.ts';

const enemy = (over = {}) => ({
  id: 'bandit', name: 'Bandit', tier: 'normal', act: 0, traits: [], isBoss: false,
  maxHp: 100, weakness: 'frost', resistance: 'arcane', rewardGold: 5, art: '', ...over,
});
const card = (rank, element, extra = {}) => ({ id: `${element}${rank}${extra.treatment ?? ''}`, uid: `u${rank}${element}`, rank, element, ...extra });
const score = (cards) => evaluatePokerScore({
  selectedCards: cards, relics: [], patternLevels: {}, enemy: enemy(), discardsLeft: 0, turnsLeft: 4, gold: 0,
});

test('every deck card has a lasting uid, and each draw a fresh id', () => {
  const deck = createDeckTemplate('vellum');
  assert.equal(new Set(deck.map((c) => c.uid)).size, 52);
  const fight = buildFightDeck(deck, 'vellum', enemy());
  assert.deepEqual(new Set(fight.map((c) => c.uid)), new Set(deck.map((c) => c.uid)));
  assert.ok(fight.every((c) => c.id.startsWith(`${c.uid}-`)));
});

test('treatments score card by card', () => {
  // A plain pair of 5s: 5 base + 2 + 2 power, ×2 Mult.
  assert.deepEqual([score([card(5, 'fire'), card(5, 'nature')]).totalPower, score([card(5, 'fire'), card(5, 'nature')]).totalMult], [9, 2]);
  const etched = score([card(5, 'fire', { treatment: 'etched' }), card(5, 'nature')]);
  assert.equal(etched.totalPower, 9 + 25);
  const runed = score([card(5, 'fire', { treatment: 'runed' }), card(5, 'nature')]);
  assert.equal(runed.totalMult, 6);
  // Crystals score last, so either order is (2 + 4) × 2.
  const before = score([card(5, 'fire', { treatment: 'runed' }), card(5, 'nature', { treatment: 'crystal' })]);
  const after = score([card(5, 'fire', { treatment: 'crystal' }), card(5, 'nature', { treatment: 'runed' })]);
  assert.deepEqual([before.totalMult, after.totalMult], [12, 12]);
  assert.deepEqual(before.cardSteps.map((s) => s.crystal), [undefined, 'crack']);
  const gilded = score([card(5, 'fire', { treatment: 'gilded' }), card(5, 'nature', { treatment: 'gilded' }), card(2, 'frost', { treatment: 'gilded' })]);
  assert.equal(gilded.goldEarned, 2, 'only scoring cards pay');
  assert.equal(score([card(5, 'fire', { treatment: 'crystal', cracked: true })]).cardSteps[0].crystal, 'shatter');
});

test('reagents change the deck by uid', () => {
  const deck = createDeckTemplate('vellum');
  const ace = deck.find((c) => c.rank === 14);
  const two = deck.find((c) => c.rank === 2 && c.element === 'fire');

  const infused = applyReagent(deck, REAGENTS['rime-salts'], [two.uid, ace.uid]);
  assert.equal(infused.template.filter((c) => c.infused).length, 2);
  assert.ok(infused.template.filter((c) => c.infused).every((c) => c.element === 'frost'));

  const whet = applyReagent(deck, REAGENTS.whetstone, [ace.uid, two.uid]);
  assert.deepEqual(whet.changes.map((c) => c.card.rank), [3], 'an Archmage goes no higher');
  assert.equal(canApply(REAGENTS.whetstone, ace), false);

  const burned = applyReagent(deck, REAGENTS.brimstone, [two.uid]);
  assert.equal(burned.template.length, 51);

  const split = applyReagent(deck, REAGENTS.quicksilver, [ace.uid]);
  assert.equal(split.template.length, 53);
  const copy = split.changes[0].card;
  assert.notEqual(copy.uid, ace.uid);
  assert.deepEqual({ ...copy, uid: ace.uid }, ace);

  const glass = applyReagent(deck, REAGENTS['molten-glass'], [ace.uid, two.uid]);
  assert.equal(glass.changes.length, 1, 'Molten Glass treats one card');
  const cracked = crystalChanges(glass.template, [{ uid: ace.uid, crystal: 'crack' }]);
  assert.equal(cracked.template.find((c) => c.uid === ace.uid).cracked, true);
  assert.ok(canApply(REAGENTS['molten-glass'], cracked.template.find((c) => c.uid === ace.uid)), 'fresh glass mends a crack');
  const shattered = crystalChanges(cracked.template, [{ uid: ace.uid, crystal: 'shatter' }]);
  assert.equal(shattered.template.length, 51);
});

test('deck changes reach every drawn copy in the fight', () => {
  const deck = createDeckTemplate('vellum');
  const fight = buildFightDeck(deck, 'vellum', enemy());
  const target = fight[0];
  const reshuffled = { hand: fight.slice(0, 8), deck: [...fight.slice(8), { ...target, id: 'again' }] };
  const { changes } = applyReagent(deck, REAGENTS['rune-ink'], [target.uid]);
  const revised = reviseFight(reshuffled, changes);
  assert.equal(revised.hand[0].treatment, 'runed');
  assert.equal(revised.hand[0].id, target.id);
  assert.equal(revised.deck.find((c) => c.id === 'again').treatment, 'runed');
  const burned = reviseFight(reshuffled, applyReagent(deck, REAGENTS.brimstone, [target.uid]).changes);
  assert.ok(![...burned.hand, ...burned.deck].some((c) => c.uid === target.uid));
  const split = reviseFight(reshuffled, applyReagent(deck, REAGENTS.quicksilver, [target.uid]).changes);
  assert.equal(split.hand.length, 8, 'the copy goes into the draw pile');
  assert.equal(split.deck.length, reshuffled.deck.length + 1);
});

test('on the Nacre Deck a treated card keeps the element on the table', () => {
  const deck = createDeckTemplate('nacre');
  const fight = buildFightDeck(deck, 'nacre', enemy());
  const shown = fight.find((c) => c.element !== deck.find((d) => d.uid === c.uid).element);
  const cards = { hand: [shown], deck: fight.filter((c) => c !== shown) };
  const gilt = reviseFight(cards, applyReagent(deck, REAGENTS['gold-leaf'], [shown.uid], 'nacre').changes);
  assert.deepEqual([gilt.hand[0].element, gilt.hand[0].treatment], [shown.element, 'gilded']);
  const base = deck.find((d) => d.uid === shown.uid).element;
  const salts = REAGENT_LIST.find((r) => r.effect.element === base);
  const fixed = reviseFight(cards, applyReagent(deck, salts, [shown.uid], 'nacre').changes);
  assert.deepEqual([fixed.hand[0].element, fixed.hand[0].infused], [base, true]);
});

test('Nacre keeps infused elements; Elusive keeps changed cards', () => {
  const deck = createDeckTemplate('nacre').map((c) => ({ ...c, element: 'frost', infused: true }));
  assert.ok(buildFightDeck(deck, 'nacre', enemy()).every((c) => c.element === 'frost'));
  const treated = createDeckTemplate('vellum').map((c) => (c.element === 'frost' ? { ...c, treatment: 'etched' } : c));
  assert.equal(buildFightDeck(treated, 'vellum', enemy({ traits: ['elusive'] })).length, 52);
});

test('the Apothecary offers two different reagents', () => {
  for (let i = 0; i < 50; i++) {
    const offers = stockApothecary();
    assert.equal(offers.length, 2);
    assert.notEqual(offers[0].reagent, offers[1].reagent);
    assert.ok(offers.every((o) => o.cost === REAGENTS[o.reagent].cost));
  }
  assert.ok(REAGENT_LIST.every((r) => r.targets >= 1 && r.rule.length > 0));
});
