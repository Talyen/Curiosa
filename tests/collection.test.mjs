import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import test from 'node:test';
import { CURIO_SETS } from '../src/collectionSets.ts';
import { FIND_ALL, findPieces } from '../src/findPieces.ts';
import { RELIC_POOL } from '../src/game/data.ts';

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

test('every table with a painting has a small copy for the Collection', () => {
  const tables = new URL('../src/assets/tables/', import.meta.url);
  const files = readdirSync(tables).filter((f) => f.endsWith('.webp')).sort();
  assert.deepEqual(readdirSync(new URL('small/', tables)).filter((f) => f.endsWith('.webp')).sort(), files);
});
