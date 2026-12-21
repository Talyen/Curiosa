import { TRAIT_LIST } from './traits.ts';
import type { ElementType, Enemy, EnemyTier, TraitId } from './types.ts';

function opponent(id: string, name: string, weakness: ElementType, resistance: ElementType, file = id) {
  const art = new URL(`../assets/enemies/${file}.webp`, import.meta.url).href;
  return { id, name, weakness, resistance, art };
}

export const ENEMY_POOLS = {
  normal: [
    opponent('bandit', 'Bandit', 'frost', 'arcane'),
    opponent('banshee', 'Banshee', 'arcane', 'frost'),
    opponent('dire-wolf', 'Dire Wolf', 'fire', 'frost'),
    opponent('earth-elemental', 'Earth Elemental', 'nature', 'fire'),
    opponent('fire-imp', 'Fire Imp', 'frost', 'fire'),
    opponent('giant-spider', 'Giant Spider', 'fire', 'nature'),
    opponent('goblin', 'Goblin', 'arcane', 'fire'),
    opponent('inquisitor', 'Inquisitor', 'nature', 'arcane'),
    opponent('skeleton', 'Skeleton', 'arcane', 'nature'),
    opponent('slime', 'Slime', 'frost', 'nature'),
    opponent('winter-wolf', 'Winter Wolf', 'fire', 'frost'),
    opponent('zealot', 'Zealot', 'nature', 'arcane'),
  ],
  elite: [
    opponent('blood-cultist', 'Blood Cultist', 'nature', 'arcane'),
    opponent('brawler', 'Brawler', 'arcane', 'frost'),
    opponent('cleric', 'Cleric', 'fire', 'arcane'),
    opponent('fire-elemental', 'Fire Elemental', 'frost', 'fire'),
    opponent('frost-elemental', 'Frost Elemental', 'fire', 'frost'),
    opponent('giant-snake', 'Giant Snake', 'frost', 'nature'),
    opponent('hellhound', 'Hellhound', 'frost', 'fire'),
    opponent('ice-wraith', 'Ice Wraith', 'arcane', 'frost'),
    opponent('living-armor', 'Living Armor', 'nature', 'arcane'),
    opponent('mimic', 'Mimic', 'fire', 'nature'),
    opponent('mud-elemental', 'Mud Elemental', 'frost', 'fire'),
    opponent('necromancer', 'Necromancer', 'nature', 'arcane'),
    opponent('ogre', 'Ogre', 'arcane', 'nature'),
    opponent('paladin', 'Paladin', 'nature', 'arcane'),
    opponent('plague-doctor', 'Plague Doctor', 'fire', 'nature'),
    opponent('pyromancer', 'Pyromancer', 'frost', 'fire'),
    opponent('stone-golem', 'Stone Golem', 'arcane', 'fire'),
    opponent('vampire', 'Vampire', 'nature', 'frost'),
    opponent('will-o-wisp', 'Will-o-Wisp', 'arcane', 'nature'),
    opponent('yeti', 'Yeti', 'fire', 'frost'),
  ],
  boss: [
    opponent('blight-treant', 'The Blight Treant', 'fire', 'nature', 'the-blight-treant'),
    opponent('blood-countess', 'The Blood Countess', 'nature', 'arcane', 'the-blood-countess'),
    opponent('forge-golem', 'The Forge Golem', 'frost', 'fire', 'the-forge-golem'),
    opponent('frostwarden', 'The Frostwarden', 'fire', 'frost', 'the-frostwarden'),
    opponent('iron-bear', 'The Iron Bear', 'arcane', 'nature'),
    opponent('seraph', 'The Seraph', 'frost', 'arcane', 'the-seraph'),
    opponent('stone-titan', 'The Stone Titan', 'nature', 'fire', 'the-stone-titan'),
  ],
};

const tiers = ['normal', 'elite', 'boss'] as const;

/** Act 1 values. Later acts multiply health and add gold. */
export const TIER_TUNING = {
  normal: { maxHp: 120, rewardGold: 5 },
  elite: { maxHp: 300, rewardGold: 7 },
  boss: { maxHp: 600, rewardGold: 10 },
};

export const ACT_HEALTH = [1, 3, 7.5];
export const ACTS = ACT_HEALTH.length;

/** Normals and elites tighten in acts II–III so non-boss fights stay meaningful once a build comes online. */
const TIER_LATE_SCALE: Record<EnemyTier, number[]> = {
  normal: [1, 1.25, 1.35],
  elite: [1, 1.22, 1.25],
  boss: [1, 1, 1],
};

export function actHealthMultiplier(act: number, tier: EnemyTier = 'boss'): number {
  const base =
    act < ACT_HEALTH.length
      ? ACT_HEALTH[act]
      : ACT_HEALTH[ACT_HEALTH.length - 1] * Math.pow(2.2, act - (ACT_HEALTH.length - 1));
  const late = TIER_LATE_SCALE[tier][Math.min(act, ACTS - 1)];
  return base * late;
}

export interface EncounterOptions {
  /** Elites and bosses have traits once the player has unlocked them. */
  traits?: boolean;
  /** Difficulty level, 0–5. */
  omen?: number;
}

function draw<T>(pool: T[], count: number, random: () => number): T[] {
  const left = [...pool];
  const picked: T[] = [];
  for (let i = 0; i < count && left.length; i++) {
    picked.push(left.splice(Math.floor(random() * left.length), 1)[0]);
  }
  return picked;
}

function traitCount(tier: EnemyTier, act: number, omen: number) {
  if (act >= ACTS) {
    if (tier === 'normal') return 1;
    if (tier === 'boss' && act >= ACTS + 1) return 3;
    return 2;
  }
  if (tier === 'normal') return 0;
  return tier === 'elite' && act >= 1 && omen >= 1 ? 2 : 1;
}

function fightHealth(baseHp: number, tier: EnemyTier, act: number, options: EncounterOptions): number {
  const omen = options.omen ?? 0;
  const omenScale = omen >= 4 && tier !== 'normal' ? 1.25 : 1;
  // First runs have no enemy traits; give Act III a modest bump so the finale still asks for a build.
  const traitlessScale = !options.traits && act === 2 ? 1.15 : 1;
  return Math.round((baseHp * actHealthMultiplier(act, tier) * omenScale * traitlessScale) / 10) * 10;
}

/** Nine fights: normal, elite and boss in each of three acts, with no enemy repeated. */
export function createEncounters(random = Math.random, options: EncounterOptions = {}): Enemy[] {
  const omen = options.omen ?? 0;
  const drawn = Object.fromEntries(tiers.map((tier) => [tier, draw(ENEMY_POOLS[tier], ACTS, random)]));
  const lineup: Enemy[] = [];
  for (let act = 0; act < ACTS; act++) {
    for (const tier of tiers) {
      const opponent = drawn[tier][act];
      const base = TIER_TUNING[tier];
      const pool = TRAIT_LIST.filter((t) => t.tiers.includes(tier)).map((t) => t.id);
      const traits: TraitId[] = options.traits ? draw(pool, traitCount(tier, act, omen), random) : [];
      lineup.push({
        ...opponent,
        tier,
        act,
        traits,
        maxHp: fightHealth(base.maxHp, tier, act, options),
        rewardGold: base.rewardGold + act,
        isBoss: tier === 'boss',
      });
    }
  }
  return lineup;
}

/** Three escalated fights for an Endless act (Act IV and beyond), avoiding recent repeats when possible. */
export function createEndlessAct(
  act: number,
  seenIds: Set<string>,
  random = Math.random,
  options: EncounterOptions = {}
): Enemy[] {
  const omen = options.omen ?? 0;
  const lineup: Enemy[] = [];
  for (const tier of tiers) {
    const fresh = ENEMY_POOLS[tier].filter((e) => !seenIds.has(e.id));
    const pool = fresh.length ? fresh : ENEMY_POOLS[tier];
    const opponent = draw(pool, 1, random)[0];
    const base = TIER_TUNING[tier];
    const poolTier: EnemyTier = tier === 'normal' ? 'elite' : tier;
    const traitPool = TRAIT_LIST.filter((t) => t.tiers.includes(poolTier)).map((t) => t.id);
    const traits: TraitId[] = options.traits ? draw(traitPool, traitCount(tier, act, omen), random) : [];
    lineup.push({
      ...opponent,
      tier,
      act,
      traits,
      maxHp: fightHealth(base.maxHp, tier, act, options),
      rewardGold: base.rewardGold + act,
      isBoss: tier === 'boss',
    });
  }
  return lineup;
}

/** Restores an enemy's artwork after loading a saved run. */
export function enemyArt(id: string) {
  return Object.values(ENEMY_POOLS).flat().find((e) => e.id === id)?.art ?? '';
}
