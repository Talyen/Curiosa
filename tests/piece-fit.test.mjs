import test from 'node:test';
import assert from 'node:assert/strict';
import { fitPieces } from '../src/pieceFit.ts';

const room = (width, height) => ({ width, height, gap: 12, rowGap: 16, label: 40, least: width < 650 ? 74 : 104, most: 240 });

test('a small collection is laid out large, and a big one scrolls at the least size', () => {
  const decks = [{ count: 7, shape: 3 / 4 }];
  const curios = [{ count: 59, shape: 3 / 4 }];
  for (const [w, h] of [[1184, 640], [728, 860], [350, 660], [540, 220], [1320, 740]]) {
    const few = fitPieces(decks, room(w, h));
    const many = fitPieces(curios, room(w, h));
    assert.ok(few.piece >= many.piece, `${w}x${h}`);
    for (const { columns, piece } of [few, many]) assert.ok(columns * piece + (columns - 1) * 12 <= w, `${w}x${h} stays inside`);
    if (few.fits) {
      const rows = Math.ceil(7 / few.columns);
      assert.ok(rows * (few.piece * 4 / 3 + 40) + (rows - 1) * 16 <= h);
    }
  }
  assert.ok(fitPieces(decks, room(1184, 640)).piece > 180);
  assert.equal(fitPieces(decks, room(1184, 640)).columns, 4);
  assert.equal(fitPieces(curios, room(350, 660)).columns, 4);
  assert.equal(fitPieces([{ count: 2, shape: 3 / 4 }], room(1184, 640)).columns, 2);
  assert.equal(fitPieces([], room(1184, 640)).columns, 1);
});
