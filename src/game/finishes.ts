import { at } from './list.ts';
import type { FinishId, Relic } from './types.ts';

export interface FinishDef {
  id: FinishId;
  name: string;
  rule: string;
  /** Added to the price. */
  cost: number;
  /** How often it turns up, against the others. */
  weight: number;
  addPower?: number;
  addMult?: number;
}

/** A rare extra on a Curio, on top of what it does. It stays with the Curio for the run. */
export const FINISHES: Record<FinishId, FinishDef> = {
  lustrous: { id: 'lustrous', name: 'Lustrous', rule: '{b:+20 Power} every {k:Play}', cost: 2, weight: 5, addPower: 20 },
  radiant: { id: 'radiant', name: 'Radiant', rule: '{r:+4 Mult} every {k:Play}', cost: 2, weight: 4, addMult: 4 },
  weightless: { id: 'weightless', name: 'Weightless', rule: 'Uses 0 {k:Curio} slots', cost: 3, weight: 2 },
};

const FINISH_LIST = Object.values(FINISHES);

/** One Curio in twelve on the shelf, and one in four from a crate. */
export const SHELF_FINISH = 1 / 12;
export const CRATE_FINISH = 1 / 4;

export function pickFinish(random: () => number): FinishId {
  let roll = random() * FINISH_LIST.reduce((sum, f) => sum + f.weight, 0);
  return (FINISH_LIST.find((f) => (roll -= f.weight) < 0) ?? at(FINISH_LIST, 0)).id;
}

export const withFinish = (relic: Relic, finish: FinishId): Relic =>
  ({ ...relic, finish, cost: relic.cost + FINISHES[finish].cost });

/** How many of the Curio slots these fill. */
export const slotsUsed = (relics: Relic[]) => relics.filter((r) => r.finish !== 'weightless').length;

/** What a Curio is called, its finish first: Lustrous Velvet Cord. */
export const curioName = (relic: Relic) => (relic.finish ? `${FINISHES[relic.finish].name} ${relic.name}` : relic.name);
/** A finish's name as rules and titles mark it, so it is drawn in its own material. */
export const finishWord = (finish: FinishId) => `{f:${FINISHES[finish].name}}`;
export const curioTitle = (relic: Relic) => (relic.finish ? `${finishWord(relic.finish)} ${relic.name}` : relic.name);

/** What a Curio does, with its finish. */
export const curioRule = (relic: Relic) =>
  relic.finish ? `${relic.description}\n${FINISHES[relic.finish].name}: ${FINISHES[relic.finish].rule}` : relic.description;
