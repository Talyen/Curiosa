import { names } from './list.ts';
import type { CardSpec, DeckId, ElementType, Pin, Relic, Treatment } from './types.ts';

export interface TreatmentDef {
  id: Treatment;
  name: string;
  /** The rule in plain words. {b:…} is power, {r:…} is Mult. */
  rule: string;
  /** What the card itself doesn't say, for the line beside a chosen one. Its corner carries the number. */
  note: string;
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
export function treatmentEffects(relics: Relic[], hushed?: string | readonly string[]) {
  const active = (id: string) => !names(hushed, id) && relics.some(r => r.id === id);
  return {
    gildedGold: active('assayers-scale') ? 3 : GILDED_GOLD,
  };
}

const plain = treatmentEffects([]);

export const TREATMENTS: Record<Treatment, TreatmentDef> = {
  gilded: { id: 'gilded', name: 'Gilded', rule: `Earns {g:$${GILDED_GOLD}} when scored`, note: `Earns {g:$${GILDED_GOLD}} when scored` },
  etched: { id: 'etched', name: 'Etched', rule: `Gives {b:+${ETCHED_POWER} Power} when scored`, note: '' },
  runed: { id: 'runed', name: 'Runed', rule: `Gives {r:+${RUNED_MULT} Mult} when scored`, note: '' },
  crystal: {
    id: 'crystal',
    name: 'Crystal',
    rule: `Gives {r:×${CRYSTAL_X} Mult} twice, then {k:Shatters}`,
    note: '{k:Shatters} the second time it scores',
  },
  fossil: {
    id: 'fossil',
    name: 'Fossil',
    rule: `Gives {b:+${FOSSIL_POWER} Power} and always scores, but has no rank or element`,
    note: 'Always scores, with no rank or element',
  },
  chimera: {
    id: 'chimera',
    name: 'Chimera',
    rule: 'Every element at once, and never {k:Resisted}',
    note: 'Every element at once',
  },
  talisman: { id: 'talisman', name: 'Talisman', rule: `Gives {r:×${TALISMAN_X} Mult} while {k:Held}`, note: 'Works while {k:Held}' },
};

export const PINS: Record<Pin, PinDef> = {
  brass: { id: 'brass', name: 'Echo Pin', rule: 'Scores again, but Curios count it once' },
  copper: { id: 'copper', name: 'Toll Pin', rule: `Earns {g:$${COPPER_GOLD}} when discarded` },
  iron: { id: 'iron', name: 'Anchor Pin', rule: 'Always starts in your opening hand' },
  silver: { id: 'silver', name: "Scribe's Pin", rule: 'If {k:Held} when you win, levels up that hand' },
};

/** What a card's treatment will do next, in plain words. */
function treatmentRule(card: CardSpec, { gildedGold }: typeof plain): string {
  if (card.treatment === 'gilded') return `Earns {g:$${gildedGold}} when scored`;
  if (card.treatment === 'crystal' && card.cracked) return `Gives {r:×${CRYSTAL_X} Mult} once more, then {k:Shatters}`;
  return card.treatment ? TREATMENTS[card.treatment].rule : '';
}

/** The number a treatment adds, as the card's own corner shows it. Gilded has none, since a Curio can change what it pays. */
export function worthOf(card: CardSpec): { kind: 'power' | 'mult'; text: string } | null {
  switch (card.treatment) {
    case 'etched': return { kind: 'power', text: `+${ETCHED_POWER}` };
    case 'fossil': return { kind: 'power', text: `+${FOSSIL_POWER}` };
    case 'runed': return { kind: 'mult', text: `+${RUNED_MULT}` };
    case 'crystal': return { kind: 'mult', text: `×${CRYSTAL_X}` };
    case 'talisman': return { kind: 'mult', text: `×${TALISMAN_X}` };
    default: return null;
  }
}

/** How a card's treatment reads on inspection, including a crack. */
export function treatmentLabel(card: CardSpec): string | null {
  if (!card.treatment) return null;
  return card.treatment === 'crystal' && card.cracked ? 'Cracked Crystal' : TREATMENTS[card.treatment].name;
}

/** A lump of the Cloister Statue. */
export const RUBBLE = { name: 'Rubble', rule: "Can't be played\nLeaves your hand by Discard" };
/** One of the Stone Titan's. It takes a place in the hand, and only staggering it moves it. */
export const BOULDER = { name: 'Boulder', rule: 'Blocks a place in your hand until you stagger the Titan' };
export const isBoulder = (card: Pick<CardSpec, 'uid'>) => card.uid === 'boulder';

/** Everything done to a card, each with its name and rule. */
export function cardChanges(card: CardSpec, deck?: DeckId, effects = plain): { name: string; rule: string; note?: string }[] {
  if (card.rubble) return [isBoulder(card) ? BOULDER : RUBBLE];
  const fixedOnNacre = deck === 'nacre' && card.infused && card.treatment !== 'fossil' && card.treatment !== 'chimera';
  return [
    ...(card.treatment ? [{ name: treatmentLabel(card)!, rule: treatmentRule(card, effects), note: card.treatment === 'gilded' ? treatmentRule(card, effects) : card.cracked && card.treatment === 'crystal' ? '{k:Shatters} the next time it scores' : TREATMENTS[card.treatment].note }] : []),
    ...(card.pin ? [PINS[card.pin]] : []),
    ...(card.bonusPower ? [{ name: 'Honed', rule: `Gives {b:+${card.bonusPower} Power} when scored` }] : []),
    ...(fixedOnNacre ? [{ name: 'Infused', rule: 'Keeps its element across fights' }] : []),
  ];
}

/** Whether it has one element of its own. A Fossil has none, a gnawed card has lost its own, and a Chimera is all of them. */
export const hasElement = (card: Pick<CardSpec, 'treatment' | 'pale' | 'lensed'>) => card.treatment !== 'fossil' && !isEveryElement(card) && !card.pale;
/** A Chimera, or the card under a Prismatic Lens. */
export const isEveryElement = (card: Pick<CardSpec, 'treatment' | 'lensed'>) => card.treatment === 'chimera' || Boolean(card.lensed);

/** The cards' own elements. Fossils have none, and a Chimera stands in for any one. */
export function elementsOf(cards: CardSpec[]): { elements: ElementType[]; chimeras: number } {
  return {
    elements: cards.filter(hasElement).map((c) => c.element),
    chimeras: cards.filter(isEveryElement).length,
  };
}
