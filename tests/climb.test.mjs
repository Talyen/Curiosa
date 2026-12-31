import assert from 'node:assert/strict';
import test from 'node:test';
import { climbOf, climbValue, isFelt, noteOf, reachOf } from '../src/climb.ts';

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

test('an enormous total takes a moment more, after its count has closed', () => {
  for (const elementalMult of [1, 1.5]) {
    const [plain, huge] = [climbOf(elementalMult, 99_999), climbOf(elementalMult, 100_000)];
    assert.equal(plain.surge, undefined);
    assert.deepEqual(huge.hits, plain.hits);
    const last = huge.hits.at(-1);
    assert.ok(huge.surge >= last.at + last.count && huge.surge + 300 <= huge.end);
  }
});

test('a total goes on growing past ten thousand', () => {
  const sizes = [30, 1000, 10_000, 45_000, 1e6].map(reachOf);
  assert.deepEqual(sizes, [...sizes].sort((a, b) => a - b));
  assert.equal(new Set(sizes).size, sizes.length);
  assert.equal(reachOf(10_000), 1);
  assert.equal(reachOf(1e12), 1.5);
});

test('the last multiplier alone rings the top of a long count, which never falls on the way there', () => {
  for (const steps of [9, 10, 14, 25]) {
    const notes = Array.from({ length: steps }, (_, i) => noteOf(i, steps, steps - 1));
    assert.deepEqual(notes, [...notes].sort((a, b) => a - b));
    assert.equal(notes.filter((n) => n === 8).length, 1);
    assert.equal(noteOf(steps - 1, steps, -1), 7, 'with nothing to multiply, the top is kept back');
  }
  assert.deepEqual([0, 1, 2].map((i) => noteOf(i, 3, -1)), [0, 1, 2], 'a short count climbs as it always did');
});

test('every multiplier in a count is felt', () => {
  assert.ok([0, 1, 2, 3].every((i) => isFelt(i, 5, false)));
  assert.deepEqual([4, 5, 6].map((i) => isFelt(i, 12, i === 5)), [true, true, true]);
  assert.equal(isFelt(5, 12, false), false);
});
