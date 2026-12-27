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
  /** The one boss whose own move this is. It opens with it, and comes back to it every other turn. */
  by?: string;
}

export const THREATS: Record<ThreatId, ThreatDef> = {
  snatch: { id: 'snatch', done: 'Card taken', tell: 'takes the marked card', rule: 'Discards the marked card if you still hold it after your next Play.' },
  steal: { id: 'steal', done: 'Stole $2', tell: 'steals $2', rule: 'Steals $2 after your next Play.' },
  sap: { id: 'sap', done: 'Took a discard', tell: 'takes a discard', rule: 'Takes 1 discard after your next play, if you have one left.' },
  brace: { id: 'brace', done: 'Braced', tell: 'braces against the hand after', rule: 'The play after next deals 25% less.' },
  mend: { id: 'mend', done: 'Healed', tell: 'heals 10%', rule: 'Heals 10% after your next Play, never past a broken stage.', boss: true },
  hush: { id: 'hush', done: 'Silenced', tell: 'silences your first Curio', rule: 'Your first Curio does nothing on the Play after next. You can move another there.', boss: true },
  petrify: { id: 'petrify', done: 'Turned to stone', tell: 'turns the marked card to stone', rule: 'Makes the marked card a Fossil for the rest of the run if you still hold it after your next Play.', boss: true, by: 'stone-titan' },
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
export const stagesRule = (enemy: Enemy, earnsDiscard = true) =>
  `Its health breaks in ${stagesOf(enemy)} stages, and no hand reaches past one. Breaking one stops what it was about to do and changes what it resists.${earnsDiscard ? ' You also gain a discard.' : ''}`;
