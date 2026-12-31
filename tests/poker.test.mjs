import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluatePokerScore, GUIDE_HAND_ORDER } from '../src/game/pokerEngine.ts';
import { cards, curio, enemy } from './fixtures.mjs';

const score = (selectedCards, relics = [], turnsLeft = 4) => evaluatePokerScore({
  selectedCards, enemy: enemy(), patternLevels: {}, relics, turnsLeft, discardsLeft: 3, gold: 0,
});

test('Five of a Kind leads the guide', () => {
  assert.equal(GUIDE_HAND_ORDER[0], 'five_of_a_kind');
});

// Expected scoring ranks are examples, independent of the engine's grouping and sorting.
for (const [kind, ranks, scoring = ranks] of [
  ['straight', [5, 3, 14, 2, 4]],
  ['straight', [14, 13, 12, 11, 10]],
  ['high_card', [13, 14, 2, 3, 4], [14]],
  ['pair', [5, 6, 7, 7, 8], [7, 7]],
  ['two_pair', [14, 8, 2, 8, 2], [2, 2, 8, 8]],
  ['three_of_a_kind', [9, 14, 9, 9, 2], [9, 9, 9]],
  ['full_house', [14, 2, 14, 2, 2]],
  ['four_of_a_kind', [7, 7, 14, 7, 7], [7, 7, 7, 7]],
]) {
  test(`${String(kind)} scores the right cards in either order for ${ranks.join(', ')}`, () => {
    const hand = cards(ranks.map((rank, i) => [rank, ['fire', 'nature', 'arcane', 'frost'][i % 4]]));
    for (const played of [hand, hand.toReversed()]) {
      const result = score(played);
      assert.equal(result.patternKey, kind);
      const expected = hand.filter(c => scoring.includes(c.rank)).map(c => c.id);
      assert.deepEqual(result.scoringIds.toSorted(), expected.toSorted());
    }
  });
}

test('a short Straight with a gap takes its highest cards, however the hand is sorted', () => {
  const hand = cards([[2, 'fire'], [4, 'nature'], [5, 'arcane'], [6, 'frost'], [8, 'fire']]);
  for (const played of [hand, hand.toReversed()]) {
    const result = score(played, ['four-pointed-star', 'unbroken-seal'].map(curio));
    assert.equal(result.patternKey, 'straight');
    assert.deepEqual(result.scoringIds.toSorted(), hand.slice(1).map(c => c.id).toSorted());
  }
});

test('only scoring cards count toward Venom and Overgrowth', () => {
  const relics = ['bloodstone-ring', 'thornwood-idol'].map(curio);
  const triggers = hand => score(cards(hand), relics).relicTriggers.map(t => t.addMult ?? t.addPower);
  assert.deepEqual(triggers([[9, 'frost'], [9, 'nature'], [14, 'frost'], [5, 'nature']]), [1, 1]);
  assert.deepEqual(triggers([[9, 'frost'], [9, 'nature'], [14, 'frost'], [14, 'nature']]), [2, 2]);
});

test('Hourglass only multiplies on the final play', () => {
  const hand = cards([[5, 'fire']]);
  const relics = [curio('obsidian-hourglass')];
  assert.equal(score(hand, relics, 2).totalMult, 1);
  assert.equal(score(hand, relics, 1).totalMult, 3.5);
});

test('Four-Pointed Star scores the first copy of a duplicate in hand order', () => {
  const star = [curio('four-pointed-star')];
  const hand = cards([[3, 'fire'], [4, 'nature'], [5, 'frost'], [6, 'fire'], [6, 'arcane']]);
  assert.equal(score(hand, star).patternKey, 'straight');
  assert.deepEqual(score(hand, star).scoringIds, ['c0', 'c1', 'c2', 'c3']);
  assert.deepEqual(score(hand.toReversed(), star).scoringIds, ['c4', 'c2', 'c1', 'c0']);
});

test('a low Ace can finish a four-card straight, but a longer straight with Crimson Arch takes priority', () => {
  const star = [curio('four-pointed-star')];
  const low = cards([[14, 'fire'], [2, 'nature'], [3, 'frost'], [4, 'fire'], [6, 'arcane']]);
  assert.deepEqual(score(low, star).scoringIds, ['c0', 'c1', 'c2', 'c3']);
  assert.equal(score(low, [curio('unbroken-seal'), ...star]).scoringIds.length, 5);
});

test('Archmage Portal and Crimson Arch can bridge a one-rank gap at Ace', () => {
  const relics = ['dragonscale-brooch', 'unbroken-seal'].map(curio);
  const hand = cards([[12, 'fire'], [13, 'nature'], [2, 'frost'], [3, 'arcane'], [4, 'fire']]);
  const result = score(hand, relics);
  assert.equal(result.patternKey, 'straight');
  assert.equal(result.scoringIds.length, 5);
});
