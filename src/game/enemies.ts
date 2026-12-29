import { at, oneOf } from './list.ts';
import { omenFalls } from './rules.ts';
import { TRAIT_LIST } from './traits.ts';
import type { ElementType, Enemy, EnemyTier, TraitId } from './types.ts';

type Opponent = ReturnType<typeof opponent>;

function opponent(
  id: string,
  name: string,
  weakness: ElementType,
  resistance: ElementType,
  file = id,
  signatureTrait?: TraitId
): { id: string; name: string; weakness: ElementType; resistance: ElementType; art: string; signatureTrait?: TraitId } {
  const art = new URL(`../assets/enemies/${file}.webp`, import.meta.url).href;
  return { id, name, weakness, resistance, art, ...(signatureTrait ? { signatureTrait } : {}) };
}

export const ENEMY_POOLS = {
  normal: [
    opponent('bandit', 'Bandit', 'arcane', 'nature'),
    opponent('banshee', 'Banshee', 'arcane', 'frost'),
    opponent('dire-wolf', 'Dire Wolf', 'fire', 'frost'),
    opponent('earth-elemental', 'Earth Elemental', 'nature', 'fire'),
    opponent('fire-imp', 'Fire Imp', 'frost', 'fire'),
    opponent('giant-spider', 'Giant Spider', 'fire', 'nature'),
    opponent('goblin', 'Goblin', 'fire', 'nature'),
    opponent('inquisitor', 'Inquisitor', 'nature', 'arcane'),
    opponent('skeleton', 'Skeleton', 'arcane', 'nature'),
    opponent('slime', 'Slime', 'frost', 'nature'),
    opponent('winter-wolf', 'Winter Wolf', 'fire', 'frost'),
    opponent('zealot', 'Zealot', 'nature', 'arcane'),
  ],
  elite: [
    opponent('blood-cultist', 'Blood Cultist', 'nature', 'arcane'),
    opponent('brawler', 'Brawler', 'arcane', 'nature'),
    opponent('cleric', 'Cleric', 'nature', 'arcane'),
    opponent('fire-elemental', 'Fire Elemental', 'frost', 'fire'),
    opponent('frost-elemental', 'Frost Elemental', 'fire', 'frost'),
    opponent('giant-snake', 'Giant Snake', 'frost', 'nature'),
    opponent('hellhound', 'Hellhound', 'frost', 'fire'),
    opponent('ice-wraith', 'Ice Wraith', 'arcane', 'frost'),
    opponent('living-armor', 'Living Armor', 'arcane', 'frost'),
    opponent('mimic', 'Mimic', 'fire', 'arcane'),
    opponent('mud-elemental', 'Mud Elemental', 'frost', 'fire'),
    opponent('necromancer', 'Necromancer', 'nature', 'arcane'),
    opponent('ogre', 'Ogre', 'arcane', 'nature'),
    opponent('paladin', 'Paladin', 'nature', 'arcane'),
    opponent('plague-doctor', 'Plague Doctor', 'fire', 'nature'),
    opponent('pyromancer', 'Pyromancer', 'frost', 'fire'),
    opponent('stone-golem', 'Stone Golem', 'nature', 'fire'),
    opponent('vampire', 'Vampire', 'fire', 'frost'),
    opponent('will-o-wisp', 'Will-o-Wisp', 'arcane', 'nature'),
    opponent('yeti', 'Yeti', 'fire', 'frost'),
  ],
  boss: [
    opponent('blight-treant', 'The Blight Treant', 'fire', 'nature', 'the-blight-treant', 'mending'),
    opponent('blood-countess', 'The Blood Countess', 'nature', 'arcane', 'the-blood-countess', 'fickle'),
    opponent('forge-golem', 'The Forge Golem', 'frost', 'fire', 'the-forge-golem', 'armored'),
    opponent('frostwarden', 'The Frostwarden', 'fire', 'frost', 'the-frostwarden', 'austere'),
    opponent('iron-bear', 'The Iron Bear', 'arcane', 'nature', 'iron-bear', 'exacting'),
    opponent('seraph', 'The Seraph', 'arcane', 'fire', 'the-seraph', 'shifting'),
    opponent('stone-titan', 'The Stone Titan', 'nature', 'fire', 'the-stone-titan', 'dull'),
  ],
};

/**
 * Enemies who belong to one boss. They fill both fights before it, the second at an elite's strength, and appear in no
 * other act. A boss without a family is still led up to by the shared pools.
 */
export const BOSS_FAMILIES: Record<string, Opponent[]> = {
  'forge-golem': [
    opponent('hook-hunter', 'Hook Hunter', 'nature', 'frost'),
    opponent('smoke-wraith', 'Smoke Wraith', 'arcane', 'fire'),
    opponent('molten-crawler', 'Molten Crawler', 'frost', 'fire'),
    opponent('haunted-cage', 'Haunted Cage', 'fire', 'arcane'),
    opponent('iron-spider', 'Iron Spider', 'frost', 'nature'),
    opponent('brander', 'Brander', 'nature', 'fire'),
  ],
};

/** Everyone who can be met. */
export const ROSTER: Opponent[] = [...Object.values(ENEMY_POOLS), ...Object.values(BOSS_FAMILIES)].flat();

const familyOf = (id: string) => Object.values(BOSS_FAMILIES).find((family) => family.some((e) => e.id === id));

const tiers = ['normal', 'elite', 'boss'] as const;

/** Act 1 values. Later acts multiply health and add gold. */
export const TIER_TUNING = {
  normal: { maxHp: 140, rewardGold: 5 },
  elite: { maxHp: 350, rewardGold: 7 },
  boss: { maxHp: 600, rewardGold: 10 },
};

const ACT_HEALTH = [1, 3, 7];
const ACTS = ACT_HEALTH.length;

/** Normals and elites tighten in acts II–III so non-boss fights stay meaningful once a build comes online. */
const TIER_LATE_SCALE: Record<EnemyTier, number[]> = {
  normal: [1, 1.7, 1.8],
  elite: [1, 1.22, 1.25],
  boss: [1, 1, 1],
};

export function actHealthMultiplier(act: number, tier: EnemyTier = 'boss'): number {
  const base =
    act < ACT_HEALTH.length
      ? at(ACT_HEALTH, act)
      : at(ACT_HEALTH, ACT_HEALTH.length - 1) * Math.pow(2.2, act - (ACT_HEALTH.length - 1));
  const late = at(TIER_LATE_SCALE[tier], Math.min(act, ACTS - 1));
  return base * late;
}

export interface EncounterOptions {
  /** Elites and bosses have traits once the player has unlocked them. */
  traits?: boolean;
  /** Difficulty level, 0–5. */
  omen?: number;
  /** Shifting Table challenge: every opponent has the Shifting trait. */
  forceShifting?: boolean;
  /** Gilded Cage challenge: fights pay no base gold bounty. */
  noBounty?: boolean;
}

function draw<T>(pool: T[], count: number, random: () => number): T[] {
  const left = [...pool];
  const picked: T[] = [];
  for (let i = 0; i < count && left.length; i++) {
    picked.push(...left.splice(Math.floor(random() * left.length), 1));
  }
  return picked;
}

function traitCount(tier: EnemyTier, act: number, omen: number) {
  if (act >= ACTS) {
    if (tier === 'normal') return 1;
    if (tier === 'boss' && act >= ACTS + 1) return 3;
    return 2;
  }
  if (tier === 'normal') return act >= 2 ? 1 : 0;
  return omenFalls(2, omen, act) ? 2 : 1;
}

/** Armored and Fleeting never meet: two plays capped at 40% each would leave the Iron Deck no way to win. */
function drawTraits(tier: EnemyTier, count: number, random: () => number, signature?: TraitId): TraitId[] {
  let pool = TRAIT_LIST.filter((t) => t.tiers.includes(tier)).map((t) => t.id);
  const traits: TraitId[] = [];
  if (signature && count > 0 && pool.includes(signature)) {
    traits.push(signature);
    const rival = signature === 'armored' ? 'fleeting' : signature === 'fleeting' ? 'armored' : null;
    pool = pool.filter((t) => t !== signature && t !== rival);
  }
  while (traits.length < count && pool.length) {
    const trait = oneOf(pool, random);
    traits.push(trait);
    const rival = trait === 'armored' ? 'fleeting' : trait === 'fleeting' ? 'armored' : null;
    pool = pool.filter((t) => t !== trait && t !== rival);
  }
  return traits;
}

function fightHealth(baseHp: number, tier: EnemyTier, act: number, options: EncounterOptions): number {
  const omen = options.omen ?? 0;
  const omenScale = tier !== 'normal' && omenFalls(4, omen, act) ? 1.25 : 1;
  // First runs have no enemy traits; give Act III a modest bump so the finale still asks for a build.
  const traitlessScale = !options.traits && act === 2 && tier !== 'boss' ? 1.15 : 1;
  return Math.round((baseHp * actHealthMultiplier(act, tier) * omenScale * traitlessScale) / 10) * 10;
}

/** Elites and bosses take more than one good hand. Armored is already a limit on each hit, so it has no stages as well. */
function stageCount(tier: EnemyTier, act: number, traits: TraitId[], traitsOpen = false) {
  if (tier === 'normal' || traits.includes('armored')) return 1;
  // A first run learns stages at its bosses, two at a time.
  if (!traitsOpen) return tier === 'boss' ? 2 : 1;
  if (tier === 'elite') return act >= 1 ? 2 : 1;
  return act >= 1 ? 3 : 2;
}

/** An opponent as it stands in its act, with its traits drawn. */
function stage(opponent: Opponent, tier: EnemyTier, act: number, random: () => number, options: EncounterOptions): Enemy {
  const tuning = TIER_TUNING[tier];
  const baseTraits = options.traits
    ? drawTraits(
        tier === 'normal' ? 'elite' : tier,
        traitCount(tier, act, options.omen ?? 0),
        random,
        tier === 'boss' ? opponent.signatureTrait : undefined
      )
    : [];
  const traits = options.forceShifting && !baseTraits.includes('shifting')
    ? ['shifting' as TraitId, ...baseTraits]
    : baseTraits;
  const stages = stageCount(tier, act, traits, options.traits);
  return {
    id: opponent.id,
    name: opponent.name,
    weakness: opponent.weakness,
    resistance: opponent.resistance,
    art: opponent.art,
    tier,
    act,
    traits,
    maxHp: fightHealth(tuning.maxHp, tier, act, options),
    ...(stages > 1 ? { stages } : {}),
    rewardGold: options.noBounty ? 0 : tuning.rewardGold + act,
    isBoss: tier === 'boss',
  };
}

/**
 * Swaps a drawn act's first two opponents for two of its boss's family. The places they held in their own pools choose
 * who comes, so this takes no roll of its own and a seed still deals the cards it always has.
 */
function gather([normal, elite, boss]: Opponent[], seenIds?: Set<string>): Opponent[] {
  const all = boss && BOSS_FAMILIES[boss.id];
  if (!normal || !elite || !all) return [normal, elite, boss].filter((e) => e !== undefined);
  const fresh = all.filter((e) => !seenIds?.has(e.id));
  const family = fresh.length > 1 ? fresh : all;
  const first = at(family, ENEMY_POOLS.normal.indexOf(normal) % family.length);
  const rest = family.filter((e) => e !== first);
  return [first, at(rest, ENEMY_POOLS.elite.indexOf(elite) % rest.length), boss];
}

/** Nine fights: normal, elite and boss in each of three acts, with no enemy repeated. */
export function createEncounters(random = Math.random, options: EncounterOptions = {}): Enemy[] {
  const drawn = tiers.map((tier) => draw(ENEMY_POOLS[tier], ACTS, random));
  return Array.from({ length: ACTS }, (_, act) => {
    const met = gather(drawn.map((tier) => at(tier, act)));
    return tiers.map((tier, i) => stage(at(met, i), tier, act, random, options));
  }).flat();
}

/** Three escalated fights for an Endless act (Act IV and beyond), avoiding recent repeats when possible. */
export function createEndlessAct(
  act: number,
  seenIds: Set<string>,
  random = Math.random,
  options: EncounterOptions = {}
): Enemy[] {
  const met = gather(tiers.map((tier) => {
    const fresh = ENEMY_POOLS[tier].filter((e) => !seenIds.has(e.id));
    return oneOf(fresh.length ? fresh : ENEMY_POOLS[tier], random);
  }), seenIds);
  return tiers.map((tier, i) => stage(at(met, i), tier, act, random, options));
}

/** What a choice of opponent adds to one bounty. The other opens the next shop with a free reroll. */
export const RIVAL_GOLD = 2;

/** How much more health raised stakes give an opponent. */
export const raisedHealth = (enemy: Enemy) => (enemy.tier === 'elite' ? 1.35 : 1.4);

/** The same opponent with the stakes raised: more health, and one more trait once a run has them. */
export function raiseStakes(enemy: Enemy, traitsOpen: boolean, random: () => number): Enemy {
  if (enemy.isBoss || enemy.raised) return enemy;
  const pool = traitsOpen ? TRAIT_LIST.filter((t) => t.tiers.includes('elite') && !enemy.traits.includes(t.id)) : [];
  const extra = pool[Math.floor(random() * pool.length)]?.id;
  return {
    ...enemy,
    raised: true,
    maxHp: Math.round((enemy.maxHp * raisedHealth(enemy)) / 10) * 10,
    traits: extra ? [...enemy.traits, extra] : enemy.traits,
  };
}

/** A second opponent for the same fight, from the same family if it has one, weak to another element, so the choice is about the hand and not the odds. */
export function createRival(enemy: Enemy, seenIds: Set<string>, random = Math.random, options: EncounterOptions = {}): Enemy {
  const others = (familyOf(enemy.id) ?? ENEMY_POOLS[enemy.tier]).filter((e) => e.id !== enemy.id && e.weakness !== enemy.weakness);
  const fresh = others.filter((e) => !seenIds.has(e.id));
  const pool = fresh.length ? fresh : others;
  const apart = pool.filter((e) => e.resistance !== enemy.resistance);
  const opponent = oneOf(apart.length ? apart : pool, random);
  return stage(opponent, enemy.tier, enemy.act, random, options);
}

/** Restores an enemy's artwork after loading a saved run. */
export function enemyArt(id: string) {
  return ROSTER.find((e) => e.id === id)?.art ?? '';
}
