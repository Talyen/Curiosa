import assert from 'node:assert/strict';
import test from 'node:test';
import { formatScoreFactor } from '../src/scoreFormat.ts';

test('score factors keep ordinary rolls and abbreviate thousands through trillions', () => {
  for (const [value, expected] of [
    [8, '8'], [1.5, (1.5).toLocaleString()], [999, '999'], [1000, '1k'],
    [1234, (1.23).toLocaleString() + 'k'], [999499, '999k'], [999500, '1m'],
    [1000000, '1m'], [2000000000, '2b'], [3000000000000, '3t'],
  ]) assert.equal(formatScoreFactor(value), expected);
  assert.equal(formatScoreFactor(999.7, true), '1k');
});
