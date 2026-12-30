import type { ElementMeta, ElementType, Enemy, HandKind, Relic, RelicEffectResult, ScoringContext } from './types.ts';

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
const countElement = (ctx: ScoringContext, element: ElementType) =>
  ctx.scoringElements.filter((e) => e === element).length + ctx.chimeras;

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

/** Three or more scoring cards of one rank. */
export const isKindred = (ranks: number[]) => ranks.some((r) => ranks.filter((x) => x === r).length >= 3);

const mult = (addMult: number): RelicEffectResult => ({ triggered: addMult > 0, addMult, badge: '+' + addMult });
const power = (addPower: number): RelicEffectResult => ({ triggered: addPower > 0, addPower, badge: '+' + addPower });
const multiply = (triggered: boolean, x: number): RelicEffectResult =>
  triggered ? { triggered, xMult: x, badge: '×' + x } : { triggered };

export const RELIC_POOL: Relic[] = [
  {
    id: 'ember-signet',
    name: 'Pyre Heart',
    rarity: 'common',
    cost: 4,
    icon: 'flame',
    accent: '#ff5e42',
    description: 'Each scoring {e:fire} gives {r:+1 Mult} per scoring {e:fire}',
    evaluate: (ctx) => mult(countElement(ctx, 'fire') ** 2),
  },
  {
    id: 'glacial-prism',
    name: 'Frostbite Prism',
    rarity: 'uncommon',
    cost: 5,
    icon: 'snowflake',
    accent: '#38bdf8',
    description: 'Each {k:Held} {e:frost} gives {r:+3 Mult}',
    evaluate: (ctx) => mult(3 * ctx.heldFrost),
  },
  {
    id: 'thornwood-idol',
    name: 'Overgrowth Idol',
    rarity: 'common',
    cost: 4,
    icon: 'leaf',
    accent: '#34d399',
    description: 'Permanently gains {b:+1 Power} whenever {e:nature} scores',
    evaluate: (ctx) => power(ctx.natureScored),
  },
  {
    id: 'astral-astrolabe',
    name: 'Astral Astrolabe',
    rarity: 'rare',
    cost: 8,
    icon: 'sparkles',
    accent: '#c084fc',
    description: '{e:arcane} counts as any element for Flushes',
  },
  {
    id: 'dragonscale-brooch',
    name: "Archmage's Portal",
    rarity: 'rare',
    cost: 7,
    icon: 'crown',
    accent: '#f5b841',
    description: 'Aces connect Kings and 2s in Straights',
  },
  {
    id: 'sovereign-crown',
    name: 'Royal Decree',
    rarity: 'uncommon',
    cost: 6,
    icon: 'shield',
    accent: '#fbbf24',
    description: '{k:Face} cards always score',
  },
  {
    id: 'twin-fang-dagger',
    name: 'Twin Fangs',
    rarity: 'common',
    cost: 4,
    icon: 'swords',
    accent: '#fb7185',
    description: 'Each scoring Pair gives {r:+4 Mult}',
    evaluate: (ctx) => {
      const unmatched = new Set<number>();
      let pairs = 0;
      for (const rank of ctx.scoringRanks) {
        if (unmatched.delete(rank)) pairs++;
        else unmatched.add(rank);
      }
      return mult(4 * pairs);
    },
  },
  {
    id: 'runic-compass',
    name: 'Wayfarer Compass',
    rarity: 'uncommon',
    cost: 5,
    icon: 'compass',
    accent: '#60a5fa',
    description: 'Straights give {r:×3 Mult}\n{k:Grows} {r:×0.4} each Straight',
    evaluate: (ctx) => {
      if (ctx.patternKey !== 'straight' && ctx.patternKey !== 'straight_flush') {
        return { triggered: false };
      }
      return grown(3, 0.4, (ctx.runHands?.straight ?? 0) + (ctx.runHands?.straight_flush ?? 0));
    },
  },
  {
    id: 'elemental-chalice',
    name: 'Brimming Chalice',
    rarity: 'uncommon',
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
    rarity: 'rare',
    cost: 7,
    icon: 'gem',
    accent: '#e879f9',
    description: 'Gives {r:+3 Mult} for each element you score',
    evaluate: (ctx) => mult(3 * distinctElements(ctx.scoringElements, ctx.chimeras)),
  },
  {
    id: 'alchemist-flask',
    name: "Hoarder's Satchel",
    rarity: 'common',
    cost: 4,
    icon: 'flask',
    accent: '#4ade80',
    description: 'Hold 1 extra card per unused {k:Discard}',
  },
  {
    id: 'empty-quiver',
    name: 'Empty Satchel',
    rarity: 'uncommon',
    cost: 5,
    icon: 'swords',
    accent: '#fb923c',
    description: 'Gives {r:×2 Mult} with 0 {k:Discards} left',
    evaluate: (ctx) => multiply(ctx.discardsLeft === 0, 2),
  },
  {
    id: 'obsidian-hourglass',
    name: 'Hourglass',
    rarity: 'rare',
    cost: 7,
    icon: 'hourglass',
    accent: '#f97316',
    description: 'Your {k:Final Play} gives {r:×3.5 Mult}',
    evaluate: (ctx) => {
      if (ctx.turnsLeft !== 1) return { triggered: false };
      return { triggered: true, xMult: 3.5, badge: '×3.5' };
    },
  },
  {
    id: 'gilded-coinpurse',
    name: 'Bottomless Purse',
    rarity: 'common',
    cost: 4,
    icon: 'coins',
    accent: '#facc15',
    description: 'Earn {g:$1} extra interest per {g:$5} held on win',
  },
  {
    id: 'bloodstone-ring',
    name: 'Venom Ring',
    rarity: 'uncommon',
    cost: 6,
    icon: 'ring',
    accent: '#f43f5e',
    description: 'Gives {r:+1 Mult} per {k:Weakness} hit this fight',
    evaluate: (ctx) => mult(ctx.weakHits),
  },
  {
    id: 'lone-wolf',
    name: 'Lone Wolf',
    rarity: 'rare',
    cost: 7,
    icon: 'wand',
    accent: '#38bdf8',
    description: 'A {k:Solo} Play gives {r:×3 Mult}',
    evaluate: (ctx) => multiply(ctx.cardsPlayed === 1, 3),
  },
  {
    id: 'ward-breaker',
    name: 'Ward Breaker',
    rarity: 'uncommon',
    cost: 5,
    icon: 'hammer',
    accent: '#f59e0b',
    description: '{k:Resisted} cards count as Weakness instead',
  },
  {
    id: 'hunters-ledger',
    name: 'Bounty Book',
    rarity: 'uncommon',
    cost: 5,
    icon: 'book',
    accent: '#b45309',
    description: 'Earn {g:$1} for each {k:Weakness} hit',
  },
  {
    id: 'winnowing-fan',
    name: 'Winnowing Fan',
    rarity: 'common',
    cost: 4,
    icon: 'wind',
    accent: '#a3e635',
    description: 'Discarding 5 cards draws 6',
  },
  {
    id: 'sundial',
    name: 'Sundial',
    rarity: 'common',
    cost: 4,
    icon: 'sun',
    accent: '#fbbf24',
    description: 'Your first Play each fight gives {r:×2 Mult}',
    evaluate: (ctx) => multiply(ctx.firstPlay, 2),
  },
  {
    id: 'mimics-tooth',
    name: "Mimic's Tooth",
    rarity: 'rare',
    cost: 7,
    icon: 'bone',
    accent: '#e2e8f0',
    description: "Scoring cards copy your highest scoring card's Power",
  },
  {
    id: 'collectors-loupe',
    name: 'Magnifying Glass',
    rarity: 'uncommon',
    cost: 5,
    icon: 'loupe',
    accent: '#93c5fd',
    description: 'Scoring 2s through 5s give {r:+4 Mult} each',
    evaluate: (ctx) => mult(4 * ctx.scoringRanks.filter((rank) => rank <= 5).length),
  },
  {
    id: 'curators-seal',
    name: 'Certificate of Authenticity',
    rarity: 'uncommon',
    cost: 6,
    icon: 'stamp',
    accent: '#d98c5f',
    description: 'Each scoring {k:Treated} card gives {r:+4 Mult}',
    evaluate: (ctx) => mult(4 * ctx.scoringTreated),
  },
  {
    id: 'pincushion',
    name: 'Pincushion',
    rarity: 'uncommon',
    cost: 5,
    icon: 'pin',
    accent: '#e0796b',
    description: 'Each scoring {k:Pinned} card gives {r:+6 Mult}',
    evaluate: (ctx) => {
      if (ctx.scoringPins === 0) return { triggered: false };
      const mult = ctx.scoringPins * 6;
      return { triggered: true, addMult: mult, badge: `+${mult}` };
    },
  },
  // These two change how cards score, in pokerEngine.ts, so their effect shows on the card.
  {
    id: 'assayers-scale',
    name: "Assayer's Scale",
    rarity: 'uncommon',
    cost: 5,
    icon: 'scale',
    accent: '#e3b94f',
    description: '{k:Gilded} cards pay {g:$3} instead of {g:$1}',
  },
  {
    id: 'glaziers-kiln',
    name: "Glazier's Kiln",
    rarity: 'rare',
    cost: 7,
    icon: 'flame',
    accent: '#8fdcec',
    description: '{k:Crystal} cards crack when scored\nThey never {k:Shatter}',
  },
  {
    id: 'amber-matrix',
    name: 'Amber Prison',
    rarity: 'uncommon',
    cost: 5,
    icon: 'gem',
    accent: '#d99b43',
    description: '{k:Fossils} score twice',
    retrigger: 'fossil',
  },
  {
    id: 'chimera-crest',
    name: 'Chimera Crest',
    rarity: 'rare',
    cost: 7,
    icon: 'sparkles',
    accent: '#c084fc',
    description: 'Scoring all 4 elements gives {r:×3 Mult}',
    evaluate: (ctx) => multiply(distinctElements(ctx.scoringElements, ctx.chimeras) === 4, 3),
  },
  {
    id: 'velvet-cord',
    name: 'Red Thread',
    rarity: 'common',
    cost: 4,
    icon: 'ring',
    accent: '#f43f5e',
    description: '{k:Held} cards matching a scoring rank give {r:+4 Mult}',
    evaluate: (ctx) => mult(4 * ctx.heldMatches),
  },
  {
    id: 'harlequin-mask',
    name: 'Masquerade',
    rarity: 'uncommon',
    cost: 6,
    icon: 'mask',
    accent: '#c792d9',
    description: 'Playing a different hand from last Play gives {r:×2 Mult}',
    evaluate: (ctx) => multiply(!!ctx.previousHand && ctx.previousHand !== ctx.patternKey, 2),
  },
  {
    id: 'gamblers-sleeve',
    name: 'Ace Up the Sleeve',
    rarity: 'common',
    cost: 4,
    icon: 'spade',
    accent: '#b9c4d6',
    description: 'Playing 1 card alone scores it as an Ace',
  },
  {
    id: 'lingering-censer',
    name: 'Lingering Incense',
    rarity: 'uncommon',
    cost: 5,
    icon: 'censer',
    accent: '#8fb8a8',
    description: 'A {k:Pure} Discard gives that element {r:+4 Mult} next Play',
    evaluate: (ctx) => {
      const count = ctx.lingering ? countElement(ctx, ctx.lingering) : 0;
      if (count === 0) return { triggered: false };
      return { triggered: true, addMult: count * 4, badge: `+${count * 4}` };
    },
  },
  {
    id: 'scholars-quill',
    name: "Scholar's Quill",
    rarity: 'uncommon',
    cost: 6,
    icon: 'feather',
    accent: '#60a5fa',
    description: 'Winning a fight levels up your winning hand',
  },
  {
    id: 'cinder-urn',
    name: 'Vessel of Ashes',
    rarity: 'common',
    cost: 5,
    icon: 'flame',
    accent: '#f97316',
    // The card turns before it scores, in pokerEngine.ts, so the glass pays at once.
    description: 'Shattered {k:Crystals} return intact after the fight',
  },
  {
    id: 'unbroken-seal',
    name: 'Crimson Arch',
    rarity: 'uncommon',
    cost: 6,
    icon: 'shield',
    accent: '#34d399',
    description: 'Straights can bridge gaps of 1 rank',
  },
  {
    id: 'mirror-frame',
    name: 'Enchanted Mirror',
    rarity: 'rare',
    cost: 8,
    icon: 'copy',
    accent: '#e2e8f0',
    description: 'Copies the scoring effect of the {k:Curio} to its right',
  },
  {
    id: 'four-pointed-star',
    name: 'Four-Pointed Star',
    rarity: 'rare',
    cost: 7,
    icon: 'compass',
    accent: '#38bdf8',
    description: 'Flushes and Straights only need 4 cards',
  },
  {
    id: 'gilded-tray',
    name: 'Serving Tray',
    rarity: 'uncommon',
    cost: 6,
    icon: 'scale',
    accent: '#f5b841',
    description: 'Playing a Pair makes all played cards score',
  },
  {
    id: 'twin-prism',
    name: 'Fire and Ice',
    rarity: 'rare',
    cost: 7,
    icon: 'gem',
    accent: '#c084fc',
    description: '{e:fire} and {e:frost} count together for Flushes',
  },
  {
    id: 'minting-die',
    name: 'Minting Die',
    rarity: 'common',
    cost: 4,
    icon: 'coins',
    accent: '#facc15',
    description: 'Earn {g:$1} for each duplicate rank you score',
  },
  {
    id: 'gilded-egg',
    name: 'Golden Egg',
    rarity: 'common',
    cost: 4,
    icon: 'egg',
    accent: '#eab308',
    description: 'Gains {g:+$3} sell value after each win',
  },
  // Retrigger and per-card engines (evaluated in pokerEngine.ts so cards visually retrigger).
  {
    id: 'metronome',
    name: 'Brass Metronome',
    rarity: 'uncommon',
    cost: 6,
    icon: 'repeat',
    accent: '#d9a441',
    description: '{k:Retrigger} every 2nd scoring card',
    retrigger: 'even',
  },
  {
    id: 'court-mirror',
    name: 'Royal Summons',
    rarity: 'rare',
    cost: 7,
    icon: 'bell',
    accent: '#fbbf24',
    description: '{k:Retrigger} all scoring {k:Face} cards',
    retrigger: 'face',
  },
  {
    id: 'silver-thimble',
    name: 'Silver Thimble',
    rarity: 'uncommon',
    cost: 6,
    icon: 'ring',
    accent: '#cbd5e1',
    description: 'Winning a fight turns your highest held card {k:Talisman}',
  },
  // Scaling xMult Curios
  {
    id: 'prism-shard',
    name: 'Shattered Prism',
    rarity: 'rare',
    cost: 7,
    icon: 'gem',
    accent: '#9fe3f0',
    description: '{k:Grows} {r:×0.3 Mult} each time a {k:Crystal} shatters',
    evaluate: (ctx) => ctx.shatters ? grown(1, 0.3, ctx.shatters) : { triggered: false },
  },
  {
    id: 'alchemists-mortar',
    name: "Alchemist's Mortar",
    rarity: 'rare',
    cost: 7,
    icon: 'flask',
    accent: '#4ade80',
    description: '{k:Grows} {r:×0.3 Mult} for every {k:Reagent} you use',
    evaluate: (ctx) => {
      const used = ctx.reagentsUsed ?? 0;
      if (used <= 0) return { triggered: false };
      const x = Math.round((1 + used * 0.3) * 100) / 100;
      return { triggered: true, xMult: x, badge: `×${x}` };
    },
  },
  {
    id: 'wager-coin',
    name: "Gambler's Mark",
    rarity: 'uncommon',
    cost: 6,
    icon: 'award',
    accent: '#f59e0b',
    description: '{k:Grows} {r:×0.4 Mult} for each Raised Stakes win',
    evaluate: (ctx) => ctx.wagersWon ? grown(1, 0.4, ctx.wagersWon) : { triggered: false },
  },
  // Elemental rule-benders
  {
    id: 'resonant-tuning-fork',
    name: 'Tuning Fork',
    rarity: 'rare',
    cost: 7,
    icon: 'wand',
    accent: '#38bdf8',
    description: "{k:Retrigger} cards matching your first scoring card's rank",
    retrigger: 'matching',
  },
  {
    id: 'null-prism',
    name: 'Void Prism',
    rarity: 'uncommon',
    cost: 6,
    icon: 'shield',
    accent: '#94a3b8',
    description: '{k:Resisted} cards do not lower your multiplier',
  },
  {
    id: 'weathervane',
    name: 'Weather Vane',
    rarity: 'uncommon',
    cost: 5,
    icon: 'compass',
    accent: '#8fb8a8',
    description: 'A {k:Pure} Discard makes the enemy Weak to that element',
  },
  // In-combat deck-feeding engines
  {
    id: 'carving-knife',
    name: 'Carving Knife',
    rarity: 'uncommon',
    cost: 6,
    icon: 'scissors',
    accent: '#cbd5e1',
    description: 'Discarding 1 card alone removes it from your deck',
  },
  {
    id: 'wax-seal',
    name: 'Wax Seal',
    rarity: 'rare',
    cost: 7,
    icon: 'stamp',
    accent: '#fb7185',
    description: 'Winning with a {k:Solo} Play copies that card',
  },
  {
    id: 'herbarium',
    name: 'Field Press',
    rarity: 'uncommon',
    cost: 6,
    icon: 'bookmark',
    accent: '#34d399',
    description: 'Winning a fight grants a {k:Reagent} if room',
  },
  // Trade-off, sacrifice, and held-in-hand Curios
  {
    id: 'siphon-vial',
    name: 'Essence Extractor',
    rarity: 'rare',
    cost: 7,
    icon: 'flask',
    accent: '#a855f7',
    description: 'Strips scoring {k:Treatments} except {k:Fossil}\n{k:Grows} {r:×0.35 Mult} each',
    evaluate: (ctx) => {
      const absorbed = ctx.treatmentsAbsorbed ?? 0;
      if (absorbed <= 0) return { triggered: false };
      const x = Math.round((1 + absorbed * 0.35) * 100) / 100;
      return { triggered: true, xMult: x, badge: `×${x}` };
    },
  },
  {
    id: 'clockwork-key',
    name: 'Winding Key',
    rarity: 'rare',
    cost: 7,
    icon: 'key',
    accent: '#f59e0b',
    description: 'Every 3 Discards this fight restore 1 Play',
  },
  {
    id: 'lead-plummet',
    name: 'Lead Weight',
    rarity: 'uncommon',
    cost: 6,
    icon: 'anvil',
    accent: '#94a3b8',
    description: 'Playing 5 cards gives {b:+45 Power}',
    evaluate: (ctx) => power(ctx.cardsPlayed >= 5 ? 45 : 0),
  },
  {
    id: 'tally-stick',
    name: 'Tally Stick',
    rarity: 'uncommon',
    cost: 5,
    icon: 'pen',
    accent: '#4ade80',
    description: 'Gives {r:+3 Mult} per Play in a repeat-hand {k:Streak}',
    evaluate: (ctx) => {
      const mult = ctx.lastHand === ctx.patternKey ? (ctx.handStreak ?? 0) * 3 : 0;
      if (mult <= 0) return { triggered: false };
      return { triggered: true, addMult: mult, badge: `+${mult}` };
    },
  },
  {
    id: 'beggars-bowl',
    name: "Beggar's Bowl",
    rarity: 'uncommon',
    cost: 5,
    icon: 'cup',
    accent: '#d98c5f',
    description: 'Gives {r:×2 Mult} while you hold {g:$4} or less',
    evaluate: (ctx) => multiply(ctx.gold <= 4, 2),
  },
  {
    id: 'mourning-locket',
    name: 'Mourning Locket',
    rarity: 'common',
    cost: 4,
    icon: 'heart',
    accent: '#fb7185',
    description: 'Gives {r:+4 Mult} per {k:Face} card discarded this fight',
    evaluate: (ctx) => mult(4 * ctx.discardedFaces),
  },
];

/** With `bitterResistance` (the fifth Omen) or Volatile, a resisted card subtracts twice as much. */
export function computeElementalMultiplier(
  scoringElements: ElementType[],
  enemy: Enemy,
  bitterResistance = false,
  options: { ignoreResistance?: boolean; invertResistance?: boolean; volatile?: boolean } = {}
): { mult: number; hitWeakness: boolean; hitResistance: boolean } {
  const weakHits = scoringElements.filter((e) => e === enemy.weakness).length;
  const resistHits = scoringElements.filter((e) => e === enemy.resistance).length;
  const effectiveWeak = options.invertResistance ? weakHits + resistHits : weakHits;
  const effectiveResist = options.invertResistance ? 0 : resistHits;
  const weakStep = options.volatile ? 0.5 : 0.25;
  const harshResist = bitterResistance || Boolean(options.volatile);
  const resistStep = options.ignoreResistance ? 0 : harshResist ? 0.5 : 0.25;
  const raw = 1 + effectiveWeak * weakStep - effectiveResist * resistStep;
  const mult = Math.max(0.25, Math.round(raw * 100) / 100);
  return { mult, hitWeakness: effectiveWeak > 0, hitResistance: effectiveResist > 0 };
}

const RARITY_WEIGHTS: Record<Relic['rarity'], [number, number, number]> = {
  common: [65, 55, 45],
  uncommon: [28, 33, 38],
  rare: [7, 12, 17],
};

/** What a Curio is for, beyond helping any hand. */
export type BuildId = 'element' | 'straights' | 'court' | 'kindred' | 'lone' | 'glass' | 'held';
export const BUILDS: Record<BuildId, string[]> = {
  element: ['ember-signet', 'astral-astrolabe', 'elemental-chalice', 'twin-prism', 'lingering-censer', 'thornwood-idol'],
  straights: ['runic-compass', 'four-pointed-star', 'dragonscale-brooch', 'unbroken-seal'],
  court: ['mourning-locket', 'sovereign-crown', 'court-mirror'],
  kindred: ['twin-fang-dagger', 'gilded-tray', 'minting-die', 'resonant-tuning-fork'],
  lone: ['gamblers-sleeve', 'lone-wolf', 'wax-seal'],
  glass: ['cinder-urn', 'prism-shard', 'glaziers-kiln'],
  held: ['velvet-cord', 'glacial-prism', 'alchemist-flask', 'silver-thimble'],
};
/** Curios that go with any of these, and are not among them. */
export const companions = (ids: string[]) =>
  [...new Set(Object.values(BUILDS).filter((build) => build.some((id) => ids.includes(id))).flat())].filter((id) => !ids.includes(id));

/** Offers come only from the Curios the player has unlocked, weighted by rarity and act. */
export function pickRandomShopRelics(
  ownedIds: string[],
  count: number,
  unlockedIds: string[],
  random = Math.random,
  act = 0
): Relic[] {
  const available = RELIC_POOL.filter((r) => unlockedIds.includes(r.id) && !ownedIds.includes(r.id));
  const tierIdx = Math.min(2, Math.max(0, act)) as 0 | 1 | 2;
  const picked: Relic[] = [];
  while (picked.length < count && available.length) {
    const total = available.reduce((sum, r) => sum + RARITY_WEIGHTS[r.rarity][tierIdx], 0);
    let roll = random() * total;
    let idx = available.findIndex((r) => (roll -= RARITY_WEIGHTS[r.rarity][tierIdx]) < 0);
    if (idx < 0) idx = available.length - 1;
    picked.push(...available.splice(idx, 1));
  }
  return picked;
}
