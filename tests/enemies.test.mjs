import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import test from 'node:test';
import { createRng } from '../src/game/rng.ts';
import { createEncounters, createEndlessAct, ENEMY_POOLS } from '../src/game/enemies.ts';

test('each opponent has unique local artwork and two distinct affinities', () => {
  const roster = Object.values(ENEMY_POOLS).flat();
  const artwork = new URL('../src/assets/enemies/', import.meta.url);
  const files = readdirSync(artwork).filter(name => name.endsWith('.webp'));
  assert.equal(new Set(roster.map(enemy => enemy.id)).size, roster.length);
  assert.equal(files.length, roster.length);
  assert.deepEqual(new Set(roster.map(enemy => enemy.art)), new Set(files.map(file => new URL(file, artwork).href)));
  for (const enemy of roster) {
    assert.notEqual(enemy.weakness, enemy.resistance, enemy.name);
    assert.equal(new URL(enemy.art).pathname.split('/').pop().replace(/^the-/, ''), enemy.id + '.webp');
  }
});

test('three acts escalate health and rewards without repeating opponents', () => {
  const run = createEncounters(createRng(1).next);
  assert.equal(new Set(run.map(e => e.id)).size, 9);
  assert.deepEqual(run.map(e => e.tier), Array(3).fill(['normal', 'elite', 'boss']).flat());
  for (const [i, e] of run.entries()) {
    assert.equal(e.act, Math.floor(i / 3));
    assert.equal(e.isBoss, e.tier === 'boss');
    assert.deepEqual(e.traits, []);
    if (i >= 3) {
      assert.ok(e.maxHp > run[i - 3].maxHp);
      assert.ok(e.rewardGold > run[i - 3].rewardGold);
    }
  }
});

test('Omens spare act I and normal fights, then strengthen elites and bosses', () => {
  const deal = omen => createEncounters(createRng(17).next, { traits: true, omen });
  const plain = deal(0);
  const harder = deal(4);
  assert.deepEqual(plain.map(e => e.traits.length), [0, 1, 1, 0, 1, 1, 1, 1, 1]);
  assert.deepEqual(harder.map(e => e.traits.length), [0, 1, 1, 0, 2, 2, 1, 2, 2]);
  for (const [i, e] of harder.entries()) {
    assert.equal(new Set(e.traits).size, e.traits.length);
    if (!e.act || e.tier === 'normal') assert.equal(e.maxHp, plain[i].maxHp);
    else assert.ok(e.maxHp > plain[i].maxHp);
  }
});

test('Endless avoids recent enemies until a tier runs out, then still deals a fight', () => {
  const recent = new Set(Object.values(ENEMY_POOLS).flat().map(e => e.id));
  const remaining = ENEMY_POOLS.elite.at(-1).id;
  recent.delete(remaining);
  const act = createEndlessAct(3, recent, () => 0, { traits: true });
  assert.deepEqual(act.map(e => e.tier), ['normal', 'elite', 'boss']);
  assert.equal(act[1].id, remaining);
  assert.deepEqual(act.map(e => e.traits.length), [1, 2, 2]);
});

test('every Endless boss keeps its signature and leaves Iron a path to victory', () => {
  const seen = new Set(ENEMY_POOLS.boss.map(e => e.id));
  for (const boss of ENEMY_POOLS.boss) {
    seen.delete(boss.id);
    // Sweep the bonus trait choices even when the signature is already Armored.
    for (let i = 0; i < 16; i++) {
      const [, elite, e] = createEndlessAct(4, seen, () => i / 16, { traits: true, omen: 5 });
      assert.equal(e.id, boss.id);
      assert.equal(new Set(e.traits).size, 3);
      assert.ok(e.traits.includes(boss.signatureTrait), e.name);
      assert.ok(!(e.traits.includes('armored') && e.traits.includes('fleeting')), e.name);
      assert.ok(!elite.traits.some(t => ['armored', 'fleeting', 'dull', 'austere'].includes(t)));
    }
    seen.add(boss.id);
  }
});
