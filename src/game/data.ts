import type { CardSpec, ElementMeta, ElementType, Enemy, HandKind, Relic, RelicEffectResult, ScoringContext } from './types.ts';

export const ELEMENTS: Record<ElementType, ElementMeta> = {
  fire: {
    id: 'fire',
    name: 'Fire',
    color: '#ff6a2e',
    ink: '#b83a0c',
    bg: 'rgba(255, 106, 46, 0.16)',
    border: 'rgba(255, 106, 46, 0.55)',
  },
  frost: {
    id: 'frost',
    name: 'Frost',
    color: '#2fc6ee',
    ink: '#0a6292',
    bg: 'rgba(47, 198, 238, 0.16)',
    border: 'rgba(47, 198, 238, 0.55)',
  },
  nature: {
    id: 'nature',
    name: 'Nature',
    color: '#34d399',
    ink: '#137049',
    bg: 'rgba(52, 211, 153, 0.16)',
    border: 'rgba(52, 211, 153, 0.55)',
  },
  arcane: {
    id: 'arcane',
    name: 'Arcane',
    color: '#c084fc',
    ink: '#5f2bb0',
    bg: 'rgba(192, 132, 252, 0.16)',
    border: 'rgba(192, 132, 252, 0.55)',
  },
};

export const ELEMENT_LIST: ElementType[] = ['fire', 'frost', 'nature', 'arcane'];

export const MAX_RELICS = 5;

/** Scoring cards of an element, Chimeras included. */
const countElement = (ctx: ScoringContext, element: ElementType) => {
  let count = ctx.chimeras;
  for (const e of ctx.scoringElements) {
    if (e === element) count++;
  }
  return count;
};

/** How many different elements these cards can make, each Chimera standing in for one. */
export const distinctElements = (elements: ElementType[], chimeras: number) =>
  Math.min(ELEMENT_LIST.length, new Set(elements).size + chimeras);

/** Secret Flushes share levels with their rank hands, but still earn Flush rewards. */
const flushKinds: HandKind[] = ['flush', 'straight_flush', 'flush_house', 'flush_five'];
export const isFlushHand = (kind?: HandKind) => kind !== undefined && flushKinds.includes(kind);
export const flushCount = (hands: ScoringContext['runHands']) =>
  flushKinds.reduce((total, kind) => total + (hands?.[kind] ?? 0), 0);

/** A multiplier that starts small and builds with what the run has done, so an early find still has to be earned. */
function grown(start: number, step: number, times: number): RelicEffectResult {
  const x = Math.round((start + step * times) * 100) / 100;
  return { triggered: true, xMult: x, badge: `×${x}` };
}

const mult = (addMult: number): RelicEffectResult => ({ triggered: addMult > 0, addMult, badge: '+' + addMult });
const multiply = (triggered: boolean, x: number): RelicEffectResult =>
  triggered ? { triggered, xMult: x, badge: '×' + x } : { triggered };

export const RELIC_POOL: Relic[] = [
  {
    id: 'ember-signet',
    name: 'Pyre Heart',
    cost: 4,
    icon: 'flame',
    accent: '#ff5e42',
    description: 'Scoring {e:fire} cards give {r:+1, +2, +3… Mult}',
    evaluate: (ctx) => {
      const fires = countElement(ctx, 'fire');
      return mult((fires * (fires + 1)) / 2);
    },
  },
  {
    id: 'glacial-prism',
    name: 'Frostbite Prism',
    cost: 5,
    icon: 'snowflake',
    accent: '#38bdf8',
    description: 'Each {k:Held} {e:frost} gives {r:+3 Mult}',
    evaluate: (ctx) => mult(3 * ctx.heldFrost),
  },
  {
    id: 'thornwood-idol',
    name: 'Overgrowth Idol',
    cost: 5,
    icon: 'leaf',
    accent: '#34d399',
    // It changes the deck, in pokerEngine.ts and runCombat.ts.
    description: 'When {e:nature} scores, your highest {k:Held} card becomes {e:nature}',
  },
  {
    id: 'astral-astrolabe',
    name: 'Astral Astrolabe',
    cost: 8,
    icon: 'sparkles',
    accent: '#c084fc',
    description: '{e:arcane} counts as any element for Flushes',
  },
  {
    id: 'dragonscale-brooch',
    name: "Archmage's Portal",
    cost: 7,
    icon: 'crown',
    accent: '#f5b841',
    description: 'Aces count as any rank in Straights',
  },
  {
    id: 'sovereign-crown',
    name: 'Royal Decree',
    cost: 6,
    icon: 'shield',
    accent: '#fbbf24',
    description: '{k:Face} cards always score',
  },
  {
    id: 'twin-fang-dagger',
    name: 'Twin Fangs',
    cost: 4,
    icon: 'swords',
    accent: '#fb7185',
    description: 'Hands with 2 Pairs give {r:+12 Mult}',
    evaluate: (ctx) => {
      const unmatched = new Set<number>();
      let pairs = 0;
      for (const rank of ctx.scoringRanks) {
        if (unmatched.delete(rank)) pairs++;
        else unmatched.add(rank);
      }
      return mult(pairs >= 2 ? 12 : 0);
    },
  },
  {
    id: 'runic-compass',
    name: 'Wayfarer Compass',
    cost: 5,
    icon: 'compass',
    accent: '#60a5fa',
    description: 'Straights give {r:×2 Mult}\n{k:Grows} {r:×0.25} each Straight',
    evaluate: (ctx) => {
      if (ctx.patternKey !== 'straight' && ctx.patternKey !== 'straight_flush') {
        return { triggered: false };
      }
      return grown(2, 0.25, (ctx.runHands?.straight ?? 0) + (ctx.runHands?.straight_flush ?? 0));
    },
  },
  {
    id: 'elemental-chalice',
    name: 'Brimming Chalice',
    cost: 6,
    icon: 'goblet',
    accent: '#a78bfa',
    description: 'Flushes give {r:×1.75 Mult}\n{k:Grows} {r:×0.2} each Flush',
    evaluate: (ctx) => {
      if (!isFlushHand(ctx.patternKey)) {
        return { triggered: false };
      }
      return grown(1.75, 0.2, flushCount(ctx.runHands));
    },
  },
  {
    id: 'prismatic-lens',
    name: 'Prismatic Lens',
    cost: 8,
    icon: 'gem',
    accent: '#e879f9',
    description: 'The leftmost card you play counts as every element',
  },
  {
    id: 'alchemist-flask',
    name: "Hoarder's Backpack",
    cost: 4,
    icon: 'flask',
    accent: '#4ade80',
    description: 'Hold 1 extra card per unused {k:Discard}',
  },
  {
    id: 'empty-quiver',
    name: 'Empty Backpack',
    cost: 5,
    icon: 'swords',
    accent: '#fb923c',
    description: 'Gives {r:×2 Mult} with 0 {k:Discards} left',
    evaluate: (ctx) => multiply(ctx.discardsLeft === 0, 2),
  },
  {
    id: 'obsidian-hourglass',
    name: 'Hourglass',
    cost: 7,
    icon: 'hourglass',
    accent: '#f97316',
    description: 'Your {k:Final Play} gives {r:×3.5 Mult}',
    evaluate: (ctx) => multiply(ctx.turnsLeft === 1, 3.5),
  },
  {
    id: 'gilded-coinpurse',
    name: 'Bottomless Purse',
    cost: 4,
    icon: 'coins',
    accent: '#facc15',
    description: 'Earn {g:$1} extra interest per {g:$5} held on win',
  },
  {
    id: 'bloodstone-ring',
    name: 'Venom Ring',
    cost: 6,
    icon: 'ring',
    accent: '#f43f5e',
    description: 'Gives {r:+1 Mult} per {k:Weakness} hit this fight',
    evaluate: (ctx) => mult(ctx.weakHits),
  },
  {
    id: 'lone-wolf',
    name: 'Lone Wolf',
    cost: 7,
    icon: 'wand',
    accent: '#38bdf8',
    description: 'A {k:Solo} Play gives {r:×3 Mult}',
    evaluate: (ctx) => multiply(ctx.cardsPlayed === 1, 3),
  },
  {
    id: 'ward-breaker',
    name: 'Ward Breaker',
    cost: 5,
    icon: 'hammer',
    accent: '#f59e0b',
    description: '{k:Resisted} cards count as Weakness instead',
  },
  {
    id: 'hunters-ledger',
    name: 'Bounty Book',
    cost: 5,
    icon: 'book',
    accent: '#b45309',
    description: 'Earn {g:$1} for each {k:Weakness} hit',
  },
  {
    id: 'winnowing-fan',
    name: 'Winnowing Fan',
    cost: 4,
    icon: 'wind',
    accent: '#a3e635',
    description: 'Discarding 5 cards draws 6',
  },
  {
    id: 'sundial',
    name: 'Sundial',
    cost: 4,
    icon: 'sun',
    accent: '#fbbf24',
    description: 'Gives {r:×2 Mult} each fight until you {k:Discard}',
    evaluate: (ctx) => multiply(!ctx.fightDiscards, 2),
  },
  {
    id: 'mimics-tooth',
    name: "Mimic's Tooth",
    cost: 7,
    icon: 'bone',
    accent: '#e2e8f0',
    description: "Scoring cards copy your highest scoring card's Power",
  },
  {
    id: 'collectors-loupe',
    name: 'Magnifying Glass',
    cost: 5,
    icon: 'loupe',
    accent: '#93c5fd',
    description: 'Scoring 2s through 5s give {r:+4 Mult} each',
    evaluate: (ctx) => mult(4 * ctx.scoringRanks.filter((rank) => rank <= 5).length),
  },
  {
    id: 'curators-seal',
    name: 'Letter of Provenance',
    cost: 6,
    icon: 'stamp',
    accent: '#d98c5f',
    description: 'Each scoring {k:Treated} card gives {r:+4 Mult}',
    evaluate: (ctx) => mult(4 * ctx.scoringTreated),
  },
  {
    id: 'pincushion',
    name: 'Pincushion',
    cost: 5,
    icon: 'pin',
    accent: '#e0796b',
    description: 'Each scoring {k:Pinned} card gives {r:+6 Mult}',
    evaluate: (ctx) => mult(6 * ctx.scoringPins),
  },
  // These two change how cards score, in pokerEngine.ts, so their effect shows on the card.
  {
    id: 'assayers-scale',
    name: "Assayer's Scale",
    cost: 5,
    icon: 'scale',
    accent: '#e3b94f',
    description: '{k:Gilded} cards pay {g:$3} instead of {g:$1}',
  },
  {
    id: 'glaziers-kiln',
    name: "Glazier's Kiln",
    cost: 5,
    icon: 'flame',
    accent: '#8fdcec',
    description: "Each fight, your first Discard's highest card becomes {k:Crystal}",
  },
  {
    id: 'amber-matrix',
    name: 'Dragon in Amber',
    cost: 5,
    icon: 'gem',
    accent: '#d99b43',
    description: '{k:Fossils} score again',
    retrigger: 'fossil',
  },
  {
    id: 'chimera-crest',
    name: 'Motley Rooster',
    cost: 7,
    icon: 'sparkles',
    accent: '#c084fc',
    description: 'Scoring all 4 elements gives {r:×3 Mult}',
    evaluate: (ctx) => multiply(distinctElements(ctx.scoringElements, ctx.chimeras) === 4, 3),
  },
  {
    id: 'velvet-cord',
    name: 'Red Thread',
    cost: 4,
    icon: 'ring',
    accent: '#f43f5e',
    description: 'Each {k:Held} card matching a scoring rank gives {r:+4 Mult}',
    evaluate: (ctx) => mult(4 * ctx.heldMatches),
  },
  {
    id: 'harlequin-mask',
    name: 'Masquerade',
    cost: 6,
    icon: 'mask',
    accent: '#c792d9',
    description: '{k:Face} cards count as the same rank',
  },
  {
    id: 'gamblers-sleeve',
    name: 'Ace Up the Sleeve',
    cost: 4,
    icon: 'spade',
    accent: '#b9c4d6',
    description: 'A {k:Solo} card scores as an Ace',
  },
  {
    id: 'lingering-censer',
    name: 'Lingering Incense',
    cost: 5,
    icon: 'censer',
    accent: '#8fb8a8',
    description: 'A {k:Pure} Discard gives that element {r:+4 Mult} next Play',
    evaluate: (ctx) => mult(ctx.lingering ? 4 * countElement(ctx, ctx.lingering) : 0),
  },
  {
    id: 'scholars-quill',
    name: "Scholar's Quill",
    cost: 6,
    icon: 'feather',
    accent: '#60a5fa',
    description: 'Winning a fight levels up your winning hand',
  },
  {
    id: 'cinder-urn',
    name: 'Obsidian Urn',
    cost: 5,
    icon: 'flame',
    accent: '#f97316',
    description: "Each fight, your opening hand's lowest card becomes {k:Crystal}",
  },
  {
    id: 'unbroken-seal',
    name: 'Crimson Arch',
    cost: 6,
    icon: 'shield',
    accent: '#34d399',
    description: 'Each Straight can skip one rank',
  },
  {
    id: 'mirror-frame',
    name: 'Enchanted Mirror',
    cost: 8,
    icon: 'copy',
    accent: '#e2e8f0',
    description: 'Copies the scoring effect of the {k:Curio} to its right',
  },
  {
    id: 'four-pointed-star',
    name: 'Four-Pointed Star',
    cost: 7,
    icon: 'compass',
    accent: '#38bdf8',
    description: 'Flushes and Straights only need 4 cards',
  },
  {
    id: 'gilded-tray',
    name: 'Serving Tray',
    cost: 6,
    icon: 'scale',
    accent: '#f5b841',
    description: 'Playing a Pair makes all played cards score',
  },
  {
    id: 'twin-prism',
    name: 'Fire and Ice',
    cost: 7,
    icon: 'gem',
    accent: '#c084fc',
    description: '{e:fire} and {e:frost} count together for Flushes',
  },
  {
    id: 'minting-die',
    name: 'Coin Carp',
    cost: 4,
    icon: 'coins',
    accent: '#facc15',
    description: 'Discarding a Pair earns {g:$2}',
  },
  {
    id: 'gilded-egg',
    name: 'Golden Egg',
    cost: 4,
    icon: 'egg',
    accent: '#eab308',
    description: 'Gains {g:+$3} sell value after each win',
  },
  // Curios that change what counts as a hand, in pokerEngine.ts
  {
    id: 'usurper',
    name: 'The Usurper',
    cost: 7,
    icon: 'crown',
    accent: '#c2413b',
    description: '2s take the rank of the highest card you play',
  },
  {
    id: 'good-neighbors',
    name: 'Good Neighbors',
    cost: 5,
    icon: 'copy',
    accent: '#d98c5f',
    description: '2 Pairs one rank apart make a Full House',
  },
  {
    id: 'humble-pie',
    name: 'Humble Pie',
    cost: 5,
    icon: 'cup',
    accent: '#d9a441',
    description: '5 cards of 5 or lower make a Full House',
  },
  // It changes the deck, in runState.ts.
  {
    id: 'bone-garden',
    name: 'Bone Garden',
    cost: 6,
    icon: 'bone',
    accent: '#a3b18a',
    description: 'Destroyed cards return next fight as {k:Fossils}',
  },
  // Retrigger and per-card engines (evaluated in pokerEngine.ts so cards visually retrigger).
  {
    id: 'metronome',
    name: 'Brass Metronome',
    cost: 6,
    icon: 'repeat',
    accent: '#d9a441',
    description: 'Every 2nd scoring card scores again',
    retrigger: 'even',
  },
  {
    id: 'court-mirror',
    name: 'Bell Queen',
    cost: 7,
    icon: 'bell',
    accent: '#fbbf24',
    description: '{k:Face} cards score again',
    retrigger: 'face',
  },
  {
    id: 'silver-thimble',
    name: 'Silver Thimble',
    cost: 6,
    icon: 'ring',
    accent: '#cbd5e1',
    description: 'Winning a fight turns your highest held card {k:Talisman}',
  },
  // Scaling xMult Curios
  {
    id: 'prism-shard',
    name: 'Glass Cat',
    cost: 7,
    icon: 'gem',
    accent: '#9fe3f0',
    description: '{k:Grows} {r:×0.3 Mult} each time a {k:Crystal} shatters',
    evaluate: (ctx) => ctx.shatters ? grown(1, 0.3, ctx.shatters) : { triggered: false },
  },
  {
    id: 'alchemists-mortar',
    name: "Alchemist's Mortar",
    cost: 7,
    icon: 'flask',
    accent: '#4ade80',
    description: '{k:Grows} {r:×0.3 Mult} for every {k:Reagent} you use',
    evaluate: (ctx) => ctx.reagentsUsed ? grown(1, 0.3, ctx.reagentsUsed) : { triggered: false },
  },
  {
    id: 'wager-coin',
    name: 'Swallow Tattoo',
    cost: 6,
    icon: 'award',
    accent: '#f59e0b',
    description: '{k:Grows} {r:×1 Mult} when your {k:Final Play} beats a boss',
    evaluate: (ctx) => ctx.finalPlayWins ? grown(1, 1, ctx.finalPlayWins) : { triggered: false },
  },
  // Elemental rule-benders
  {
    id: 'resonant-tuning-fork',
    name: 'Tuning Fork',
    cost: 7,
    icon: 'wand',
    accent: '#38bdf8',
    description: "Cards matching your first scoring card's rank score again",
    retrigger: 'matching',
  },
  {
    id: 'null-prism',
    name: 'Void Prism',
    cost: 7,
    icon: 'shield',
    accent: '#94a3b8',
    description: '{k:Grows} {r:×0.1 Mult} each time a {k:Resisted} card scores',
    evaluate: (ctx) => ctx.resistedScored ? grown(1, 0.1, ctx.resistedScored) : { triggered: false },
  },
  {
    id: 'weathervane',
    name: 'Weather Vane',
    cost: 5,
    icon: 'compass',
    accent: '#8fb8a8',
    description: "A {k:Pure} Discard changes the enemy's Weakness to that element",
  },
  // In-combat deck-feeding engines
  {
    id: 'carving-knife',
    name: 'Carving Knife',
    cost: 6,
    icon: 'scissors',
    accent: '#cbd5e1',
    description: 'Discarding 1 card alone removes it from your deck',
  },
  {
    id: 'wax-seal',
    name: 'Wax Seal',
    cost: 7,
    icon: 'stamp',
    accent: '#fb7185',
    description: 'Winning with a {k:Solo} Play copies that card',
  },
  {
    id: 'herbarium',
    name: 'Field Press',
    cost: 6,
    icon: 'bookmark',
    accent: '#34d399',
    description: 'Your first {k:Pure} Discard each fight gives matching Salts',
  },
  // Trade-off, sacrifice, and held-in-hand Curios
  {
    id: 'siphon-vial',
    name: 'Essence Extractor',
    cost: 7,
    icon: 'flask',
    accent: '#a855f7',
    description: 'Strips scoring {k:Treatments}\n{k:Grows} {r:×0.35 Mult} each',
    evaluate: (ctx) => ctx.treatmentsAbsorbed ? grown(1, 0.35, ctx.treatmentsAbsorbed) : { triggered: false },
  },
  {
    id: 'clockwork-key',
    name: 'Wind-Up Tree',
    cost: 7,
    icon: 'key',
    accent: '#f59e0b',
    description: 'Spending your last {k:Discard} gives +1 {k:Play}',
  },
  {
    id: 'lead-plummet',
    name: 'Lead Weight',
    cost: 7,
    icon: 'anvil',
    accent: '#94a3b8',
    description: 'Gives {r:×3 Mult} if every {k:Held} card is 10+',
    evaluate: (ctx) => multiply(ctx.lowestHeld >= 10, 3),
  },
  {
    id: 'tally-stick',
    name: 'Tally Stick',
    cost: 5,
    icon: 'pen',
    accent: '#4ade80',
    description: '{k:Grows} {r:+6 Mult} per repeat\nAnother hand or fight resets',
    evaluate: (ctx) => mult(ctx.lastHand === ctx.patternKey ? 6 * (ctx.handStreak ?? 0) : 0),
  },
  {
    id: 'beggars-bowl',
    name: "Beggar's Bowl",
    cost: 5,
    icon: 'cup',
    accent: '#d98c5f',
    description: 'Gives {r:×2 Mult} while you hold {g:$4} or less',
    evaluate: (ctx) => multiply(ctx.gold <= 4, 2),
  },
  {
    id: 'mourning-locket',
    name: 'Mourning Locket',
    cost: 4,
    icon: 'heart',
    accent: '#fb7185',
    description: 'Gives {r:+4 Mult} per {k:Face} card discarded this fight',
    evaluate: (ctx) => mult(4 * ctx.discardedFaces),
  },
];

/** A resisted hand keeps half its damage. With `bitterResistance` (the fifth Omen), each card subtracts twice as much and a quarter is left. */
export function computeElementalMultiplier(
  scoringElements: ElementType[],
  enemy: Enemy,
  bitterResistance = false,
  options: { ignoreResistance?: boolean; invertResistance?: boolean } = {}
): { mult: number; hitWeakness: boolean; hitResistance: boolean } {
  let weakHits = 0;
  let resistHits = 0;
  for (const e of scoringElements) {
    if (e === enemy.weakness) weakHits++;
    if (e === enemy.resistance) resistHits++;
  }
  const effectiveWeak = options.invertResistance ? weakHits + resistHits : weakHits;
  const effectiveResist = options.invertResistance ? 0 : resistHits;
  const resistStep = options.ignoreResistance ? 0 : bitterResistance ? 0.5 : 0.25;
  const raw = 1 + effectiveWeak * 0.25 - effectiveResist * resistStep;
  const mult = Math.max(bitterResistance ? 0.25 : 0.5, Math.round(raw * 100) / 100);
  return { mult, hitWeakness: effectiveWeak > 0, hitResistance: effectiveResist > 0 };
}

/**
 * A Curio at $7 or more turns up less often in the early acts, where it would fill a shelf with things the purse can't reach.
 * The player sees only the price.
 */
const DEAR = 7;
const DEAR_ODDS = [0.35, 0.7, 1];
const offerOdds = (r: Relic, act: number) => (r.cost < DEAR ? 1 : DEAR_ODDS[Math.min(2, Math.max(0, act))]!);

/**
 * What a Curio is for, beyond helping any hand. Those that start a build work alone from the first hand, cost little and
 * are open to every player. The rest ask for something the build already does. The player is never shown any of this.
 */
export type BuildId = 'element' | 'straights' | 'court' | 'kindred' | 'lone' | 'glass' | 'held';
export const BUILDS: Record<BuildId, { starts: string[]; follows: string[] }> = {
  element: { starts: ['ember-signet', 'elemental-chalice'], follows: ['astral-astrolabe', 'twin-prism', 'prismatic-lens', 'lingering-censer', 'thornwood-idol'] },
  straights: { starts: ['runic-compass', 'unbroken-seal'], follows: ['four-pointed-star', 'dragonscale-brooch'] },
  court: { starts: ['sovereign-crown', 'mourning-locket'], follows: ['court-mirror', 'harlequin-mask', 'mimics-tooth', 'lead-plummet'] },
  kindred: { starts: ['twin-fang-dagger', 'gilded-tray'], follows: ['minting-die', 'resonant-tuning-fork', 'good-neighbors', 'usurper'] },
  lone: { starts: ['gamblers-sleeve', 'lone-wolf'], follows: ['wax-seal', 'carving-knife'] },
  glass: { starts: ['cinder-urn', 'glaziers-kiln'], follows: ['prism-shard', 'curators-seal', 'bone-garden'] },
  held: { starts: ['velvet-cord', 'glacial-prism'], follows: ['alchemist-flask', 'silver-thimble'] },
};
const MEMBERS = Object.values(BUILDS).map(({ starts, follows }) => [...starts, ...follows]);
export const STARTERS = Object.values(BUILDS).flatMap(({ starts }) => starts);
/**
 * What the shopkeeper lays out before the first fight. These three win far more often than the rest when a run opens with
 * them, so they are only sold.
 */
const NEVER_FREE = ['glacial-prism', 'gilded-tray', 'twin-fang-dagger'];
export const OPENERS = STARTERS.filter((id) => !NEVER_FREE.includes(id));

/** Curios that go with any of these, and are not among them. */
export const companions = (ids: string[]) =>
  [...new Set(MEMBERS.filter((build) => build.some((id) => ids.includes(id))).flat())].filter((id) => !ids.includes(id));

/** Curios that each start a different build, every build as likely as another. */
export function pickStarters(shownIds: string[], count: number, unlockedIds: string[], random: () => number): Relic[] {
  const open = Object.values(BUILDS)
    .map(({ starts }) => RELIC_POOL.filter((r) => starts.includes(r.id) && unlockedIds.includes(r.id) && !shownIds.includes(r.id)))
    .filter((starts) => starts.length);
  const draw = <T>(from: T[]) => from.splice(Math.floor(random() * from.length), 1);
  return Array.from({ length: Math.min(count, open.length) }, () => draw(draw(open).flat())).flat();
}

/** Curios that act only on cards changed in one way. They wait until the deck has such a card, so none is dead on the shelf. */
const ACTS_ON: Record<string, (card: CardSpec) => boolean> = {
  'amber-matrix': (c) => c.treatment === 'fossil',
  'assayers-scale': (c) => c.treatment === 'gilded',
  'prism-shard': (c) => c.treatment === 'crystal',
  pincushion: (c) => Boolean(c.pin),
  'curators-seal': (c) => Boolean(c.treatment),
  'siphon-vial': (c) => Boolean(c.treatment),
};
export const hasUseFor = (id: string, deck: CardSpec[]) => !ACTS_ON[id] || deck.some(ACTS_ON[id]);

/**
 * Offers come only from the Curios the player has unlocked, any as likely as another but for the dear ones early on.
 * One that works on changed cards waits for the deck to have some.
 */
export function pickRandomShopRelics(
  ownedIds: string[],
  count: number,
  unlockedIds: string[],
  random = Math.random,
  act = 0,
  deck?: CardSpec[]
): Relic[] {
  const available = RELIC_POOL.filter((r) => unlockedIds.includes(r.id) && !ownedIds.includes(r.id) && (!deck || hasUseFor(r.id, deck)));
  const picked: Relic[] = [];
  while (picked.length < count && available.length) {
    const total = available.reduce((sum, r) => sum + offerOdds(r, act), 0);
    let roll = random() * total;
    let idx = available.findIndex((r) => (roll -= offerOdds(r, act)) < 0);
    if (idx < 0) idx = available.length - 1;
    picked.push(...available.splice(idx, 1));
  }
  return picked;
}
