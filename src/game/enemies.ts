import { at, oneOf } from './list.ts';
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
 * Enemies who belong to one boss. They fill both fights before it and appear in no other act. Every boss has one, so the shared
 * normals no longer stand in a fight. Their pool still decides who comes, and keeps their art for saved runs and collections.
 */
export const BOSS_FAMILIES: Record<string, Opponent[]> = {
  'blight-treant': [
    opponent('spore-cap', 'Spore Cap', 'fire', 'nature'),
    opponent('blight-heron', 'Blight Heron', 'frost', 'nature'),
    opponent('wicker-sentinel', 'Wicker Sentinel', 'fire', 'arcane'),
    opponent('mire-toad', 'Mire Toad', 'frost', 'nature'),
    opponent('blight-beetle', 'Blight Beetle', 'arcane', 'fire'),
    opponent('fen-ferryman', 'Fen Ferryman', 'nature', 'frost'),
  ],
  'blood-countess': [
    opponent('blood-serpent', 'Blood Serpent', 'frost', 'arcane'),
    opponent('stone-angel', 'Stone Angel', 'nature', 'fire'),
    opponent('ghost-bride', 'Ghost Bride', 'nature', 'arcane'),
    opponent('death-moth', 'Death Moth', 'fire', 'nature'),
    opponent('tomb-knight', 'Tomb Knight', 'arcane', 'frost'),
    opponent('belfry-owl', 'Belfry Owl', 'fire', 'arcane'),
  ],
  'forge-golem': [
    opponent('hook-hunter', 'Hook Hunter', 'nature', 'frost'),
    opponent('smoke-wraith', 'Smoke Wraith', 'arcane', 'fire'),
    opponent('molten-crawler', 'Molten Crawler', 'frost', 'fire'),
    opponent('haunted-cage', 'Haunted Cage', 'fire', 'arcane'),
    opponent('iron-spider', 'Iron Spider', 'frost', 'nature'),
    opponent('brander', 'Brander', 'nature', 'fire'),
  ],
  'frostwarden': [
    opponent('icicle-lurker', 'Icicle Lurker', 'fire', 'frost'),
    opponent('cave-stalker', 'Cave Stalker', 'arcane', 'nature'),
    opponent('frozen-duelist', 'Frozen Duelist', 'arcane', 'frost'),
    opponent('frost-jelly', 'Frost Jelly', 'nature', 'arcane'),
    opponent('frost-moth', 'Frost Moth', 'fire', 'nature'),
    opponent('blizzard', 'Blizzard', 'nature', 'frost'),
  ],
  'iron-bear': [
    opponent('log-reaver', 'Log Reaver', 'arcane', 'nature'),
    opponent('ridge-scout', 'Ridge Scout', 'fire', 'frost'),
    opponent('briar-hound', 'Briar Hound', 'fire', 'nature'),
    opponent('hearth-stalker', 'Hearth Stalker', 'frost', 'fire'),
    opponent('gorge-angler', 'Gorge Angler', 'arcane', 'nature'),
    opponent('toll-keeper', 'Toll-Keeper', 'nature', 'arcane'),
  ],
  'seraph': [
    opponent('veiled-cantor', 'Veiled Cantor', 'nature', 'arcane'),
    opponent('gilded-templar', 'Gilded Templar', 'arcane', 'fire'),
    opponent('flame-inquisitor', 'Flame Inquisitor', 'frost', 'fire'),
    opponent('hymnal-wraith', 'Hymnal Wraith', 'arcane', 'frost'),
    opponent('reliquary-archivist', 'Reliquary Archivist', 'fire', 'nature'),
    opponent('cloister-statue', 'Cloister Statue', 'nature', 'fire'),
  ],
  'stone-titan': [
    opponent('canyon-wyrm', 'Canyon Wyrm', 'frost', 'fire'),
    opponent('stone-idol', 'Stone Idol', 'nature', 'fire'),
    opponent('crystal-scorpion', 'Crystal Scorpion', 'nature', 'arcane'),
    opponent('jade-sentinel', 'Jade Sentinel', 'arcane', 'fire'),
    opponent('lapis-cobra', 'Lapis Cobra', 'frost', 'nature'),
    opponent('marble-orchid', 'Marble Orchid', 'arcane', 'nature'),
  ],
};

/** Everyone who can be met. */
export const ROSTER: Opponent[] = [...Object.values(ENEMY_POOLS), ...Object.values(BOSS_FAMILIES)].flat();

/** An act's three fights. Any normal enemy can stand in either of the first two, and the second is the harder place. */
const PLACES = ['first', 'second', 'boss'] as const;
type Place = (typeof PLACES)[number];

/** Act 1 values. Later acts multiply health and add gold. */
const PLACE_TUNING = {
  first: { maxHp: 140, rewardGold: 5 },
  second: { maxHp: 350, rewardGold: 7 },
  boss: { maxHp: 600, rewardGold: 10 },
};

const ACT_HEALTH = [1, 3, 7];
const ACTS = ACT_HEALTH.length;

/** The fights before a boss tighten in acts II–III so they stay meaningful once a build comes online. */
const LATE_SCALE: Record<Place, number[]> = {
  first: [1, 1.7, 1.8],
  second: [1, 1.22, 1.25],
  boss: [1, 1, 1],
};

export function actHealthMultiplier(act: number, place: Place = 'boss'): number {
  const base =
    act < ACT_HEALTH.length
      ? at(ACT_HEALTH, act)
      : at(ACT_HEALTH, ACT_HEALTH.length - 1) * Math.pow(2.2, act - (ACT_HEALTH.length - 1));
  const late = at(LATE_SCALE[place], Math.min(act, ACTS - 1));
  return base * late;
}

export interface EncounterOptions {
  /** An act's second fight and its boss have traits once the player has unlocked them. */
  traits?: boolean;
  /** Difficulty level, 0 to 6. */
  omen?: number;
  /** Shifting Table challenge: every opponent has the Shifting trait. */
  forceShifting?: boolean;
}

function draw<T>(pool: T[], count: number, random: () => number): T[] {
  const left = [...pool];
  const picked: T[] = [];
  for (let i = 0; i < count && left.length; i++) {
    picked.push(...left.splice(Math.floor(random() * left.length), 1));
  }
  return picked;
}

function traitCount(place: Place, act: number, omen: number) {
  if (act >= ACTS) {
    if (place === 'first') return 1;
    if (place === 'boss' && act >= ACTS + 1) return 3;
    return 2;
  }
  if (place === 'first') return act >= 2 ? 1 : 0;
  return omen >= 2 ? 2 : 1;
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

function fightHealth(place: Place, act: number, options: EncounterOptions): number {
  // First runs have no enemy traits; give Act III a modest bump so the finale still asks for a build.
  const traitlessScale = !options.traits && act === 2 && place !== 'boss' ? 1.15 : 1;
  return Math.round((PLACE_TUNING[place].maxHp * actHealthMultiplier(act, place) * traitlessScale) / 10) * 10;
}

/** An act's second fight and its boss take more than one good hand. Armored is already a limit on each hit, so it has no stages as well. */
function stageCount(place: Place, act: number, traits: TraitId[], traitsOpen = false) {
  if (place === 'first' || traits.includes('armored')) return 1;
  // A first run learns stages at its bosses, two at a time.
  if (!traitsOpen) return place === 'boss' ? 2 : 1;
  if (place === 'second') return act >= 1 ? 2 : 1;
  return act >= 1 ? 3 : 2;
}

/** An opponent as it stands in its act, with its traits drawn. */
function stage(opponent: Opponent, place: Place, act: number, random: () => number, options: EncounterOptions): Enemy {
  const tier: EnemyTier = place === 'boss' ? 'boss' : 'normal';
  const baseTraits = options.traits
    ? drawTraits(
        tier,
        traitCount(place, act, options.omen ?? 0),
        random,
        tier === 'boss' ? opponent.signatureTrait : undefined
      )
    : [];
  const traits = options.forceShifting && !baseTraits.includes('shifting')
    ? ['shifting' as TraitId, ...baseTraits]
    : baseTraits;
  const stages = stageCount(place, act, traits, options.traits);
  return {
    id: opponent.id,
    name: opponent.name,
    weakness: opponent.weakness,
    resistance: opponent.resistance,
    art: opponent.art,
    tier,
    ...(place === 'second' ? { second: true } : {}),
    act,
    traits,
    maxHp: fightHealth(place, act, options),
    ...(stages > 1 ? { stages } : {}),
    rewardGold: PLACE_TUNING[place].rewardGold + act,
    isBoss: tier === 'boss',
  };
}

/**
 * Swaps a drawn act's first two opponents for two of its boss's family. The places they held in the shared pool choose
 * who comes, so this takes no roll of its own and a seed still deals the cards it always has.
 */
function gather([first, second, boss]: Opponent[], seenIds?: Set<string>): Opponent[] {
  const all = boss && BOSS_FAMILIES[boss.id];
  if (!first || !second || !all) return [first, second, boss].filter((e) => e !== undefined);
  const fresh = all.filter((e) => !seenIds?.has(e.id));
  const openerPool = fresh.length ? fresh : all;
  const opener = at(openerPool, ENEMY_POOLS.normal.indexOf(first) % openerPool.length);
  const secondFresh = fresh.filter((e) => e !== opener);
  const rest = secondFresh.length ? secondFresh : all.filter((e) => e !== opener);
  return [opener, at(rest, ENEMY_POOLS.normal.indexOf(second) % rest.length), boss];
}

/** Nine fights: two normal enemies and a boss in each of three acts, with no enemy repeated. */
export function createEncounters(random = Math.random, options: EncounterOptions = {}): Enemy[] {
  const normals = draw(ENEMY_POOLS.normal, ACTS * 2, random);
  const bosses = draw(ENEMY_POOLS.boss, ACTS, random);
  return Array.from({ length: ACTS }, (_, act) => {
    const met = gather([at(normals, act), at(normals, act + ACTS), at(bosses, act)]);
    return PLACES.map((place, i) => stage(at(met, i), place, act, random, options));
  }).flat();
}

/** Three escalated fights for an Endless act (Act IV and beyond), avoiding recent repeats when possible. */
export function createEndlessAct(
  act: number,
  seenIds: Set<string>,
  random = Math.random,
  options: EncounterOptions = {}
): Enemy[] {
  const pick = (pool: Opponent[]) => {
    const fresh = pool.filter((e) => !seenIds.has(e.id));
    return oneOf(fresh.length ? fresh : pool, random);
  };
  const first = pick(ENEMY_POOLS.normal);
  const second = pick(ENEMY_POOLS.normal.filter((e) => e !== first));
  const met = gather([first, second, pick(ENEMY_POOLS.boss)], seenIds);
  return PLACES.map((place, i) => stage(at(met, i), place, act, random, options));
}

/** How much more health raised stakes give an opponent. */
const raisedHealth = (enemy: Enemy) => (enemy.second ? 1.35 : 1.4);

/** The same opponent with the stakes raised: more health, and one more trait once a run has them. */
export function raiseStakes(enemy: Enemy, traitsOpen: boolean, random: () => number): Enemy {
  if (enemy.isBoss || enemy.raised) return enemy;
  const pool = traitsOpen ? TRAIT_LIST.filter((t) => t.tiers.includes('normal') && !enemy.traits.includes(t.id)) : [];
  const extra = pool[Math.floor(random() * pool.length)]?.id;
  return {
    ...enemy,
    raised: true,
    maxHp: Math.round((enemy.maxHp * raisedHealth(enemy)) / 10) * 10,
    traits: extra ? [...enemy.traits, extra] : enemy.traits,
  };
}

/** Restores an enemy's artwork after loading a saved run. */
export function enemyArt(id: string) {
  return ROSTER.find((e) => e.id === id)?.art ?? '';
}
