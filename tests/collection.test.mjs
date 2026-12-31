import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import test from 'node:test';
import { CURIO_SETS } from '../src/collectionSets.ts';
import { FIND_ALL, findPieces } from '../src/findPieces.ts';
import { RELIC_POOL } from '../src/game/data.ts';
import { fitPieces } from '../src/pieceFit.ts';

test('every Curio belongs to exactly one set', () => {
  assert.deepEqual(CURIO_SETS.flatMap((s) => s.curios).sort(), RELIC_POOL.map((r) => r.id).sort());
});

test('the Collection can be searched, narrowed and put in order', () => {
  const pieces = [
    { name: 'Tally Stick', found: true, says: 'Tally Stick The Long Road +4 Mult per Pair', since: 3 },
    { name: 'Lone Wolf', found: false, says: 'Lone Wolf The Hunt Win with one card' },
    { name: 'Imp', found: true, says: 'Imp Bestiary weak to Frost', since: 1 },
    { name: 'Etched', found: true, says: 'Etched Treatments Gives +25 Power' },
  ];
  const names = (finding) => findPieces(pieces, { ...FIND_ALL, ...finding }).map((p) => p.name);
  assert.deepEqual(names({}), ['Tally Stick', 'Lone Wolf', 'Imp', 'Etched']);
  assert.deepEqual(names({ words: ' PAIR  road ' }), ['Tally Stick']);
  assert.deepEqual(names({ words: 'pair wolf' }), []);
  assert.deepEqual(names({ show: 'missing' }), ['Lone Wolf']);
  assert.deepEqual(names({ show: 'found', order: 'name' }), ['Etched', 'Imp', 'Tally Stick']);
  assert.deepEqual(names({ show: 'found', order: 'newest' }), ['Imp', 'Tally Stick', 'Etched']);
});

test('a small collection is laid out large, and a big one scrolls at the least size', () => {
  const room = (width, height) => ({ width, height, gap: 12, rowGap: 16, label: 40, least: width < 650 ? 74 : 104, most: 240 });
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

test('every table with a painting has a small copy for the Collection', () => {
  const tables = new URL('../src/assets/tables/', import.meta.url);
  const files = readdirSync(tables).filter((f) => f.endsWith('.webp')).sort();
  assert.deepEqual(readdirSync(new URL('small/', tables)).filter((f) => f.endsWith('.webp')).sort(), files);
});
