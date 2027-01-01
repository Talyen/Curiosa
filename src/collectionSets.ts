/** A collection's banner, by the name of its file in assets/collection. */
export type CollectionArt =
  | 'wild' | 'road' | 'court' | 'hunt' | 'time' | 'workshop' | 'luck'
  | 'decks' | 'tables' | 'apothecary' | 'treatments' | 'pins' | 'bestiary' | 'traits' | 'omens' | 'ledger';

/** Where a piece without a painted place of its own stands: a dim painting, and its dark and light colors. */
export const PLACES = {
  decks: { deep: '#2b3a48', bright: '#d6e6f0' },
  tables: { deep: '#3b2734', bright: '#ecd6ac' },
  apothecary: { deep: '#452215', bright: '#ffba88' },
  bestiary: { deep: '#2a3a25', bright: '#cfe0a4' },
  omens: { deep: '#30263d', bright: '#d9e2b4' },
} as const;
export type Place = keyof typeof PLACES;

/** The Curios in the sets they are collected in. Every Curio belongs to exactly one, which the tests hold it to. */
export const CURIO_SETS: readonly { id: CollectionArt; name: string; curios: readonly string[] }[] = [
  { id: 'wild', name: 'Wild Elements', curios: ['ember-signet', 'glacial-prism', 'thornwood-idol', 'astral-astrolabe', 'elemental-chalice', 'prismatic-lens', 'chimera-crest', 'twin-prism', 'lingering-censer'] },
  { id: 'road', name: 'The Long Road', curios: ['runic-compass', 'dragonscale-brooch', 'unbroken-seal', 'four-pointed-star', 'twin-fang-dagger', 'gilded-tray', 'good-neighbors', 'tally-stick', 'harlequin-mask', 'scholars-quill'] },
  { id: 'court', name: 'Court and Echo', curios: ['sovereign-crown', 'usurper', 'court-mirror', 'mourning-locket', 'metronome', 'resonant-tuning-fork', 'mirror-frame', 'mimics-tooth', 'collectors-loupe', 'velvet-cord'] },
  { id: 'hunt', name: 'The Hunt', curios: ['bloodstone-ring', 'ward-breaker', 'hunters-ledger', 'null-prism', 'weathervane', 'lone-wolf', 'carving-knife', 'wax-seal'] },
  { id: 'time', name: 'Borrowed Time', curios: ['obsidian-hourglass', 'sundial', 'clockwork-key', 'alchemist-flask', 'empty-quiver', 'winnowing-fan', 'lead-plummet'] },
  { id: 'workshop', name: 'The Workshop', curios: ['curators-seal', 'pincushion', 'glaziers-kiln', 'amber-matrix', 'cinder-urn', 'prism-shard', 'bone-garden', 'silver-thimble', 'siphon-vial', 'alchemists-mortar'] },
  { id: 'luck', name: 'Luck and Gold', curios: ['gilded-coinpurse', 'minting-die', 'gilded-egg', 'wager-coin', 'beggars-bowl', 'humble-pie', 'assayers-scale', 'gamblers-sleeve', 'herbarium'] },
];
