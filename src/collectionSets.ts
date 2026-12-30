import type { CabinetSection } from './preload';

/** A chapter's painting, by the name of its file in assets/collection. */
export type ChapterArt =
  | 'wild' | 'road' | 'court' | 'hunt' | 'time' | 'workshop' | 'luck'
  | 'decks' | 'tables' | 'apothecary' | 'bestiary' | 'omens' | 'ledger';

/** The paper a chapter is bound on and the ink its name is set in, both mixed from its painting. */
export const CHAPTER_LOOK: Record<ChapterArt, { page: string; ink: string }> = {
  wild: { page: '#22323b', ink: '#b9e4ee' },
  road: { page: '#29423f', ink: '#f0cfae' },
  court: { page: '#411a1f', ink: '#f7b3a8' },
  hunt: { page: '#24345a', ink: '#d5e4ff' },
  time: { page: '#3a2f22', ink: '#ecd09a' },
  workshop: { page: '#43281a', ink: '#ffbd85' },
  luck: { page: '#1a3a42', ink: '#f4d680' },
  decks: { page: '#2b3a48', ink: '#d6e6f0' },
  tables: { page: '#3b2734', ink: '#ecd6ac' },
  apothecary: { page: '#452215', ink: '#ffba88' },
  bestiary: { page: '#2a3a25', ink: '#cfe0a4' },
  omens: { page: '#30263d', ink: '#d9e2b4' },
  ledger: { page: '#21343d', ink: '#efe2c4' },
};

/** What opens each part of the album. */
export const SECTION_ART: Record<CabinetSection, ChapterArt> = {
  curios: 'wild', decks: 'decks', tables: 'tables', apothecary: 'apothecary', bestiary: 'bestiary', omens: 'omens', ledger: 'ledger',
};

/** The Curios in the sets they are collected in. Every Curio belongs to exactly one, which the tests hold it to. */
export const CURIO_SETS: readonly { id: ChapterArt; name: string; curios: readonly string[] }[] = [
  { id: 'wild', name: 'Wild Elements', curios: ['ember-signet', 'glacial-prism', 'thornwood-idol', 'astral-astrolabe', 'elemental-chalice', 'prismatic-lens', 'chimera-crest', 'twin-prism', 'lingering-censer'] },
  { id: 'road', name: 'The Long Road', curios: ['runic-compass', 'dragonscale-brooch', 'unbroken-seal', 'four-pointed-star', 'twin-fang-dagger', 'gilded-tray', 'tally-stick', 'harlequin-mask', 'scholars-quill'] },
  { id: 'court', name: 'Court and Echo', curios: ['sovereign-crown', 'court-mirror', 'mourning-locket', 'metronome', 'resonant-tuning-fork', 'mirror-frame', 'mimics-tooth', 'collectors-loupe', 'velvet-cord'] },
  { id: 'hunt', name: 'The Hunt', curios: ['bloodstone-ring', 'ward-breaker', 'hunters-ledger', 'null-prism', 'weathervane', 'lone-wolf', 'carving-knife', 'wax-seal'] },
  { id: 'time', name: 'Borrowed Time', curios: ['obsidian-hourglass', 'sundial', 'clockwork-key', 'alchemist-flask', 'empty-quiver', 'winnowing-fan', 'lead-plummet'] },
  { id: 'workshop', name: 'The Workshop', curios: ['curators-seal', 'pincushion', 'glaziers-kiln', 'amber-matrix', 'cinder-urn', 'prism-shard', 'silver-thimble', 'siphon-vial', 'alchemists-mortar'] },
  { id: 'luck', name: 'Luck and Gold', curios: ['gilded-coinpurse', 'minting-die', 'gilded-egg', 'wager-coin', 'beggars-bowl', 'assayers-scale', 'gamblers-sleeve', 'herbarium'] },
];
