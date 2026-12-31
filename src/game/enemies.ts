import { at, oneOf } from './list.ts';
import { abilityOf } from './threats.ts';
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

export const BOSSES: Opponent[] = [
  opponent('blight-treant', 'The Blight Treant', 'fire', 'nature', 'the-blight-treant', 'mending'),
  opponent('blood-countess', 'The Blood Countess', 'nature', 'arcane', 'the-blood-countess', 'embrace'),
  opponent('forge-golem', 'The Forge Golem', 'frost', 'fire', 'the-forge-golem', 'armored'),
  opponent('frostwarden', 'The Frostwarden', 'fire', 'frost', 'the-frostwarden', 'snowfall'),
  opponent('iron-bear', 'The Iron Bear', 'arcane', 'nature', 'iron-bear', 'ravenous'),
  opponent('seraph', 'The Seraph', 'arcane', 'fire', 'the-seraph', 'shifting'),
  opponent('stone-titan', 'The Stone Titan', 'nature', 'fire', 'the-stone-titan', 'rockslide'),
];

/** Every normal enemy belongs to one boss. They fill both fights before it and appear in no other act. */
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
export const ROSTER: Opponent[] = [...BOSSES, ...Object.values(BOSS_FAMILIES).flat()];

/** An act's three fights. Any normal enemy can stand in either of the first two, and the second is the harder place. */
const PLACES = ['first', 'second', 'boss'] as const;
type Place = (typeof PLACES)[number];

/** Act 1 values. Later acts multiply health and add gold. */
const PLACE_TUNING = {
  first: { maxHp: 140, rewardGold: 5 },
  second: { maxHp: 350, rewardGold: 7 },
  boss: { maxHp: 660, rewardGold: 10 },
};

const ACT_HEALTH = [1, 3, 7];
const ACTS = ACT_HEALTH.length;

/** Acts II and III tighten so they stay meaningful once a build comes online, and bosses only a little: more health there hurts plain play and strong builds barely notice. */
const LATE_SCALE: Record<Place, number[]> = {
  first: [1, 1.7, 1.8],
  second: [1, 1.22, 1.25],
  boss: [1, 1.15, 1.3],
};

function actHealthMultiplier(act: number, place: Place = 'boss'): number {
  const base =
    act < ACT_HEALTH.length
      ? at(ACT_HEALTH, act)
      : at(ACT_HEALTH, ACT_HEALTH.length - 1) * Math.pow(2.2, act - (ACT_HEALTH.length - 1));
  const late = at(LATE_SCALE[place], Math.min(act, ACTS - 1));
  return base * late;
}

export interface EncounterOptions {
  /** Difficulty level, 0 to 6. */
  omen?: number;
  /** All In: every normal enemy has two stages, as from Omen II. */
  everyoneStaged?: boolean;
  /** Shifting Table challenge: every opponent's trait is Shifting. */
  forceShifting?: boolean;
  /** The most one hit takes from an Armored opponent, if not the usual share. */
  armorCap?: number;
}

function draw<T>(pool: T[], count: number, random: () => number): T[] {
  const left = [...pool];
  const picked: T[] = [];
  for (let i = 0; i < count && left.length; i++) {
    picked.push(...left.splice(Math.floor(random() * left.length), 1));
  }
  return picked;
}

/** A boss has its own trait in every run. A normal enemy has none: its ability is the one thing to learn about it. */
const traitsOf = (opponent: Opponent, options: EncounterOptions): TraitId[] =>
  options.forceShifting ? ['shifting'] : opponent.signatureTrait ? [opponent.signatureTrait] : [];

const fightHealth = (place: Place, act: number) =>
  Math.round((PLACE_TUNING[place].maxHp * actHealthMultiplier(act, place)) / 10) * 10;

/** An act's second fight and its boss take more than one good hand. Armored is already a limit on each hit, so it has no stages as well. */
function stageCount(place: Place, act: number, traits: TraitId[]) {
  if (place === 'first' || traits.includes('armored')) return 1;
  if (place === 'second') return act >= 1 ? 2 : 1;
  return act >= 1 ? 3 : 2;
}

/** An opponent as it stands in its act. */
function stage(opponent: Opponent, place: Place, act: number, options: EncounterOptions): Enemy {
  const tier: EnemyTier = place === 'boss' ? 'boss' : 'normal';
  const trick = tier === 'normal' && abilityOf(opponent.id);
  const traits = traitsOf(opponent, options);
  // From Omen II no normal enemy falls to one hand. A trick needs more than one to be worth watching, so from act II it always has two stages.
  const staged = tier === 'normal' && ((options.omen ?? 0) >= 2 || options.everyoneStaged);
  const stages = staged || (trick && act >= 1) ? 2 : stageCount(place, act, traits);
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
    maxHp: fightHealth(place, act),
    ...(stages > 1 ? { stages } : {}),
    ...(options.armorCap && traits.includes('armored') ? { armorCap: options.armorCap } : {}),
    rewardGold: PLACE_TUNING[place].rewardGold + act,
    isBoss: tier === 'boss',
  };
}

/** An act's three opponents: two of the boss's family, then the boss. Those already met come only once the rest have. */
function gather(boss: Opponent, act: number, random: () => number, seenIds?: Set<string>): Opponent[] {
  const family = BOSS_FAMILIES[boss.id] ?? [];
  const order = draw(family, family.length, random);
  const fresh = order.filter((e) => !seenIds?.has(e.id));
  const ranked = [...fresh, ...order.filter((e) => !fresh.includes(e))];
  // A run opens with no Curios, so nobody who wants one stands first.
  const first = (act === 0 && ranked.find((e) => !abilityOf(e.id)?.onCurios)) || at(ranked, 0);
  return [first, at(ranked.filter((e) => e !== first), 0), boss];
}

/** Nine fights: two normal enemies and a boss in each of three acts, with no enemy repeated. */
export function createEncounters(random = Math.random, options: EncounterOptions = {}): Enemy[] {
  return draw(BOSSES, ACTS, random).flatMap((boss, act) => {
    const met = gather(boss, act, random);
    return PLACES.map((place, i) => stage(at(met, i), place, act, options));
  });
}

/** Three escalated fights for an Endless act (Act IV and beyond), avoiding recent repeats when possible. */
export function createEndlessAct(
  act: number,
  seenIds: Set<string>,
  random = Math.random,
  options: EncounterOptions = {}
): Enemy[] {
  const fresh = BOSSES.filter((e) => !seenIds.has(e.id));
  const met = gather(oneOf(fresh.length ? fresh : BOSSES, random), act, random, seenIds);
  return PLACES.map((place, i) => stage(at(met, i), place, act, options));
}

/** Restores an enemy's artwork after loading a saved run. */
export function enemyArt(id: string) {
  return ROSTER.find((e) => e.id === id)?.art ?? '';
}
