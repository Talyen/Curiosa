import { forget, keep, startedOver } from './device.ts';
import { ELEMENT_LIST, RELIC_POOL } from './game/data.ts';
import { DECK_BY_ID } from './game/decks.ts';
import { enemyArt } from './game/enemies.ts';
import { completeProfile, parseProfile, type Profile } from './game/progress.ts';
import { EVENTS } from './game/events.ts';
import { FINISHES } from './game/finishes.ts';
import { levelHand, POKER_HAND_DEFS, sharedLevels } from './game/pokerEngine.ts';
import { appendLines, addRun, describeMove, logText, type LoggedRun } from './game/playLog.ts';
import { REAGENTS } from './game/reagents.ts';
import type { Crate, Move, RunState } from './game/run.ts';
import type { ArcanaCard, CardSpec, Enemy, EventId, FinishId, Relic } from './game/types.ts';

const PROFILE_KEY = 'curiosa.profile';
/** A Daily Deal is kept apart from the player's own run, so neither can end the other. */
const runKey = (sandbox: boolean, daily = false) => `curiosa.${sandbox ? 'sandbox.' : ''}${daily ? 'daily' : 'run'}`;

/** Older Daily Deals shared the regular slot. Never let a broken regular
 * save prevent the dedicated Daily slot from loading or clearing. */
function legacyDaily(sandbox: boolean) {
  const raw = localStorage.getItem(runKey(sandbox));
  if (!raw?.includes('"dailyDate"')) return null;
  try {
    return JSON.parse(raw)?.dailyDate ? raw : null;
  } catch {
    return null;
  }
}

function moveDaily(sandbox: boolean, raw: string) {
  keep(runKey(sandbox, true), raw);
  forget(runKey(sandbox));
}

function readDaily(sandbox: boolean) {
  const current = localStorage.getItem(runKey(sandbox, true));
  if (current !== null) return current;
  const legacy = legacyDaily(sandbox);
  if (legacy) {
    try {
      moveDaily(sandbox, legacy);
    } catch {
      // A full browser can still resume the original in place.
    }
  }
  return legacy;
}

/** In development, `?unlock-all` opens the whole collection for this visit without saving it. */
const unlockAll = import.meta.env?.DEV && new URLSearchParams(location.search).has('unlock-all');

export function loadProfile(): Profile {
  if (unlockAll) return completeProfile();
  try {
    return parseProfile(JSON.parse(localStorage.getItem(PROFILE_KEY) ?? 'null'));
  } catch {
    return parseProfile(null);
  }
}

/** A profile that replaces the last one also replaces it on the player's other devices, instead of joining it. */
export function saveProfile(profile: Profile, replacing = false) {
  if (unlockAll) return;
  try {
    if (replacing) startedOver();
    keep(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // Private browsing may disable storage. Keep progress for this session.
  }
}

const LOG_KEY = 'curiosa.log';

function readLog(): LoggedRun[] {
  try {
    const log: unknown = JSON.parse(localStorage.getItem(LOG_KEY) ?? '[]');
    return Array.isArray(log) ? log.filter((r) => r && typeof r.seed === 'string' && typeof r.title === 'string' && Array.isArray(r.lines)) : [];
  } catch {
    return [];
  }
}

function writeLog(log: LoggedRun[]) {
  if (unlockAll) return;
  try {
    keep(LOG_KEY, JSON.stringify(log));
  } catch {
    // A play log is never worth interrupting a game for.
  }
}

/** The last few runs, move by move, for studying a playtest. It never leaves the browser unless it is copied. */
export const logRun = (run: RunState, sandbox: boolean) => writeLog(addRun(readLog(), run, sandbox));
export const logMove = (before: RunState, move: Move, sandbox: boolean) => {
  if (unlockAll || before === move.run) return;
  const lines = describeMove(before, move);
  if (!lines.length) return;
  const log = readLog();
  const next = appendLines(log, before, lines, sandbox);
  if (next !== log) writeLog(next);
};
export const playLogText = () => logText(readLog());
export const clearLog = () => writeLog([]);

interface PricedId {
  id: string;
  cost: number;
  finish?: FinishId;
}

/** A run as stored: art and Curio effects are looked up again when it loads. */
interface SavedRun extends Omit<RunState, 'encounters' | 'relics' | 'loan' | 'shopRelics' | 'crate'> {
  version: 1;
  encounters: Omit<Enemy, 'art'>[];
  /** Left from when a second opponent or a reward for missing the fight was offered after the shop. */
  rival?: unknown;
  rivalChosen?: unknown;
  choosingFight?: unknown;
  skipReward?: unknown;
  relics: PricedId[];
  loan?: { took: PricedId; lent: string };
  shopRelics: (PricedId | null)[];
  crate?: (Omit<Crate, 'items'> & { items: PricedId[] | null }) | null;
  /** Before there were events, a boss left its bargain in the shop. */
  shopPreparation?: EventId | null;
}

const named = ({ id, cost, finish }: Relic): PricedId => ({ id, cost, finish });
const isRelic = (r: Relic | null): r is Relic => Boolean(r);

/** An act's second fight was once a tier of its own, and saved as one. */
const placed = <T extends Omit<Enemy, 'art'>>(e: T): T =>
  (e.tier as string) === 'elite' ? { ...e, tier: 'normal', second: true } : e;

const withoutArt = ({ art: _art, ...rest }: Enemy): Omit<Enemy, 'art'> => rest;

function priced(item: PricedId | null): Relic | null {
  const relic = item && RELIC_POOL.find((r) => r.id === item.id);
  return relic ? { ...relic, cost: item.cost, ...(item.finish && Object.hasOwn(FINISHES, item.finish) && { finish: item.finish }) } : null;
}

function loanOf(loan: SavedRun['loan']): RunState['loan'] {
  const took = loan ? priced(loan.took) : null;
  return loan && took ? { took, lent: loan.lent } : undefined;
}

/** Check the cards before a resume can reach sorting, drawing or scoring. */
function validFace(card: Pick<CardSpec, 'rank' | 'element'>) {
  return card && Number.isInteger(card.rank) && card.rank >= 2 && card.rank <= 14 && ELEMENT_LIST.includes(card.element);
}

function validCard(card: CardSpec) {
  return validFace(card) && typeof card.uid === 'string' && card.uid.length > 0;
}

function validPile(pile: ArcanaCard[]) {
  return Array.isArray(pile) && pile.every(card => validCard(card) && typeof card.id === 'string' && card.id.length > 0);
}

function validCards(run: SavedRun) {
  return Array.isArray(run.template) && run.template.every(validCard) &&
    validPile(run.hand) && validPile(run.drawPile) &&
    (run.discardPile === undefined || validPile(run.discardPile)) &&
    (run.shopSample === undefined || (Array.isArray(run.shopSample) && run.shopSample.every(validCard))) &&
    (!run.specimen || validFace(run.specimen.card));
}

function validTomes(run: SavedRun) {
  const known = (kind: string) => Object.hasOwn(POKER_HAND_DEFS, kind);
  const tomes = run.crate?.tomes;
  return Array.isArray(run.shrineOffers) && run.shrineOffers.every(o => o && known(o.patternKey)) &&
    (!tomes || (Array.isArray(tomes) && tomes.every(known)));
}

export function loadRun(sandbox: boolean, daily = false): RunState | null {
  if (unlockAll) return null;
  try {
    const raw = daily ? readDaily(sandbox) : localStorage.getItem(runKey(sandbox));
    const run = JSON.parse(raw ?? 'null') as SavedRun | null;
    if (
      !run ||
      typeof run !== 'object' ||
      Boolean(run.dailyDate) !== daily ||
      run.version !== 1 ||
      (run.phase !== 'playing' && run.phase !== 'shop' && run.phase !== 'victory') ||
      !Object.hasOwn(DECK_BY_ID, run.deck) ||
      !Array.isArray(run.encounters) ||
      !run.encounters[run.encounterIndex] ||
      !validCards(run) ||
      !validTomes(run) ||
      !Array.isArray(run.relics) ||
      !Array.isArray(run.shopRelics) ||
      !Array.isArray(run.unlocks) ||
      !run.pokerLevels ||
      typeof run.pokerLevels !== 'object' ||
      Array.isArray(run.pokerLevels) ||
      !run.runStats ||
      typeof run.runStats !== 'object' ||
      Array.isArray(run.runStats)
    ) {
      return null;
    }
    const encounters = run.encounters.map((e) => ({ ...placed(e), art: enemyArt(e.id) }));
    if (encounters.some((e) => !e.art)) return null;
    const {
      version: _version, shopPreparation, rival: _rival, rivalChosen: _rivalChosen, choosingFight: _choosingFight, skipReward: _skipReward, ...state
    } = run;
    const event = run.event ?? shopPreparation;
    const trophy = run.trophy?.filter((id) => Object.hasOwn(REAGENTS, id));
    return {
      ...state,
      // Saves from before the Apothecary have none of these; drop unknown reagent ids.
      satchel: (run.satchel ?? []).filter((id) => Object.hasOwn(REAGENTS, id)),
      apothecary: (run.apothecary ?? []).filter((o) => o && Object.hasOwn(REAGENTS, o.reagent)),
      specimen: run.specimen ?? null,
      // Secret hands once had levels and Tomes of their own.
      pokerLevels: sharedLevels(run.pokerLevels),
      shrineOffers: run.shrineOffers.map((o) => ({ ...o, patternKey: levelHand(o.patternKey) })),
      discarded: run.discarded ?? 0,
      encounters,
      relics: run.relics.map(priced).filter(isRelic),
      loan: loanOf(run.loan),
      event: event && Object.hasOwn(EVENTS, event) ? event : null,
      trophy: trophy?.length ? trophy : null,
      crate: run.crate
        ? {
            ...(run.crate.kind ? { kind: run.crate.kind } : {}),
            cost: run.crate.cost,
            items: run.crate.items?.map(priced).filter(isRelic) ?? null,
            ...(run.crate.reagents ? { reagents: run.crate.reagents.filter((id) => Object.hasOwn(REAGENTS, id)) } : {}),
            ...(run.crate.tomes ? { tomes: run.crate.tomes.map(levelHand) } : {}),
          }
        : null,
      shopRelics: run.shopRelics.map(priced),
    };
  } catch {
    return null;
  }
}

/** Runs the browser wouldn't store, which last only until the game is closed. */
const sessionOnly = new Set<string>();
export const isSessionOnly = (sandbox: boolean, daily = false) => unlockAll || sessionOnly.has(runKey(sandbox, daily));

export function serializeRun(run: RunState): string {
  const saved: SavedRun = {
    ...run,
    // A deal can be taken back only while the shop it was made in stays open.
    takeBacks: undefined,
    version: 1,
    encounters: run.encounters.map(withoutArt),
    relics: run.relics.map(named),
    loan: run.loan && { ...run.loan, took: named(run.loan.took) },
    crate: run.crate ? { ...run.crate, items: run.crate.items?.map(named) ?? null } : null,
    shopRelics: run.shopRelics.map((r) => r && named(r)),
  };
  return JSON.stringify(saved);
}

/** Stores a run in progress, or forgets it once it has ended (a win stays until its ending is left, so closing the game doesn't lose it). */
export function saveRun(run: RunState, sandbox: boolean) {
  if (unlockAll) return;
  const daily = Boolean(run.dailyDate);
  if (run.phase === 'defeat') return clearRun(sandbox, daily);
  const key = runKey(sandbox, daily);
  try {
    // Don't overwrite a Daily that couldn't move when storage was full.
    if (!daily) {
      const legacy = legacyDaily(sandbox);
      if (legacy && localStorage.getItem(runKey(sandbox, true)) === null) moveDaily(sandbox, legacy);
    }
    keep(key, serializeRun(run));
    sessionOnly.delete(key);
  } catch {
    sessionOnly.add(key);
  }
}

export function clearRun(sandbox: boolean, daily = false) {
  if (unlockAll) return;
  try {
    const key = runKey(sandbox, daily);
    sessionOnly.delete(key);
    if (legacyDaily(sandbox)) {
      if (!daily) return;
      forget(runKey(sandbox));
    }
    forget(key);
  } catch {
    // Nothing to clear.
  }
}
