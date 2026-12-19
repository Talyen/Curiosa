import type { CardSpec, Treatment } from './types.ts';

export interface TreatmentDef {
  id: Treatment;
  name: string;
  /** The rule in plain words. {b:…} is power, {r:…} is Mult. */
  rule: string;
}

export const ETCHED_POWER = 25;
export const RUNED_MULT = 4;
export const CRYSTAL_X = 2;
export const GILDED_GOLD = 1;

export const TREATMENTS: Record<Treatment, TreatmentDef> = {
  gilded: { id: 'gilded', name: 'Gilded', rule: `Earns $${GILDED_GOLD} when it scores.` },
  etched: { id: 'etched', name: 'Etched', rule: `{b:+${ETCHED_POWER} Dmg} when it scores.` },
  runed: { id: 'runed', name: 'Runed', rule: `{r:+${RUNED_MULT} Mult} when it scores.` },
  crystal: {
    id: 'crystal',
    name: 'Crystal',
    rule: `{r:×${CRYSTAL_X} Mult} when it scores. The first time cracks it, the second shatters it.`,
  },
};

/** What a card's treatment will do next, in plain words. */
export function treatmentRule(card: CardSpec): string {
  if (card.treatment === 'crystal' && card.cracked) return `{r:×${CRYSTAL_X} Mult} the next time it scores, and then it shatters.`;
  return card.treatment ? TREATMENTS[card.treatment].rule : '';
}

/** How a card's treatment reads on inspection, including a crack. */
export function treatmentLabel(card: CardSpec): string | null {
  if (!card.treatment) return null;
  return card.treatment === 'crystal' && card.cracked ? 'Cracked Crystal' : TREATMENTS[card.treatment].name;
}
