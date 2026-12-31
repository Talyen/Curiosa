import assert from 'node:assert/strict';
import test from 'node:test';
import { createRng } from '../src/game/rng.ts';
import { buildFightDeck, createDeckTemplate } from '../src/game/decks.ts';
import { evaluatePokerScore } from '../src/game/pokerEngine.ts';
import {
  applyReagent, canApply, crystalChanges, REAGENTS, REAGENT_LIST, reviseFight, STARTING_REAGENTS, stockApothecary, stockSpecimen,
} from '../src/game/reagents.ts';
import { cardChanges, PINS, treatmentEffects, TREATMENTS } from '../src/game/treatments.ts';
import { applyFromSatchel } from '../src/game/run.ts';
import { curio, enemy } from './fixtures.mjs';
import { begin, ordinary } from './run-fixtures.mjs';

const card = (rank, element, extra = {}) => ({ id: `${element}${rank}${extra.treatment ?? ''}`, uid: `u${rank}${element}`, rank, element, ...extra });
const score = (cards, extra = {}) => evaluatePokerScore({
  selectedCards: cards, relics: [], patternLevels: {}, enemy: enemy(), discardsLeft: 0, turnsLeft: 4, gold: 0, ...extra,
});

test('every deck card has a lasting uid, and each draw a fresh id', () => {
  const deck = createDeckTemplate('vellum');
  assert.equal(new Set(deck.map((c) => c.uid)).size, 52);
  const fight = buildFightDeck(deck, 'vellum', enemy(), createRng(41).next);
  assert.deepEqual(new Set(fight.map((c) => c.uid)), new Set(deck.map((c) => c.uid)));
  const again = buildFightDeck(deck, 'vellum', enemy(), createRng(42).next);
  assert.equal(new Set([...fight, ...again].map(c => c.id)).size, 104);
});

test('treatments score card by card', () => {
  // A plain pair of 5s: 5 base + 5 + 5 power, ×2 Mult.
  assert.deepEqual([score([card(5, 'fire'), card(5, 'nature')]).totalPower, score([card(5, 'fire'), card(5, 'nature')]).totalMult], [15, 2]);
  const etched = score([card(5, 'fire', { treatment: 'etched' }), card(5, 'nature')]);
  assert.equal(etched.totalPower, 15 + 25);
  const runed = score([card(5, 'fire', { treatment: 'runed' }), card(5, 'nature')]);
  assert.equal(runed.totalMult, 6);
  // Cards score left to right in hand order: Runed before Crystal is (2 + 4) × 2 = 12, Crystal before Runed is 2 × 2 + 4 = 8.
  const before = score([card(5, 'fire', { treatment: 'runed' }), card(5, 'nature', { treatment: 'crystal' })]);
  const after = score([card(5, 'fire', { treatment: 'crystal' }), card(5, 'nature', { treatment: 'runed' })]);
  assert.deepEqual([before.totalMult, after.totalMult], [12, 8]);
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
  const fight = buildFightDeck(deck, 'vellum', enemy(), createRng(41).next);
  const target = fight[0];
  const reshuffled = { hand: fight.slice(0, 8), deck: [...fight.slice(8), { ...target, id: 'again' }] };
  const { changes } = applyReagent(deck, REAGENTS['rune-ink'], [target.uid]);
  const revised = reviseFight(reshuffled, changes);
  assert.equal(revised.hand[0].treatment, 'runed');
  assert.equal(revised.hand[0].id, target.id);
  assert.equal(revised.deck.find((c) => c.id === 'again').treatment, 'runed');
  const burned = reviseFight(reshuffled, applyReagent(deck, REAGENTS.brimstone, [target.uid]).changes);
  assert.ok(![...burned.hand, ...burned.deck].some((c) => c.uid === target.uid));
  const split = reviseFight(reshuffled, applyReagent(deck, REAGENTS.quicksilver, [target.uid]).changes, createRng(1).next);
  assert.equal(split.hand.length, 8, 'the copy goes into the draw pile');
  assert.equal(split.deck.length, reshuffled.deck.length + 1);
});

test('on the Nacre Deck a treated card keeps the element on the table', () => {
  const deck = createDeckTemplate('nacre');
  const fight = buildFightDeck(deck, 'nacre', enemy(), createRng(41).next);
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
  assert.ok(buildFightDeck(deck, 'nacre', enemy(), createRng(42).next).every((c) => c.element === 'frost'));
  const treated = createDeckTemplate('vellum').map((c) => (c.element === 'frost' ? { ...c, treatment: 'etched' } : c));
  assert.equal(buildFightDeck(treated, 'vellum', enemy({ traits: ['elusive'] }), createRng(43).next).length, 52);
});

test('the Apothecary offers two different reagents', () => {
  const known = ['whetstone', 'gold-leaf'];
  const offers = stockApothecary(known, () => 0);
  assert.deepEqual(offers.map(o => o.reagent).sort(), known.sort());
  for (const o of offers) assert.equal(o.cost, REAGENTS[o.reagent].cost);
  const limited = stockApothecary(['gold-leaf'], () => 0, 3, 10);
  assert.deepEqual(limited.map(o => [o.reagent, o.cost]), [['gold-leaf', 1]]);
});

test('a Fossil scores with any hand but never helps form one', () => {
  const fossil = card(5, 'fire', { treatment: 'fossil' });
  const pair = score([card(5, 'nature'), card(5, 'fire'), fossil]);
  assert.deepEqual([pair.patternKey, pair.cardPower], ['pair', 5 + 5 + 50]);
  const four = [2, 4, 6, 8].map((r) => card(r, 'fire'));
  assert.equal(score([...four, fossil]).patternKey, 'high_card');
  assert.deepEqual([score([fossil]).patternKey, score([fossil]).totalPower], ['high_card', 53]);
  assert.equal(score([card(5, 'nature'), fossil], { enemy: enemy({ traits: ['thick-hide'] }) }).cardPower, 50);
});

test('a Chimera completes flushes, strikes weaknesses and is never resisted', () => {
  const chimera = card(9, 'arcane', { treatment: 'chimera' });
  const four = [2, 4, 6, 8].map((r) => card(r, 'fire'));
  assert.equal(score([...four, chimera]).patternKey, 'flush');
  const alone = score([chimera]); // Its own element, Arcane, is resisted.
  assert.deepEqual([alone.elementalMult, alone.hitWeakness, alone.hitResistance], [1.25, true, false]);
  assert.equal(score([chimera], { enemy: enemy({ traits: ['warded'] }) }).cardPower, 9);
  const lens = { relics: [curio('prismatic-lens')] };
  assert.equal(score([chimera], lens).totalMult, 4, 'it stands in for one element, not four');
  assert.equal(score([card(9, 'fire'), card(9, 'frost'), chimera], lens).totalMult, 13);
});

test('a Talisman multiplies from the hand, not from play', () => {
  const charm = card(3, 'fire', { treatment: 'talisman' });
  const held = score([card(5, 'fire'), card(5, 'nature')], { heldCards: [charm, card(4, 'fire')] });
  assert.deepEqual([held.totalMult, held.heldSteps.length], [3, 1]);
  assert.equal(score([charm]).totalMult, 1);
});

test('Red Thread counts each held match once, after the Talisman multiplier', () => {
  const pair = [card(5, 'fire'), card(5, 'nature')];
  const heldCards = [card(14, 'arcane'), card(5, 'frost', { treatment: 'talisman' }), card(4, 'fire')];
  const bare = score(pair, { heldCards });
  const cord = score(pair, { heldCards, relics: [curio('velvet-cord')] });
  assert.equal(cord.totalPower - bare.totalPower, 0);
  assert.equal(cord.totalMult, 2 * 1.5 + 4);
});

test('a Curio counts an Echo-pinned card once', () => {
  const pyre = (pin) => score([card(5, 'fire', { pin })], { relics: [curio('ember-signet')] });
  assert.equal(pyre('brass').totalMult, pyre().totalMult);
  assert.equal(pyre('brass').cardSteps.length, 2);
});

test('an Echo Pin scores its card twice', () => {
  const runed = score([card(5, 'fire', { treatment: 'runed', pin: 'brass' })]);
  assert.deepEqual([runed.totalPower, runed.totalMult, runed.cardSteps.length], [3 + 10, 9, 2]);
  const crystal = card(5, 'fire', { treatment: 'crystal', pin: 'brass' });
  assert.deepEqual(score([crystal]).cardSteps.map((s) => s.crystal), ['crack', 'shatter']);
  assert.equal(score([{ ...crystal, cracked: true }]).cardSteps.length, 1, 'a shattered card has nothing left to score');
  const kiln = score([{ ...crystal, cracked: true }], { relics: [curio('glaziers-kiln')] });
  assert.deepEqual([kiln.totalMult, kiln.cardSteps.map((s) => s.crystal)], [4, [undefined, undefined]]);
});

test('Curios build on treatments and pins', () => {
  const gilt = card(5, 'fire', { treatment: 'gilded', pin: 'iron' });
  assert.equal(score([gilt], { relics: [curio('assayers-scale')] }).goldEarned, 3);
  assert.equal(score([gilt], { relics: [curio('pincushion')] }).totalMult, 7);
  assert.equal(score([gilt], { relics: [curio('curators-seal')] }).totalMult, 5);
});

test('stone takes no dye, edge or new treatment, but it can be pinned', () => {
  const fossil = card(5, 'fire', { treatment: 'fossil' });
  for (const id of ['rime-salts', 'whetstone', 'gold-leaf']) assert.equal(canApply(REAGENTS[id], fossil), false);
  assert.equal(canApply(REAGENTS['rime-salts'], fossil, 'nacre'), false);
  assert.equal(applyReagent([fossil], REAGENTS['rime-salts'], [fossil.uid], 'nacre').changes.length, 0);
  assert.equal(applyReagent([fossil], REAGENTS['iron-pin'], [fossil.uid]).template[0].pin, 'iron');
});

test('specimens use only what the player has unlocked', () => {
  const starter = stockSpecimen(STARTING_REAGENTS, () => 0);
  assert.equal(starter.card.pin, undefined);
  assert.ok(['gilded', 'etched', 'runed', 'crystal'].includes(starter.card.treatment));
  const guaranteed = stockSpecimen(['gold-leaf', 'brass-pin'], () => 0.99, true);
  assert.equal(guaranteed.card.treatment, 'gilded');
  assert.equal(guaranteed.card.pin, 'brass');
  assert.ok(starter.cost > 0);
});

test('on the Nacre Deck, inspection notes when Salts have fixed a card', () => {
  const infused = card(9, 'frost', { infused: true });
  assert.deepEqual(cardChanges(infused, 'nacre').map((c) => c.name), ['Infused']);
  assert.deepEqual(cardChanges(infused, 'vellum'), []);
  assert.deepEqual(cardChanges({ ...infused, treatment: 'fossil' }, 'nacre').map((c) => c.name), ['Fossil']);
  assert.deepEqual(cardChanges({ ...infused, treatment: 'chimera' }, 'nacre').map((c) => c.name), ['Chimera']);
});

test("Glazier's Kiln changes Crystal inspection copy so it no longer warns of shattering", () => {
  const cracked = card(8, 'arcane', { treatment: 'crystal', cracked: true });
  const relics = [curio('glaziers-kiln'), curio('assayers-scale')];
  const gilded = card(8, 'fire', { treatment: 'gilded' });
  const inspect = (c, hushed) => cardChanges(c, 'vellum', treatmentEffects(relics, hushed))[0].rule;
  assert.match(inspect(gilded), /\$3/);
  assert.match(inspect(gilded, 'assayers-scale'), /\$1/);
  assert.match(inspect(cracked, 'glaziers-kiln'), /shatters/);
  assert.match(cardChanges(cracked, 'vellum')[0].rule, /shatters/);
  assert.match(inspect(cracked), /keeps it from shattering/);
});

test('shattering the last card in the deck never empties it, and Nacre skips already-infused same-element Salts', () => {
  const only = card(9, 'fire', { treatment: 'crystal', cracked: true });
  const kept = crystalChanges([only], [{ uid: only.uid, crystal: 'shatter' }]);
  assert.equal(kept.template.length, 1);
  assert.equal(kept.changes.length, 0);

  const infused = card(7, 'frost', { infused: true });
  assert.equal(applyReagent([infused], REAGENTS['rime-salts'], [infused.uid], 'nacre').changes.length, 0);
  assert.equal(applyReagent([infused], REAGENTS['ember-salts'], [infused.uid], 'nacre').changes.length, 1);
});

test('Whetstone raises rank by 1 without adding extra Honed power', () => {
  const ten = card(10, 'fire');
  const { template } = applyReagent([ten], REAGENTS.whetstone, [ten.uid]);
  assert.equal(template[0].rank, 11);
  assert.equal(template[0].bonusPower, undefined);
  assert.equal(score([{ ...template[0], id: 'w1' }]).cardPower, 10);
});

test('all Treatment, Pin, and Reagent rules use natural lines without periods or colons', () => {
  for (const item of [...Object.values(TREATMENTS), ...Object.values(PINS), ...REAGENT_LIST]) {
    const plain = item.rule.replace(/\{[brgek]:([^}]+)\}/g, '$1');
    assert.doesNotMatch(plain, /\.(?!\d)|[;:]/, `${item.name} should use plain lines without periods or colons`);
  }
});

test('Warded and Crownless stop held Talismans, but Thick Hide only affects played cards', () => {
  const heldCards = [card(12, 'arcane', { treatment: 'talisman' })];
  const relics = [curio('velvet-cord')];
  const against = trait => score([card(12, 'nature'), card(12, 'fire')], { heldCards, relics, enemy: enemy({ traits: [trait] }) });
  for (const trait of ['warded', 'dull']) {
    const hand = against(trait);
    assert.equal(hand.heldSteps.length, 0);
    assert.deepEqual(hand.scoringCurios, ['velvet-cord'], 'the card is still held');
    assert.equal(hand.totalMult, 6);
  }
  assert.equal(against('thick-hide').heldSteps.length, 1);
});

test('the last Crystal in a deck cannot feed shatter bonuses without being removed', () => {
  const last = card(5, 'fire', { treatment: 'crystal', cracked: true });
  const result = score([last], { deckSize: 1, relics: [curio('prism-shard')] });
  assert.equal(result.cardSteps[0].crystal, undefined);
  assert.equal(result.totalMult, 2);
});

test('a reagent leaves the rank a card has rotted to, and only a Whetstone moves it', () => {
  const run = ordinary(begin());
  const [held] = run.hand;
  const as = (rank) => (c) => (c.uid === held.uid ? { ...c, rank } : c);
  /** The card in the deck, and as it stands in hand. */
  const use = (reagent, rank, fight) => {
    const rotted = { ...run, satchel: [reagent], template: run.template.map(as(rank)), hand: run.hand.map(as(fight)) };
    const { run: next } = applyFromSatchel(rotted, 0, [held.id]);
    return [next.template, next.hand].map((cards) => cards.find((c) => c.uid === held.uid).rank);
  };
  assert.deepEqual(use('whetstone', 14, 13), [14, 14], 'an Ace in the deck goes no higher');
  assert.deepEqual(use('whetstone', 10, 7), [11, 8]);
  assert.deepEqual(use('gold-leaf', 13, 9), [13, 9]);
});
