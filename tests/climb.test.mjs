import assert from 'node:assert/strict';
import test from 'node:test';
import { climbOf, climbValue, growthOf, hushOf, isFelt, noteOf, reachOf, tempoOf } from '../src/climb.ts';
import { formatScoreFactor } from '../src/scoreFormat.ts';

test('score factors keep ordinary rolls and abbreviate thousands through trillions', () => {
  for (const [value, expected] of [
    [8, '8'], [1.5, (1.5).toLocaleString()], [999, '999'], [1000, '1k'],
    [1234, (1.23).toLocaleString() + 'k'], [999499, '999k'], [999500, '1m'],
    [1000000, '1m'], [2000000000, '2b'], [3000000000000, '3t'],
  ]) assert.equal(formatScoreFactor(value), expected);
  assert.equal(formatScoreFactor(999.7, true), '1k');
});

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

test('a weak hand is over quickly, and one of a thousand or more takes its full time', () => {
  const tempos = [8, 30, 140, 400, 1000, 1e6].map(tempoOf);
  assert.deepEqual(tempos, [...tempos].sort((a, b) => a - b));
  assert.deepEqual([tempos[0], tempos.at(-2), tempos.at(-1)], [0.55, 1, 1]);
  assert.ok(climbOf(1).end * tempos[0] >= 340, 'the cards still have time to fold before the total leaves');
  assert.ok(hushOf(20) === 0 && hushOf(10_000) === 170);
});

test('the two numbers grow with what they would make, and stop growing before the total', () => {
  assert.deepEqual([growthOf(10, 2), growthOf(500, 20), growthOf(5000, 90)], [1, 1.75, 1.75]);
  assert.ok(growthOf(60, 5) > growthOf(30, 2));
});
