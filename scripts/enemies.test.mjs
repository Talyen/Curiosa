import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import test from 'node:test';
import { createEncounters, ENEMY_POOLS } from '../src/game/enemies.ts';

test('each opponent has unique local artwork and two distinct affinities', () => {
  const roster = Object.values(ENEMY_POOLS).flat();
  const artwork = new URL('../src/assets/enemies/', import.meta.url);
  const files = readdirSync(artwork).filter(name => name.endsWith('.webp'));
  assert.equal(new Set(roster.map(enemy => enemy.id)).size, 39);
  assert.equal(files.length, 39);
  assert.deepEqual(new Set(roster.map(enemy => enemy.art)), new Set(files.map(file => new URL(file, artwork).href)));
  for (const enemy of roster) {
    assert.notEqual(enemy.weakness, enemy.resistance, enemy.name);
    assert.equal(new URL(enemy.art).pathname.split('/').pop().replace(/^the-/, ''), enemy.id + '.webp');
  }
});

test('every opponent can appear in its own slot with the correct tuning', () => {
  const pools = [ENEMY_POOLS.normal, ENEMY_POOLS.elite, ENEMY_POOLS.boss];
  assert.deepEqual(pools.map(pool => pool.length), [12, 20, 7]);
  for (const [slot, pool] of pools.entries()) {
    for (const [index, opponent] of pool.entries()) {
      const run = createEncounters(() => (index + 0.5) / pool.length);
      assert.equal(run.length, 3);
      assert.deepEqual(run[slot], {
        ...opponent,
        maxHp: [120, 300, 650][slot],
        rewardGold: [6, 8, 12][slot],
        isBoss: slot === 2,
      });
    }
  }
});
