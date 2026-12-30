import { CHALLENGE_BY_ID } from './challenges.ts';
import { CHARTERS } from './charters.ts';
import { ELEMENTS } from './data.ts';
import { DECK_BY_ID } from './decks.ts';
import { EVENTS } from './events.ts';
import { curioName } from './finishes.ts';
import { getRankShort, GUIDE_HAND_ORDER, levelOf, POKER_HAND_DEFS } from './pokerEngine.ts';
import { REAGENTS, type ReagentId } from './reagents.ts';
import { actName } from './rules.ts';
import { enemyOf, type Move, type Play, type RunState } from './run.ts';
import { THREATS } from './threats.ts';
import type { CardSpec, Relic } from './types.ts';

/**
 * What a player did, in words, for whoever studies a playtest. It stays in the browser until the player copies it,
 * and records choices with what else was on offer, since a pick means little without what it was picked over.
 */

export interface LoggedRun {
  seed: string;
  sandbox?: boolean;
  dailyDate?: string | null;
  title: string;
  lines: string[];
}

/** Runs kept, and lines in each. A long Endless run loses its middle, not its start or its end. */
const RUNS_KEPT = 5;
const LINES_KEPT = 400;

const card = (c: Omit<CardSpec, 'uid'>) => c.treatment === 'fossil'
  ? 'Fossil'
  : [getRankShort(c.rank), ELEMENTS[c.element].name, c.treatment, c.pin && `${c.pin} pin`].filter(Boolean).join(' ');
const cards = (list: CardSpec[]) => list.map(card).join(', ') || 'nothing';
const names = (relics: (Relic | null)[]) => relics.flatMap((r) => (r ? [curioName(r)] : [])).join(', ') || 'none';
const isPlay = (move: Move): move is Play => 'score' in move && 'dealt' in move;
/** The jar that left the satchel. Two can be alike. */
function jarGone(before: ReagentId[], after: ReagentId[]) {
  const left = [...after];
  return before.find((id) => {
    const at = left.indexOf(id);
    if (at >= 0) left.splice(at, 1);
    return at < 0;
  });
}
/** Rules mark their keywords, which the log has no use for. */
const plain = (text: string) => text.replace(/\{\w+:([^}]*)\}/g, '$1');
const has = (list: { id: string }[], id: string) => list.some((x) => x.id === id);

function meets(run: RunState): string {
  const enemy = enemyOf(run);
  return `${actName(enemy.act)}: ${enemy.name}, ${run.enemyHp} health, weak to ${ELEMENTS[enemy.weakness].name}, resists ${ELEMENTS[enemy.resistance].name}${enemy.traits.length ? `, ${enemy.traits.join(' and ')}` : ''}. Curios: ${names(run.relics)}.`;
}

function shelf(run: RunState): string {
  const goods = [
    ...run.shopRelics.flatMap((r) => (r ? [`${curioName(r)} $${r.cost}`] : [])),
    ...run.apothecary.map((o) => REAGENTS[o.reagent].name),
    ...run.shrineOffers.filter((o) => !o.purchased).map((o) => `Tome of ${POKER_HAND_DEFS[o.patternKey].name}`),
  ];
  return `Offered, with $${run.gold}: ${goods.join(', ') || 'nothing'}.`;
}

function shopChanges(before: RunState, after: RunState): string[] {
  const lines: string[] = [];
  if ((after.takeBacks?.length ?? 0) < (before.takeBacks?.length ?? 0) && after.takeBacks) {
    lines.push(`Took back the last deal, with $${after.gold} again.`);
    return lines;
  }
  const bought = after.relics.filter((r) => !has(before.relics, r.id));
  const unpacked = before.crate?.items;
  const passed = (unpacked ?? before.shopRelics).filter((r) => r && !has(bought, r.id) && (unpacked || r.cost <= before.gold));
  // Whoever gave this one was met before the shelves were seen.
  if (bought.length && before.event && !after.event) lines.push(`Took ${names(bought)}.`);
  else if (bought.length) lines.push(`Took ${names(bought)}, with $${after.gold} left. Could also have ${unpacked ? 'taken' : 'bought'}: ${names(passed)}.`);
  const gone = before.relics.filter((r) => !has(after.relics, r.id));
  if (gone.length) lines.push(`Gave up ${names(gone)}.`);
  if (after.satchel.length > before.satchel.length) lines.push(`Took ${REAGENTS[after.satchel.at(-1)!].name}.`);
  else if ((after.runStats.reagentsUsed ?? 0) === (before.runStats.reagentsUsed ?? 0)) {
    const sold = jarGone(before.satchel, after.satchel);
    if (sold) lines.push(`Sold ${REAGENTS[sold].name}.`);
  }
  const charter = after.charters?.find((id) => !before.charters?.includes(id));
  if (charter) lines.push(`Took the ${CHARTERS[charter].name} Charter.`);
  if (before.specimen && !before.specimen.purchased && after.specimen?.purchased) lines.push(`Took the specimen: ${card(before.specimen.card)}.`);
  if (after.runStats.tomes > before.runStats.tomes) {
    const raised = GUIDE_HAND_ORDER.find((kind) => levelOf(after.pokerLevels, kind) > levelOf(before.pokerLevels, kind));
    lines.push(`Studied ${raised ? POKER_HAND_DEFS[raised].name : 'a hand'}.`);
  }
  // A small catalogue can refill the shelf with exactly the same Curios.
  if ((after.restocked ?? 0) > (before.restocked ?? 0)) {
    lines.push(`Rerolled. ${shelf(after)}`);
  }
  return lines;
}

/** What one move changed, in the order a reader would want it. Nothing for a move that only rearranged things. */
export function describeMove(before: RunState, move: Move): string[] {
  const after = move.run;
  const lines: string[] = [];
  if (isPlay(move)) {
    const held = before.hand.filter((c) => !has(move.cards, c.id));
    const threat = before.threat ? ` It meant to: ${THREATS[before.threat].tell}${before.overdue ? ', already delayed' : ''}.` : '';
    lines.push(
      `Played ${move.score.patternName}: ${cards(move.cards)}. Kept ${cards(held)}. Dealt ${move.dealt} of ${before.enemyHp}. Curios that acted: ${names(before.relics.filter((r) => move.score.scoringCurios.includes(r.id)))}.${threat}${move.acted ? ' It did.' : ''}`
    );
  } else if (before.phase === 'playing' && after.phase === 'playing' && after.discarded > before.discarded) {
    lines.push(`Discarded ${cards(before.hand.filter((c) => !has(after.hand, c.id)))}. ${after.discardsLeft} left.`);
  }
  const used = before.satchel.length > after.satchel.length && (after.runStats.reagentsUsed ?? 0) > (before.runStats.reagentsUsed ?? 0);
  if (used) {
    const spent = jarGone(before.satchel, after.satchel);
    if (spent) lines.push(`Used ${REAGENTS[spent].name}.`);
  }
  if (before.trophy && !after.trophy) {
    const changed = after.template.filter((c) => !before.template.includes(c));
    lines.push(`Trophies: ${before.trophy.map((id) => REAGENTS[id].name).join(', ')}. ${changed.length ? `Changed to ${cards(changed)}` : 'Took none'}.`);
  }
  if (before.event && !after.event && after.phase === 'shop') {
    const outcome = 'outcome' in move && typeof move.outcome === 'string' ? plain(move.outcome) : 'Walked on.';
    lines.push(`Met ${EVENTS[before.event].name}. ${outcome}`);
  }
  if (before.phase === 'shop' && after.phase === 'shop') lines.push(...shopChanges(before, after));
  if (before.phase !== 'shop' && after.phase === 'shop') lines.push(`${before.phase === 'victory' ? 'Went on to Endless.' : 'Won the fight.'} ${shelf(after)}`);
  if (after.phase === 'playing' && (before.phase !== 'playing' || before.encounterIndex !== after.encounterIndex)) lines.push(meets(after));
  if (after.phase !== before.phase && after.phase === 'victory') lines.push('Won the run.');
  if (after.phase !== before.phase && after.phase === 'defeat') {
    lines.push(`Lost to ${enemyOf(after).name} with ${after.enemyHp} health left and ${after.discardsLeft} discards unused.`);
  }
  return lines;
}

/** A new run's entry. */
export const openLog = (run: RunState, sandbox: boolean): LoggedRun => ({
  sandbox,
  seed: run.seed ?? '',
  dailyDate: run.dailyDate ?? null,
  title: `${sandbox ? 'Sandbox: ' : ''}${run.challenge ? `${CHALLENGE_BY_ID[run.challenge].name}, ` : ''}${DECK_BY_ID[run.deck].name}, Omen ${run.omen}, seed ${run.seed ?? 'none'}`,
  lines: [meets(run)],
});

/** Newest first. */
export const addRun = (log: LoggedRun[], run: RunState, sandbox = false): LoggedRun[] => [openLog(run, sandbox), ...log].slice(0, RUNS_KEPT);

/** Adds a move to the run it belongs to, which may not be the newest. */
export function appendLines(log: LoggedRun[], before: RunState, lines: string[], sandbox = false): LoggedRun[] {
  // Legacy entries predate the slot marker. New entries always identify their slot.
  const at = log.findIndex(r => r.seed === (before.seed ?? '') &&
    (r.sandbox === undefined || r.sandbox === sandbox) &&
    (r.dailyDate === undefined || r.dailyDate === (before.dailyDate ?? null)));
  if (!lines.length || at < 0) return log;
  return log.map((entry, i) => {
    if (i !== at) return entry;
    const all = [...entry.lines, ...lines];
    return { ...entry, lines: all.length > LINES_KEPT ? [all[0]!, ...all.slice(1 - LINES_KEPT)] : all };
  });
}

export const logText = (log: LoggedRun[]) => log.map((r) => [r.title, ...r.lines].join('\n')).join('\n\n');
