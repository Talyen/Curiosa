import type { Enemy, ThreatId } from './types.ts';

/**
 * How elites and bosses fight back. Their health falls one stage at a time, and between a player's hands they do
 * what they said they would. A hand that breaks a stage stops them.
 */

interface ThreatDef {
  id: ThreatId;
  /** Follows "Next:", in the words of what will happen. */
  tell: string;
  /** Said over it as it is done. */
  done: string;
  /** What a player can do about it, for whoever looks closer. */
  rule: string;
  /** Only bosses do this. */
  boss?: boolean;
}

export const THREATS: Record<ThreatId, ThreatDef> = {
  snatch: { id: 'snatch', done: 'Card taken', tell: 'Snatch card', rule: 'Discards the marked card if still in hand.' },
  steal: { id: 'steal', done: '-$2', tell: '-$2', rule: 'Steals $2 after your next Play.' },
  sap: { id: 'sap', done: '-1 Discard', tell: '-1 Discard', rule: 'Removes 1 Discard after your next Play.' },
  brace: { id: 'brace', done: 'Braced', tell: 'Brace ×0.75', rule: 'Next Play after this deals ×0.75.' },
  mend: { id: 'mend', done: 'Healed', tell: '+10% HP', rule: 'Heals 10% HP (capped by broken stage).', boss: true },
  hush: { id: 'hush', done: 'Silenced', tell: 'Silence Curio', rule: 'First Curio is silenced on the Play after next.', boss: true },
};

export const THREAT_LIST = Object.values(THREATS);
export const STEAL_GOLD = 2;
export const MEND_SHARE = 0.1;
/** What a braced opponent takes of a hand. */
export const BRACED = 0.75;

export const stagesOf = (enemy: Enemy) => Math.max(1, enemy.stages ?? 1);
/** Health left as each stage but the last ends, from the highest. */
export const stageMarks = (enemy: Enemy) =>
  Array.from({ length: stagesOf(enemy) - 1 }, (_, i) => Math.round((enemy.maxHp * (stagesOf(enemy) - 1 - i)) / stagesOf(enemy)));
/** Where the stage it stands in ends, and no single hand can take it lower. */
export const stageFloor = (enemy: Enemy, hp: number) => stageMarks(enemy).find((mark) => hp > mark) ?? 0;
/** The most it can heal back to. */
export const stageTop = (enemy: Enemy, hp: number) => stageMarks(enemy).filter((mark) => mark >= hp).at(-1) ?? enemy.maxHp;

/** An elite's or boss's stages. A last play must always have a last stage to land on, whatever the deck allows. */
export const fitStages = (enemy: Enemy, plays: number): Enemy =>
  stagesOf(enemy) >= plays ? { ...enemy, stages: Math.max(1, plays - 1) } : enemy;

/** What an opponent's stages mean, in one line. */
export const stagesRule = (enemy: Enemy) =>
  `${stagesOf(enemy)} stages. Breaking one stops threats, shifts resistance, and grants +1 Discard.`;
