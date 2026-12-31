import { seeded } from './run-fixtures.mjs';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import test from 'node:test';
import { createRng } from '../src/game/rng.ts';
import { createEncounters, createEndlessAct, BOSS_FAMILIES, BOSSES, ROSTER } from '../src/game/enemies.ts';
import { ENEMY_FACES } from '../src/enemyFaces.ts';

test('each opponent has unique local artwork and two distinct affinities', () => {
  const roster = ROSTER;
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

test('each opponent has a face to keep in sight', () => {
  assert.deepEqual(Object.keys(ENEMY_FACES).sort(), ROSTER.map(enemy => enemy.id).sort());
  for (const [id, face] of Object.entries(ENEMY_FACES)) assert.ok(face.every(share => share > 0 && share < 1), id);
});

test('three acts escalate health and rewards without repeating opponents', () => {
  const run = createEncounters(createRng(1).next);
  assert.equal(new Set(run.map(e => e.id)).size, 9);
  assert.deepEqual(run.map(e => e.tier), Array(3).fill(['normal', 'normal', 'boss']).flat());
  assert.deepEqual(run.map(e => Boolean(e.second)), Array(3).fill([false, true, false]).flat());
  for (const [i, e] of run.entries()) {
    assert.equal(e.act, Math.floor(i / 3));
    assert.equal(e.isBoss, e.tier === 'boss');
    assert.deepEqual(e.traits, e.isBoss ? [BOSSES.find(b => b.id === e.id).signatureTrait] : []);
    if (i >= 3) {
      assert.ok(e.maxHp > run[i - 3].maxHp);
      assert.ok(e.rewardGold > run[i - 3].rewardGold);
    }
  }
});

test('every boss is led up to by its own family, which serves nobody else', () => {
  assert.deepEqual(Object.keys(BOSS_FAMILIES).sort(), BOSSES.map(e => e.id).sort());
  const unseen = new Set(ROSTER.map(e => e.id));
  // Stop once every opponent has appeared. Bound the search if one becomes unreachable.
  for (let seed = 1; unseen.size && seed <= 400; seed++) {
    const run = createEncounters(createRng(seed).next);
    assert.equal(new Set(run.map(e => e.id)).size, 9);
    for (const e of run) unseen.delete(e.id);
    for (let act = 0; act < 3; act++) {
      const [first, second, boss] = run.slice(act * 3, act * 3 + 3);
      const family = BOSS_FAMILIES[boss.id];
      for (const e of [first, second]) {
        assert.ok(family.some(member => member.id === e.id),
          `${e.name} before ${boss.name} on seed ${seed}`);
      }
    }
  }
  assert.deepEqual([...unseen], [], 'every opponent should be reachable');
});

test('an Endless act led by a boss with a family draws from it too', () => {
  const seen = new Set(BOSSES.map(e => e.id).filter(id => id !== 'forge-golem'));
  const act = createEndlessAct(3, seen, () => 0.4);
  const family = BOSS_FAMILIES['forge-golem'].map(e => e.id);
  assert.equal(act[2].id, 'forge-golem');
  assert.ok(family.includes(act[0].id) && family.includes(act[1].id) && act[0].id !== act[1].id);
});

test('Doubled Shadow gives normal enemies two stages without inflating HP', () => {
  const deal = omen => createEncounters(createRng(17).next, { omen });
  const plain = deal(0);
  const harder = deal(2);
  assert.equal(plain[0].stages ?? 1, 1);
  assert.deepEqual(deal(1), plain);
  for (const [i, e] of harder.entries()) assert.deepEqual(e, e.isBoss ? plain[i] : { ...plain[i], stages: 2 });
});

test('only a boss has a trait, except at the Shifting Table', () => {
  const deal = (kind, i) => [...createEncounters(seeded(i), kind), ...createEndlessAct(3, new Set(), seeded(i), kind)];
  for (const [i, kind] of [{}, { omen: 6 }, { everyoneStaged: true }].entries()) {
    assert.ok(deal(kind, i).every(e => e.traits.length === (e.isBoss ? 1 : 0)));
  }
  assert.ok(deal({ forceShifting: true }, 9).every(e => e.traits.join() === 'shifting'));
});

test('Endless avoids recent enemies until there are none left, then still deals a fight', () => {
  const recent = new Set(ROSTER.map(e => e.id));
  const boss = BOSSES[0];
  const remaining = BOSS_FAMILIES[boss.id].at(-1).id;
  recent.delete(remaining);
  const act = createEndlessAct(3, recent, () => 0);
  assert.deepEqual(act.map(e => e.tier), ['normal', 'normal', 'boss']);
  assert.equal(act[0].id, remaining);
  assert.notEqual(act[1].id, remaining, 'nobody stands twice in one act');
  assert.deepEqual(act.map(e => e.traits.length), [0, 0, 1]);
});

test('every Endless boss keeps its signature trait', () => {
  const seen = new Set(BOSSES.map(e => e.id));
  for (const boss of BOSSES) {
    seen.delete(boss.id);
    const e = createEndlessAct(4, seen, () => 0.5, { omen: 5 })[2];
    assert.equal(e.id, boss.id);
    assert.deepEqual(e.traits, [boss.signatureTrait], e.name);
    seen.add(boss.id);
  }
});
