import assert from 'node:assert/strict';
import test from 'node:test';
import { climbOf, climbValue } from '../src/climb.ts';

test('the climb starts at Power, lands on the exact total and is done before the strike', () => {
  for (const [elementalMult, values] of [[1, [63, 756]], [1.5, [78, 1092, 1638]], [0.5, [78, 1092, 546]]]) {
    const climb = climbOf(elementalMult);
    assert.equal(climb.hits.length, values.length - 1);
    assert.equal(climbValue(climb, values, 0), values[0]);
    assert.equal(climbValue(climb, values, climb.end), values.at(-1));
    climb.hits.forEach(({ at, count }, i) => {
      assert.ok(at + count <= (climb.hits[i + 1]?.at ?? climb.end), 'each count finishes before the next hit');
      assert.equal(climbValue(climb, values, at + count), values[i + 1]);
    });
  }
});
