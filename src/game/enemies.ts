import type { ElementType, Enemy } from './types';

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

const tuning = {
  normal: { maxHp: 120, rewardGold: 6 },
  elite: { maxHp: 300, rewardGold: 8 },
  boss: { maxHp: 650, rewardGold: 12 },
};

export function createEncounters(random = Math.random): Enemy[] {
  return tiers.map((tier) => {
    const pool = ENEMY_POOLS[tier];
    const opponent = pool[Math.floor(random() * pool.length)];
    return { ...opponent, ...tuning[tier], isBoss: tier === 'boss' };
  });
}
