import type { CardSpec, DeckId, ElementType, Pin, Relic, Treatment } from './types.ts';

export interface TreatmentDef {
  id: Treatment;
  name: string;
  /** The rule in plain words. {b:…} is power, {r:…} is Mult. */
  rule: string;
}

export interface PinDef {
  id: Pin;
  name: string;
  rule: string;
}

export const ETCHED_POWER = 25;
export const RUNED_MULT = 4;
export const CRYSTAL_X = 2;
export const GILDED_GOLD = 1;
export const FOSSIL_POWER = 50;
export const TALISMAN_X = 1.5;
export const COPPER_GOLD = 2;

/** Inspection and scoring use the same active treatment modifiers. */
export function treatmentEffects(relics: Relic[], hushed?: string) {
  const active = (id: string) => id !== hushed && relics.some(r => r.id === id);
  return {
    hasKiln: active('glaziers-kiln'),
    gildedGold: active('assayers-scale') ? 3 : GILDED_GOLD,
  };
}

const plain = treatmentEffects([]);

export const TREATMENTS: Record<Treatment, TreatmentDef> = {
  gilded: { id: 'gilded', name: 'Gilded', rule: `Earns {g:$${GILDED_GOLD}} when it scores.` },
  etched: { id: 'etched', name: 'Etched', rule: `{b:+${ETCHED_POWER} Power} when it scores.` },
  runed: { id: 'runed', name: 'Runed', rule: `{r:+${RUNED_MULT} Mult} when it scores.` },
  crystal: {
    id: 'crystal',
    name: 'Crystal',
    rule: `{r:×${CRYSTAL_X} Mult} when it scores. The first time cracks it, the second shatters it.`,
  },
  fossil: {
    id: 'fossil',
    name: 'Fossil',
    rule: `No rank or element. Scores with any hand for {b:+${FOSSIL_POWER} Power}.`,
  },
  chimera: {
    id: 'chimera',
    name: 'Chimera',
    rule: 'Counts as every element. Completes any Flush, strikes any weakness and is never resisted.',
  },
  talisman: { id: 'talisman', name: 'Talisman', rule: `{r:×${TALISMAN_X} Mult} while it stays in your hand.` },
};

export const PINS: Record<Pin, PinDef> = {
  brass: { id: 'brass', name: 'Echo Pin', rule: 'Scores twice.' },
  copper: { id: 'copper', name: 'Toll Pin', rule: `Earns {g:$${COPPER_GOLD}} when you discard it.` },
  iron: { id: 'iron', name: 'Anchor Pin', rule: 'Always in your opening hand.' },
  silver: { id: 'silver', name: "Scribe's Pin", rule: 'If you still hold it on your winning play, the hand you played gains a level.' },
};

/** Treated, pinned, infused or sharpened: the player's work, which a coin flip shouldn't take. */
export const isChanged = (card: CardSpec) => Boolean(card.treatment || card.pin || card.infused || card.bonusPower);

/** What a card's treatment will do next, in plain words. */
function treatmentRule(card: CardSpec, { hasKiln, gildedGold }: typeof plain): string {
  if (card.treatment === 'gilded') return `Earns {g:$${gildedGold}} when it scores.`;
  if (card.treatment === 'crystal' && hasKiln) {
    return `{r:×${CRYSTAL_X} Mult} when it scores. Glazier's Kiln keeps it from shattering.`;
  }
  if (card.treatment === 'crystal' && card.cracked) return `{r:×${CRYSTAL_X} Mult} the next time it scores, and then it shatters.`;
  return card.treatment ? TREATMENTS[card.treatment].rule : '';
}

/** How a card's treatment reads on inspection, including a crack. */
export function treatmentLabel(card: CardSpec): string | null {
  if (!card.treatment) return null;
  return card.treatment === 'crystal' && card.cracked ? 'Cracked Crystal' : TREATMENTS[card.treatment].name;
}

/** Everything done to a card, each with its name and rule. */
export function cardChanges(card: CardSpec, deck?: DeckId, effects = plain): { name: string; rule: string }[] {
  const fixedOnNacre = deck === 'nacre' && card.infused && card.treatment !== 'fossil' && card.treatment !== 'chimera';
  return [
    ...(card.treatment ? [{ name: treatmentLabel(card)!, rule: treatmentRule(card, effects) }] : []),
    ...(card.pin ? [PINS[card.pin]] : []),
    ...(card.bonusPower ? [{ name: 'Honed', rule: `{b:+${card.bonusPower} Power} when it scores.` }] : []),
    ...(fixedOnNacre ? [{ name: 'Infused', rule: 'Keeps its element across fights.' }] : []),
  ];
}

/** The cards' own elements. Fossils have none, and a Chimera stands in for any one. */
export function elementsOf(cards: CardSpec[]): { elements: ElementType[]; chimeras: number } {
  return {
    elements: cards.filter((c) => c.treatment !== 'fossil' && c.treatment !== 'chimera').map((c) => c.element),
    chimeras: cards.filter((c) => c.treatment === 'chimera').length,
  };
}
