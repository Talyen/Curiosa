import { at } from './list.ts';
import { ARMOR_CAP, HEATED_CAP, HEATED_X, hasTrait } from './traits.ts';
import type { Enemy, ThreatId } from './types.ts';

/**
 * How opponents fight back. Their health falls one stage at a time, and between a player's hands they do
 * what they said they would. A hand that breaks a stage stops a normal enemy, and puts a boss off once, unless
 * the hand itself is what set the move off.
 */

interface ThreatDef {
  id: ThreatId;
  /** Short thematic verb shown on the enemy's wax-sealed omen crest. */
  short: string;
  /** Follows "Next:", in the words of what will happen. */
  tell: string;
  /** Said over it as it is done. */
  done: string;
  /** What a player can do about it, for whoever looks closer. */
  rule: string;
  /** Only bosses do this. */
  boss?: boolean;
  /** Set off by what the player plays or keeps, so breaking a phase doesn't put it off. */
  answers?: boolean;
  /** The one boss whose own move this is. It opens with it, and comes back to it every other turn. */
  by?: string;
}

export const THREATS: Record<ThreatId, ThreatDef> = {
  snatch: { id: 'snatch', short: 'Takes card', done: 'Card taken', tell: 'takes the marked card', rule: 'Discards the marked card if Held after your next Play' },
  steal: { id: 'steal', short: 'Steals $2', done: 'Stole $2', tell: 'steals $2', rule: 'Steals $2 after your next Play' },
  sap: { id: 'sap', short: 'Takes discard', done: 'Took a discard', tell: 'takes a discard', rule: 'Removes 1 Discard after your next Play' },
  brace: { id: 'brace', short: 'Braces', done: 'Braced', tell: 'braces against the hand after', rule: 'Your Play after next deals 25% less damage' },
  mend: { id: 'mend', short: 'Heals 10%', done: 'Healed', tell: 'heals 10%', rule: 'Heals 10% HP after your next Play within this phase', boss: true },
  hush: { id: 'hush', short: 'Silences Curio', done: 'Silenced', tell: 'silences your first Curio', rule: 'Silences your leftmost Curio on the Play after next', boss: true },
  petrify: { id: 'petrify', short: 'Petrifies card', done: 'Turned to stone', tell: 'turns the marked card to stone', rule: 'Turns the marked card into a Fossil if still Held', boss: true, by: 'stone-titan' },
  root: { id: 'root', short: 'Roots card', done: 'Card rooted', tell: 'roots the marked card', rule: 'Roots the marked card if Held, leaving only by scoring and healing 5% each Play', boss: true, by: 'blight-treant' },
  heat: { id: 'heat', short: 'Heats Curio', done: 'Curio burned out', tell: 'heats the marked Curio', rule: `If triggered, gives {r:×${HEATED_X} Mult} then is silenced for 1 Play`, boss: true, answers: true, by: 'forge-golem' },
  thirst: { id: 'thirst', short: 'Drinks nobles', done: 'Drank', tell: 'drinks from the Face cards you keep', rule: 'Heals 5% HP per Face card Held on your next Play', boss: true, answers: true, by: 'blood-countess' },
  freeze: { id: 'freeze', short: 'Freezes element', done: 'Frozen out', tell: 'freezes a hand of one element', rule: 'If your next Play is one element, discards Held cards of it', boss: true, answers: true, by: 'frostwarden' },
  maul: { id: 'maul', short: 'Mauls card', done: 'Card torn up', tell: 'tears up the marked card', rule: 'Removes the marked card from your deck if still Held', boss: true, by: 'iron-bear' },
  purify: { id: 'purify', short: 'Purifies card', done: 'Purified', tell: 'purifies the marked card', rule: "Strips the marked card's treatment if still Held", boss: true, by: 'seraph' },
};

/** Its rule against this opponent. Heat opens a gap in armor, which matters only to one that wears it. In brief, it leaves out what a broken phase changes. */
export const threatRule = (id: ThreatId, enemy: Enemy, brief = false) =>
  THREATS[id].rule + (id === 'heat' && hasTrait(enemy, 'armored') ? `, capping at ${HEATED_CAP * 100}% HP instead of ${ARMOR_CAP * 100}%` : '')
  + (!brief && THREATS[id].answers && stagesOf(enemy) > 1 ? (id === 'thirst' ? ', or on a phase break discards them' : ', phase break or not') : '');

/** Said with the rule once a broken phase has put the move off. */
export const OVERDUE = 'Already delayed\nBreaking a phase will not stop it';

export const THREAT_LIST = Object.values(THREATS);
export const STEAL_GOLD = 2;
export const MEND_SHARE = 0.1;
/** What each Face card kept back gives the Countess. */
export const THIRST_SHARE = 0.05;
/** What each rooted card gives back after a play. */
export const ROOT_SHARE = 0.05;
export const ROOTED = { name: 'Rooted', rule: 'Leaves your hand only by scoring\nHeals the Treant 5% after each Play, freed on phase break' };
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

/** Current 0-based phase index for a boss (or stage index for a normal enemy) at the given total health. */
export const phaseIndexOf = (enemy: Enemy, hp: number) => {
  const marks = stageMarks(enemy);
  if (marks.length === 0) return 0;
  return Math.min(marks.length, marks.filter((mark) => hp <= mark).length);
};

/** Health bounds [floor, top] for a specific 0-based phase. */
export const phaseBounds = (enemy: Enemy, phase: number) => {
  const marks = stageMarks(enemy);
  const idx = Math.max(0, Math.min(marks.length, phase));
  const top = idx === 0 ? enemy.maxHp : at(marks, idx - 1);
  const floor = marks[idx] ?? 0;
  return { floor, top, max: Math.max(1, top - floor) };
};

/** An opponent's stages. A last play must always have a last stage to land on, whatever the deck allows. */
export const fitStages = (enemy: Enemy, plays: number): Enemy =>
  stagesOf(enemy) >= plays ? { ...enemy, stages: Math.max(1, plays - 1) } : enemy;

/** What an opponent's phases or stages mean, in one line. */
export const stagesRule = (enemy: Enemy, earnsDiscard = true) =>
  enemy.isBoss
    ? `Has ${stagesOf(enemy)} phases. Emptying its health bar flips it into the next phase, changing its resistance and delaying most moves once.${earnsDiscard ? ' You also gain a discard.' : ''}`
    : `Its health breaks in ${stagesOf(enemy)} stages, and no hand reaches past one. Breaking one stops what it was about to do and changes what it resists.${earnsDiscard ? ' You also gain a discard.' : ''}`;
