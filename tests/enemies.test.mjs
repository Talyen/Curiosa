import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import test from 'node:test';
import { actHealthMultiplier, createEncounters, createEndlessAct, ENEMY_POOLS, TIER_TUNING } from '../src/game/enemies.ts';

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

test('a run is three acts of normal, elite and boss with no repeats', () => {
  assert.deepEqual(Object.values(ENEMY_POOLS).map(pool => pool.length), [12, 20, 7]);
  for (let seed = 0; seed < 50; seed++) {
    let x = seed + 1;
    const random = () => ((x = (x * 16807) % 2147483647) / 2147483647);
    const run = createEncounters(random);
    assert.equal(run.length, 9);
    assert.equal(new Set(run.map(e => e.id)).size, 9);
    run.forEach((enemy, i) => {
      const act = Math.floor(i / 3);
      const tier = ['normal', 'elite', 'boss'][i % 3];
      assert.equal(enemy.act, act);
      assert.equal(enemy.tier, tier);
      assert.equal(enemy.isBoss, tier === 'boss');
      assert.ok(ENEMY_POOLS[tier].some(o => o.id === enemy.id));
      const traitless = act === 2 && tier !== 'boss' ? 1.15 : 1;
      assert.equal(enemy.maxHp, Math.round((TIER_TUNING[tier].maxHp * actHealthMultiplier(act, tier) * traitless) / 10) * 10);
      assert.equal(enemy.rewardGold, TIER_TUNING[tier].rewardGold + act);
      assert.deepEqual(enemy.traits, []);
    });
  }
});

test('traits appear only once unlocked, and Omens add to them', () => {
  const plain = createEncounters(Math.random, { traits: true });
  for (const e of plain) assert.equal(e.traits.length, e.tier === 'normal' && e.act < 2 ? 0 : 1, e.name);
  const omened = createEncounters(Math.random, { traits: true, omen: 4 });
  for (const e of omened) {
    assert.equal(e.traits.length, e.tier === 'normal' ? (e.act < 2 ? 0 : 1) : e.act > 0 ? 2 : 1);
    assert.equal(new Set(e.traits).size, e.traits.length);
    if (e.tier === 'elite') {
      assert.ok(!e.traits.includes('armored') && !e.traits.includes('fleeting') && !e.traits.includes('dull') && !e.traits.includes('austere'));
    }
    const moon = e.tier === 'normal' || e.act === 0 ? 1 : 1.25;
    assert.equal(e.maxHp, Math.round((TIER_TUNING[e.tier].maxHp * actHealthMultiplier(e.act, e.tier) * moon) / 10) * 10);
  }
});

test('no boss is both Armored and Fleeting, which the Iron Deck could not beat', () => {
  for (let i = 0; i < 300; i++) {
    const bosses = [
      ...createEncounters(Math.random, { traits: true, omen: 5 }),
      ...createEndlessAct(4, new Set(), Math.random, { traits: true, omen: 5 }),
    ].filter((e) => e.isBoss);
    for (const e of bosses) assert.ok(!(e.traits.includes('armored') && e.traits.includes('fleeting')), e.name);
  }
});

test('Endless acts escalate trait counts across tiers', () => {
  const act4 = createEndlessAct(3, new Set(), Math.random, { traits: true, omen: 0 });
  assert.deepEqual(act4.map((e) => e.traits.length), [1, 2, 2]);
  const act5 = createEndlessAct(4, new Set(), Math.random, { traits: true, omen: 0 });
  assert.deepEqual(act5.map((e) => e.traits.length), [1, 2, 3]);
});
