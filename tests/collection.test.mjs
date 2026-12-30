import assert from 'node:assert/strict';
import test from 'node:test';
import { albumSize, dealPages, fitPage } from '../src/albumPages.ts';
import { CURIO_SETS } from '../src/collectionSets.ts';
import { RELIC_POOL } from '../src/game/data.ts';

test('every Curio belongs to exactly one set', () => {
  assert.deepEqual(CURIO_SETS.flatMap((s) => s.curios).sort(), RELIC_POOL.map((r) => r.id).sort());
});

test('the album fits its window at every supported size', () => {
  for (const [w, h] of [[320, 568], [568, 320], [375, 667], [390, 844], [844, 390], [768, 1024], [960, 540], [1440, 900], [1920, 1080], [3840, 2160]]) {
    const { two, page, pad, foot, band } = albumSize(w, h, 16);
    assert.ok(page.width * (two ? 2 : 1) < w && page.height < h, `${w}x${h}`);
    const room = { width: page.width - 2 * pad, height: page.height - pad - foot - band };
    const least = Math.max(64, Math.min(132, Math.min(w * 0.092, h * 0.147)));
    const { columns, rows, piece } = fitPage(room, { count: 9, shape: 3 / 4, label: 30, gap: 14, least, most: 240 });
    assert.ok(piece >= least, `${w}x${h}: ${piece} is under ${least}`);
    assert.ok(columns * piece + (columns - 1) * 14 <= room.width && rows * (piece * 4 / 3 + 30) + (rows - 1) * 14 <= room.height + 2, `${w}x${h}`);
  }
});

test('nothing is lost between the pages of a chapter', () => {
  assert.deepEqual(dealPages(9, 6, 9), [{ from: 0, to: 6 }, { from: 6, to: 9 }]);
  assert.deepEqual(dealPages(4, 9, 9), [{ from: 0, to: 4 }]);
  assert.deepEqual(dealPages(0, 9, 9), [{ from: 0, to: 0 }]);
  assert.deepEqual(dealPages(200, 9, 9).reduce((n, p) => n + p.to - p.from, 0), 200);
});
