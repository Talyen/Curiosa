import type { ElementMeta, ElementType, Enemy, Relic, RelicEffectResult, ScoringContext } from './types.ts';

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

/** A multiplier that starts small and builds with what the run has done, so an early find still has to be earned. */
function grown(start: number, step: number, times: number): RelicEffectResult {
  const x = Math.round((start + step * times) * 100) / 100;
  return { triggered: true, xMult: x, badge: `×${x}` };
}

/** Three or more scoring cards of one rank. */
export const isKindred = (ranks: number[]) => ranks.some((r) => ranks.filter((x) => x === r).length >= 3);

export const RELIC_POOL: Relic[] = [
  {
    id: 'ember-signet',
    name: 'Pyre Heart',
    rarity: 'common',
    cost: 4,
    icon: 'flame',
    accent: '#ff5e42',
    description: '{b:+8 Power} and {r:+2 Mult} per scoring {e:fire} card if no {e:frost} scores.',
    evaluate: (ctx) => {
      if (ctx.scoringElements.includes('frost')) return { triggered: false };
      const count = countElement(ctx, 'fire');
      if (count === 0) return { triggered: false };
      return { triggered: true, addPower: count * 8, addMult: count * 2, badge: `+${count * 2}` };
    },
  },
  {
    id: 'glacial-prism',
    name: 'Frostbite Prism',
    rarity: 'uncommon',
    cost: 5,
    icon: 'snowflake',
    accent: '#38bdf8',
    description: '{r:×2 Mult} if every scoring card is {e:frost}.',
    evaluate: (ctx) => {
      if (countElement(ctx, 'frost') !== ctx.scoringCount) return { triggered: false };
      return { triggered: true, xMult: 2, badge: '×2' };
    },
  },
  {
    id: 'thornwood-idol',
    name: 'Overgrowth Idol',
    rarity: 'common',
    cost: 4,
    icon: 'leaf',
    accent: '#34d399',
    description: '{b:+6 Power} and {r:+2 Mult} per {e:nature} card when 4+ cards score.',
    evaluate: (ctx) => {
      if (ctx.scoringCount < 4) return { triggered: false };
      const count = countElement(ctx, 'nature');
      if (count === 0) return { triggered: false };
      return { triggered: true, addPower: count * 6, addMult: count * 2, badge: `+${count * 2}` };
    },
  },
  {
    id: 'astral-astrolabe',
    name: 'Astral Astrolabe',
    rarity: 'uncommon',
    cost: 6,
    icon: 'sparkles',
    accent: '#c084fc',
    description: '{r:×2.2 Mult} with 2+ scoring {e:arcane} cards, if no two scoring cards share a rank.',
    evaluate: (ctx) => {
      if (new Set(ctx.scoringRanks).size !== ctx.scoringRanks.length) return { triggered: false };
      const count = countElement(ctx, 'arcane');
      if (count < 2) return { triggered: false };
      return { triggered: true, xMult: 2.2, badge: '×2.2' };
    },
  },
  {
    id: 'dragonscale-brooch',
    name: "Archmage's Signet",
    rarity: 'rare',
    cost: 7,
    icon: 'crown',
    accent: '#f5b841',
    description: '{b:+18 Power} and {r:×1.5 Mult} whenever an Ace scores.',
    evaluate: (ctx) => {
      if (!ctx.scoringRanks.includes(14)) return { triggered: false };
      return { triggered: true, addPower: 18, xMult: 1.5, badge: '×1.5' };
    },
  },
  {
    id: 'sovereign-crown',
    name: 'Royal Decree',
    rarity: 'uncommon',
    cost: 6,
    icon: 'shield',
    accent: '#fbbf24',
    description: '{r:×3 Mult} if you play 2+ cards and all are Face cards (J, Q, K), and {r:×0.35} more for each such play earlier this run.',
    // A lone King is no court. Without this, one card could set off every multiplier at once.
    evaluate: (ctx) => (ctx.allFaces ? grown(3, 0.35, ctx.courtsHeld ?? 0) : { triggered: false }),
  },
  {
    id: 'twin-fang-dagger',
    name: 'Twin Fang',
    rarity: 'common',
    cost: 4,
    icon: 'swords',
    accent: '#fb7185',
    description: '{b:+6 Power} and {r:+2 Mult} for each scoring card after the first of its rank.',
    evaluate: (ctx) => {
      const again = ctx.scoringRanks.filter((r, i, all) => all.indexOf(r) !== i).length;
      if (!again) return { triggered: false };
      return { triggered: true, addPower: again * 6, addMult: again * 2, badge: `+${again * 2}` };
    },
  },
  {
    id: 'runic-compass',
    name: 'Wayfarer Compass',
    rarity: 'uncommon',
    cost: 5,
    icon: 'compass',
    accent: '#60a5fa',
    description: '{r:×3 Mult} on any Straight or Straight Flush, and {r:×0.4} more for each one already played this run.',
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
    description: '{r:×1.75 Mult} on any Flush or Straight Flush, and {r:×0.2} more for each one already played this run.',
    evaluate: (ctx) => {
      if (ctx.patternKey !== 'flush' && ctx.patternKey !== 'straight_flush') {
        return { triggered: false };
      }
      return grown(1.75, 0.2, (ctx.runHands?.flush ?? 0) + (ctx.runHands?.straight_flush ?? 0));
    },
  },
  {
    id: 'prismatic-lens',
    name: 'Prismatic Lens',
    rarity: 'rare',
    cost: 7,
    icon: 'gem',
    accent: '#e879f9',
    description: '{r:×1.75 Mult} with 3 elements, or {r:×2.5 Mult} with all 4 elements.',
    evaluate: (ctx) => {
      const unique = distinctElements(ctx.scoringElements, ctx.chimeras);
      if (unique < 3) return { triggered: false };
      const x = unique >= 4 ? 2.5 : 1.75;
      return { triggered: true, xMult: x, badge: `×${x}` };
    },
  },
  {
    id: 'alchemist-flask',
    name: "Hoarder's Satchel",
    rarity: 'common',
    cost: 4,
    icon: 'flask',
    accent: '#4ade80',
    description: '{r:+2 Mult} for each unused Discard remaining this fight.',
    evaluate: (ctx) => {
      if (ctx.discardsLeft <= 0) return { triggered: false };
      const mult = ctx.discardsLeft * 2;
      return { triggered: true, addMult: mult, badge: `+${mult}` };
    },
  },
  {
    id: 'empty-quiver',
    name: 'Lightened Pack',
    rarity: 'uncommon',
    cost: 5,
    icon: 'swords',
    accent: '#fb923c',
    description: '{r:×1.5 Mult} when you have 0 Discards remaining, and {r:×0.05} more for each Discard made this run.',
    evaluate: (ctx) => {
      if (ctx.discardsLeft !== 0) return { triggered: false };
      return grown(1.5, 0.05, ctx.discardsMade ?? 0);
    },
  },
  {
    id: 'obsidian-hourglass',
    name: 'Hourglass',
    rarity: 'rare',
    cost: 7,
    icon: 'hourglass',
    accent: '#f97316',
    description: '{r:×3.5 Mult} on your final Play of a fight.',
    evaluate: (ctx) => {
      if (ctx.turnsLeft !== 1) return { triggered: false };
      return { triggered: true, xMult: 3.5, badge: '×3.5' };
    },
  },
  {
    id: 'gilded-coinpurse',
    name: 'Gilded Purse',
    rarity: 'common',
    cost: 4,
    icon: 'coins',
    accent: '#facc15',
    description: '{b:+1 Power} for every {g:$1} Gold you currently hold.',
    evaluate: (ctx) => {
      if (ctx.gold <= 0) return { triggered: false };
      const dmg = ctx.gold;
      return { triggered: true, addPower: dmg, badge: `+${dmg}` };
    },
  },
  {
    id: 'bloodstone-ring',
    name: 'Bane Signet',
    rarity: 'uncommon',
    cost: 6,
    icon: 'ring',
    accent: '#f43f5e',
    description: '{r:×1.75 Mult} when 2+ scoring cards strike an enemy Weakness.',
    evaluate: (ctx) => {
      if (countElement(ctx, ctx.enemy.weakness) < 2) return { triggered: false };
      return { triggered: true, xMult: 1.75, badge: '×1.75' };
    },
  },
  {
    id: 'lone-wolf',
    name: 'Lone Wolf',
    rarity: 'rare',
    cost: 7,
    icon: 'wand',
    accent: '#38bdf8',
    description: '{b:+15 Power} and {r:×2 Mult} when playing a single card.',
    evaluate: (ctx) => {
      if (ctx.cardsPlayed !== 1) return { triggered: false };
      return { triggered: true, addPower: 15, xMult: 2, badge: '×2' };
    },
  },
  {
    id: 'ward-breaker',
    name: 'Ward Breaker',
    rarity: 'uncommon',
    cost: 5,
    icon: 'hammer',
    accent: '#f59e0b',
    description: '{r:+4 Mult} for each scoring card the enemy resists.',
    evaluate: (ctx) => {
      const count = ctx.scoringElements.filter((e) => e === ctx.enemy.resistance).length;
      if (count === 0) return { triggered: false };
      return { triggered: true, addMult: count * 4, badge: `+${count * 4}` };
    },
  },
  {
    id: 'hunters-ledger',
    name: "Hunter's Ledger",
    rarity: 'uncommon',
    cost: 5,
    icon: 'book',
    accent: '#b45309',
    description: '{r:+2 Mult} for each elite and boss defeated this run, when a scoring card strikes a Weakness.',
    evaluate: (ctx) => {
      if (ctx.trophies === 0 || !ctx.hitWeakness) return { triggered: false };
      const mult = ctx.trophies * 2;
      return { triggered: true, addMult: mult, badge: `+${mult}` };
    },
  },
  {
    id: 'winnowing-fan',
    name: 'Winnowing Fan',
    rarity: 'common',
    cost: 4,
    icon: 'wind',
    accent: '#a3e635',
    description: '{b:+6 Power} and {r:+3 Mult} per card you play, scoring or not, if you play 4+ and all share an element.',
    evaluate: (ctx) => {
      const count = ctx.cardsPlayed;
      if (count < 4 || !ctx.oneElement) return { triggered: false };
      return { triggered: true, addPower: count * 6, addMult: count * 3, badge: `+${count * 3}` };
    },
  },
  {
    id: 'sundial',
    name: 'Dawn Dial',
    rarity: 'common',
    cost: 4,
    icon: 'sun',
    accent: '#fbbf24',
    description: '{b:+6 Power} and {r:+1 Mult} per card in the longest run of ranks you play, if it is 3 or longer.',
    evaluate: (ctx) => {
      if (ctx.playedRun < 3) return { triggered: false };
      const mult = ctx.playedRun;
      return { triggered: true, addPower: ctx.playedRun * 6, addMult: mult, badge: `+${mult}` };
    },
  },
  {
    id: 'mimics-tooth',
    name: "Mimic's Tooth",
    rarity: 'rare',
    cost: 7,
    icon: 'bone',
    accent: '#e2e8f0',
    description: '{r:×2.5 Mult} when 3+ scoring cards share a rank. The first time each fight, a copy of one joins your deck.',
    evaluate: (ctx) => (isKindred(ctx.scoringRanks) ? { triggered: true, xMult: 2.5, badge: '×2.5' } : { triggered: false }),
  },
  {
    id: 'collectors-loupe',
    name: "Collector's Loupe",
    rarity: 'uncommon',
    cost: 5,
    icon: 'loupe',
    accent: '#93c5fd',
    description: '{b:+5 Power} and {r:+1 Mult} for each other Curio this hand sets off.',
    evaluate: (ctx) => {
      if (ctx.curiosActing <= 0) return { triggered: false };
      return { triggered: true, addPower: ctx.curiosActing * 5, addMult: ctx.curiosActing, badge: `+${ctx.curiosActing}` };
    },
  },
  {
    id: 'curators-seal',
    name: "Curator's Seal",
    rarity: 'uncommon',
    cost: 6,
    icon: 'stamp',
    accent: '#d98c5f',
    description: '{b:+5 Power} and {r:+3 Mult} for each treated or pinned card that scores.',
    evaluate: (ctx) => {
      if (ctx.scoringChanged === 0) return { triggered: false };
      return { triggered: true, addPower: ctx.scoringChanged * 5, addMult: ctx.scoringChanged * 3, badge: `+${ctx.scoringChanged * 3}` };
    },
  },
  {
    id: 'pincushion',
    name: 'Pincushion',
    rarity: 'uncommon',
    cost: 5,
    icon: 'pin',
    accent: '#e0796b',
    description: '{r:+6 Mult} for each scoring card with a pin.',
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
    description: 'Gilded cards earn {g:$3} instead of {g:$1}.',
  },
  {
    id: 'glaziers-kiln',
    name: "Glazier's Kiln",
    rarity: 'rare',
    cost: 8,
    icon: 'flame',
    accent: '#8fdcec',
    description: 'Crystal cards crack, but never shatter.',
  },
  {
    id: 'amber-matrix',
    name: 'Amber Matrix',
    rarity: 'uncommon',
    cost: 5,
    icon: 'gem',
    accent: '#d99b43',
    description: '{r:+6 Mult} for each scoring Fossil card.',
    evaluate: (ctx) => {
      if (ctx.scoringFossils === 0) return { triggered: false };
      const mult = ctx.scoringFossils * 6;
      return { triggered: true, addMult: mult, badge: `+${mult}` };
    },
  },
  {
    id: 'chimera-crest',
    name: 'Chimera Crest',
    rarity: 'rare',
    cost: 7,
    icon: 'sparkles',
    accent: '#c084fc',
    description: '{r:×2 Mult} whenever a Chimera card scores.',
    evaluate: (ctx) => {
      if (ctx.chimeras === 0) return { triggered: false };
      return { triggered: true, xMult: 2, badge: '×2' };
    },
  },
  {
    id: 'velvet-cord',
    name: 'Velvet Cord',
    rarity: 'common',
    cost: 4,
    icon: 'ring',
    accent: '#f43f5e',
    description: 'When 2+ cards score, {b:+5 Power} and {r:+1 Mult} for each card you keep that is a Talisman or outranks them all.',
    evaluate: (ctx) => {
      if (ctx.heldBack <= 0 || ctx.scoringCount < 2) return { triggered: false };
      const mult = ctx.heldBack;
      return { triggered: true, addPower: ctx.heldBack * 5, addMult: mult, badge: `+${mult}` };
    },
  },
  {
    id: 'harlequin-mask',
    name: 'Harlequin Mask',
    rarity: 'uncommon',
    cost: 6,
    icon: 'mask',
    accent: '#c792d9',
    description: '{r:×1.75 Mult} after your first Play, on a hand you have not played yet this fight.',
    evaluate: (ctx) => {
      if (!ctx.fightHands.length || ctx.fightHands.includes(ctx.patternKey)) return { triggered: false };
      return { triggered: true, xMult: 1.75, badge: '×1.75' };
    },
  },
  {
    id: 'gamblers-sleeve',
    name: "Gambler's Sleeve",
    rarity: 'common',
    cost: 4,
    icon: 'spade',
    accent: '#b9c4d6',
    description: '{b:+12 Power} and {r:+4 Mult} when you play a single card.',
    evaluate: (ctx) => (ctx.cardsPlayed === 1 ? { triggered: true, addPower: 12, addMult: 4, badge: '+4' } : { triggered: false }),
  },
  {
    id: 'lingering-censer',
    name: 'Lingering Censer',
    rarity: 'uncommon',
    cost: 5,
    icon: 'censer',
    accent: '#8fb8a8',
    description: 'Discard cards of only one element, and each scoring card of it adds {r:+4 Mult} to your next Play.',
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
    description: '{r:×1 Mult}, and {r:×0.5} more for each level gained by the hand you play.',
    evaluate: (ctx) => {
      const raised = ctx.patternLevel - 1;
      return raised > 0 ? grown(1, 0.5, raised) : { triggered: false };
    },
  },
  {
    id: 'cinder-urn',
    name: 'Cinder Urn',
    rarity: 'common',
    cost: 4,
    icon: 'flame',
    accent: '#f97316',
    description: 'Winning a fight turns the first untreated card that scored into Crystal. {r:+6 Mult} for each scoring Crystal.',
    evaluate: (ctx) => {
      if (ctx.scoringCrystals === 0) return { triggered: false };
      const mult = ctx.scoringCrystals * 6;
      return { triggered: true, addMult: mult, badge: `+${mult}` };
    },
  },
  {
    id: 'unbroken-seal',
    name: 'Unbroken Seal',
    rarity: 'uncommon',
    cost: 6,
    icon: 'shield',
    accent: '#34d399',
    description: '{r:+1 Mult} per consecutive Play without a resisted card.',
    evaluate: (ctx) => {
      const streak = ctx.cleanStreak ?? 0;
      if (streak <= 0) return { triggered: false };
      const mult = streak;
      return { triggered: true, addMult: mult, badge: `+${mult}` };
    },
  },
  {
    id: 'mirror-frame',
    name: 'Mirror Frame',
    rarity: 'rare',
    cost: 8,
    icon: 'copy',
    accent: '#e2e8f0',
    description: 'Copies the scoring effect of the Curio to its right.',
  },
  {
    id: 'four-pointed-star',
    name: 'Four-Pointed Star',
    rarity: 'rare',
    cost: 7,
    icon: 'compass',
    accent: '#38bdf8',
    description: 'Flushes and Straights need only 4 cards.',
  },
  {
    id: 'gilded-tray',
    name: 'Gilded Tray',
    rarity: 'uncommon',
    cost: 6,
    icon: 'scale',
    accent: '#f5b841',
    description: 'Every card you play scores in Two Pair or better, even outside the hand.',
  },
  {
    id: 'twin-prism',
    name: 'Twin Prism',
    rarity: 'rare',
    cost: 7,
    icon: 'gem',
    accent: '#c084fc',
    description: '{e:fire} and {e:frost} count as one element for Flushes. {e:nature} and {e:arcane} do too.',
  },
  {
    id: 'minting-die',
    name: 'Minting Die',
    rarity: 'common',
    cost: 4,
    icon: 'coins',
    accent: '#facc15',
    description: 'Earn {g:$1} for each unused Discard when you win a fight.',
  },
  {
    id: 'gilded-egg',
    name: 'Gilded Egg',
    rarity: 'common',
    cost: 4,
    icon: 'egg',
    accent: '#eab308',
    description: 'Gains {g:+$3} sell value after every fight you win.',
  },
  // Retrigger and per-card engines (evaluated in pokerEngine.ts so cards visually retrigger).
  {
    id: 'metronome',
    name: 'Brass Metronome',
    rarity: 'uncommon',
    cost: 6,
    icon: 'repeat',
    accent: '#d9a441',
    description: 'Retriggers the first scoring card once.',
    retrigger: 'first',
  },
  {
    id: 'court-mirror',
    name: 'Courtly Bell',
    rarity: 'rare',
    cost: 7,
    icon: 'bell',
    accent: '#fbbf24',
    description: 'Retriggers every scoring Face card (J, Q, K) once.',
    retrigger: 'face',
  },
  {
    id: 'silver-thimble',
    name: 'Silver Thimble',
    rarity: 'uncommon',
    cost: 6,
    icon: 'ring',
    accent: '#cbd5e1',
    description: 'Retriggers every Talisman held in hand once.',
    retrigger: 'talisman',
  },
  // Scaling xMult Curios
  {
    id: 'prism-shard',
    name: 'Prism Shard',
    rarity: 'rare',
    cost: 7,
    icon: 'gem',
    accent: '#9fe3f0',
    description: '{r:×1 Mult}, and {r:×0.35} more for each Crystal cracked or shattered this run.',
    evaluate: (ctx) => {
      const hits = ctx.crystalsTriggered ?? 0;
      if (hits <= 0) return { triggered: false };
      const x = Math.round((1 + hits * 0.35) * 100) / 100;
      return { triggered: true, xMult: x, badge: `×${x}` };
    },
  },
  {
    id: 'alchemists-mortar',
    name: "Alchemist's Mortar",
    rarity: 'rare',
    cost: 7,
    icon: 'flask',
    accent: '#4ade80',
    description: '{r:×1 Mult}, and {r:×0.3} more for each Reagent used this run.',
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
    description: '{r:×1 Mult}, and {r:×0.4} more for each Raised Stakes fight won this run.',
    evaluate: (ctx) => {
      const won = ctx.wagersWon ?? 0;
      if (won <= 0) return { triggered: false };
      const x = Math.round((1 + won * 0.4) * 100) / 100;
      return { triggered: true, xMult: x, badge: `×${x}` };
    },
  },
  // Elemental rule-benders
  {
    id: 'resonant-tuning-fork',
    name: 'Resonant Fork',
    rarity: 'rare',
    cost: 7,
    icon: 'wand',
    accent: '#38bdf8',
    description: 'Weakness cards add +0.5× to the elemental multiplier instead of +0.25×.',
  },
  {
    id: 'null-prism',
    name: 'Null Prism',
    rarity: 'uncommon',
    cost: 6,
    icon: 'shield',
    accent: '#94a3b8',
    description: 'Resisted cards do not reduce the elemental multiplier.',
  },
  {
    id: 'weathervane',
    name: 'Brass Vane',
    rarity: 'uncommon',
    cost: 5,
    icon: 'compass',
    accent: '#8fb8a8',
    description: "Your first discard each fight shifts the opponent's resistance to another element.",
  },
  // In-combat deck-feeding engines
  {
    id: 'carving-knife',
    name: 'Carving Knife',
    rarity: 'uncommon',
    cost: 6,
    icon: 'scissors',
    accent: '#cbd5e1',
    description: 'The first scoring card of each Play permanently gains {b:+4 Power}.',
  },
  {
    id: 'wax-seal',
    name: 'Wax Seal',
    rarity: 'rare',
    cost: 7,
    icon: 'stamp',
    accent: '#fb7185',
    description: 'On your first Play of a fight, playing a single card adds a copy of it to your deck.',
  },
  {
    id: 'herbarium',
    name: 'Field Press',
    rarity: 'uncommon',
    cost: 6,
    icon: 'bookmark',
    accent: '#34d399',
    description: 'Defeating an opponent puts a random Reagent in your satchel if there is room.',
  },
  // Trade-off, sacrifice, and held-in-hand Curios
  {
    id: 'siphon-vial',
    name: 'Siphon Vial',
    rarity: 'rare',
    cost: 7,
    icon: 'flask',
    accent: '#a855f7',
    description: 'Strips treatments from scoring cards (not Fossils). {r:×1 Mult}, and {r:×0.35} more for each one stripped.',
    evaluate: (ctx) => {
      const absorbed = ctx.treatmentsAbsorbed ?? 0;
      if (absorbed <= 0) return { triggered: false };
      const x = Math.round((1 + absorbed * 0.35) * 100) / 100;
      return { triggered: true, xMult: x, badge: `×${x}` };
    },
  },
  {
    id: 'clockwork-key',
    name: 'Clockwork Key',
    rarity: 'rare',
    cost: 7,
    icon: 'key',
    accent: '#f59e0b',
    description: 'Start every fight with +2 Plays, but 0 Discards.',
  },
  {
    id: 'lead-plummet',
    name: 'Lead Plummet',
    rarity: 'uncommon',
    cost: 6,
    icon: 'anvil',
    accent: '#94a3b8',
    description: '{b:+50 Power} when 5 cards score, but Hand size −1.',
    evaluate: (ctx) => (ctx.scoringCount >= 5 ? { triggered: true, addPower: 50, badge: '+50' } : { triggered: false }),
  },
  {
    id: 'tally-stick',
    name: 'Tally Stick',
    rarity: 'uncommon',
    cost: 5,
    icon: 'pen',
    accent: '#4ade80',
    description: '{r:+3 Mult} for each time in a row you have already played this hand. Any other hand starts the count again.',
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
    description: 'If you win a fight with {g:$4} or less, gain a random Reagent if there is room.',
  },
  {
    id: 'mourning-locket',
    name: 'Mourning Locket',
    rarity: 'common',
    cost: 4,
    icon: 'heart',
    accent: '#fb7185',
    description: 'When 2+ cards score, {b:+6 Power} and {r:+2 Mult} for each Face card (J, Q, K) you keep.',
    evaluate: (ctx) => {
      const faces = ctx.heldFaces ?? 0;
      if (faces <= 0 || ctx.scoringCount < 2) return { triggered: false };
      return { triggered: true, addPower: faces * 6, addMult: faces * 2, badge: `+${faces * 2}` };
    },
  },
];

/** With `bitterResistance` (the fifth Omen) or Volatile, a resisted card subtracts twice as much. */
export function computeElementalMultiplier(
  scoringElements: ElementType[],
  enemy: Enemy,
  bitterResistance = false,
  options: { strongWeakness?: boolean; ignoreResistance?: boolean; volatile?: boolean } = {}
): { mult: number; hitWeakness: boolean; hitResistance: boolean } {
  const weakHits = scoringElements.filter((e) => e === enemy.weakness).length;
  const resistHits = scoringElements.filter((e) => e === enemy.resistance).length;
  const weakStep = options.strongWeakness || options.volatile ? 0.5 : 0.25;
  const harshResist = bitterResistance || Boolean(options.volatile);
  const resistStep = options.ignoreResistance ? 0 : harshResist ? 0.5 : 0.25;
  const raw = 1 + weakHits * weakStep - resistHits * resistStep;
  const mult = Math.max(harshResist && !options.ignoreResistance ? 0.25 : 0.5, Math.round(raw * 100) / 100);
  return { mult, hitWeakness: weakHits > 0, hitResistance: resistHits > 0 };
}

const RARITY_WEIGHTS: Record<Relic['rarity'], number[]> = {
  common: [65, 55, 45],
  uncommon: [28, 33, 38],
  rare: [7, 12, 17],
};

/** What a Curio is for, beyond helping any hand. Each has a common one to start it, one that grows and one that changes the rules. */
export type BuildId = 'element' | 'straights' | 'court' | 'kindred' | 'lone' | 'glass' | 'held';
export const BUILDS: Record<BuildId, string[]> = {
  element: ['winnowing-fan', 'elemental-chalice', 'twin-prism', 'lingering-censer'],
  straights: ['sundial', 'runic-compass', 'four-pointed-star', 'lead-plummet'],
  court: ['mourning-locket', 'sovereign-crown', 'court-mirror'],
  kindred: ['twin-fang-dagger', 'mimics-tooth', 'gilded-tray', 'tally-stick'],
  lone: ['gamblers-sleeve', 'carving-knife', 'lone-wolf', 'wax-seal'],
  glass: ['cinder-urn', 'prism-shard', 'glaziers-kiln', 'siphon-vial'],
  held: ['velvet-cord', 'silver-thimble', 'mourning-locket'],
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
  const tierIdx = Math.min(2, Math.max(0, act));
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
