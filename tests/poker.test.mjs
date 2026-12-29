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

test('only scoring cards count toward Ace, weakness and four-card Curio bonuses', () => {
  const relics = ['dragonscale-brooch', 'bloodstone-ring', 'thornwood-idol'].map(curio);
  const triggers = hand => score(cards(hand), relics).relicTriggers.map(t => t.relicId);
  assert.deepEqual(triggers([[9, 'frost'], [9, 'nature'], [14, 'frost'], [5, 'nature']]), []);
  assert.deepEqual(triggers([[9, 'frost'], [9, 'nature'], [14, 'frost'], [14, 'nature']]),
    ['dragonscale-brooch', 'bloodstone-ring', 'thornwood-idol']);
});

test('Hourglass only multiplies on the final play', () => {
  const hand = cards([[5, 'fire']]);
  const relics = [curio('obsidian-hourglass')];
  assert.equal(score(hand, relics, 2).totalMult, 1);
  assert.equal(score(hand, relics, 1).totalMult, 3.5);
});
