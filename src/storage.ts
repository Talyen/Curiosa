import { RELIC_POOL } from './game/data.ts';
import { DECK_BY_ID } from './game/decks.ts';
import { enemyArt } from './game/enemies.ts';
import { completeProfile, parseProfile, type Profile } from './game/progress.ts';
import { EVENTS } from './game/events.ts';
import { FINISHES } from './game/finishes.ts';
import { levelHand, sharedLevels } from './game/pokerEngine.ts';
import { appendLines, addRun, describeMove, logText, type LoggedRun } from './game/playLog.ts';
import { REAGENTS } from './game/reagents.ts';
import type { Crate, Move, RunState } from './game/run.ts';
import type { Enemy, EventId, FinishId, Relic } from './game/types.ts';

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
  localStorage.setItem(runKey(sandbox, true), raw);
  localStorage.removeItem(runKey(sandbox));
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

/** In development, `?unlock-all` opens the whole cabinet for this visit without saving it. */
const unlockAll = import.meta.env?.DEV && new URLSearchParams(location.search).has('unlock-all');

export function loadProfile(): Profile {
  if (unlockAll) return completeProfile();
  try {
    return parseProfile(JSON.parse(localStorage.getItem(PROFILE_KEY) ?? 'null'));
  } catch {
    return parseProfile(null);
  }
}

export function saveProfile(profile: Profile) {
  if (unlockAll) return;
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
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
    localStorage.setItem(LOG_KEY, JSON.stringify(log));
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
interface SavedRun extends Omit<RunState, 'encounters' | 'relics' | 'shopRelics' | 'crate'> {
  version: 1;
  encounters: Omit<Enemy, 'art'>[];
  /** Left from when a second opponent or a reward for missing the fight was offered after the shop. */
  rival?: unknown;
  rivalChosen?: unknown;
  choosingFight?: unknown;
  skipReward?: unknown;
  relics: PricedId[];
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
  return relic ? { ...relic, cost: item.cost, ...(item.finish && item.finish in FINISHES && { finish: item.finish }) } : null;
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
      !(run.deck in DECK_BY_ID) ||
      !Array.isArray(run.encounters) ||
      !run.encounters[run.encounterIndex] ||
      !Array.isArray(run.template) ||
      !Array.isArray(run.hand) ||
      !Array.isArray(run.drawPile) ||
      !Array.isArray(run.relics) ||
      !Array.isArray(run.shopRelics) ||
      !Array.isArray(run.shrineOffers) ||
      !Array.isArray(run.unlocks) ||
      (run.discardPile !== undefined && !Array.isArray(run.discardPile)) ||
      !run.pokerLevels ||
      typeof run.pokerLevels !== 'object' ||
      Array.isArray(run.pokerLevels) ||
      !run.runStats ||
      typeof run.runStats !== 'object' ||
      Array.isArray(run.runStats)
    ) {
      return null;
    }
    // Runs saved before cards had lasting uids can't take deck changes; start fresh.
    if (!run.template.every((c) => c && typeof c === 'object' && typeof c.uid === 'string' && c.uid)) return null;
    const encounters = run.encounters.map((e) => ({ ...placed(e), art: enemyArt(e.id) }));
    if (encounters.some((e) => !e.art)) return null;
    const {
      version: _version, shopPreparation, rival: _rival, rivalChosen: _rivalChosen, choosingFight: _choosingFight, skipReward: _skipReward, ...state
    } = run;
    // Gambler's Mark once grew on final-play wins, and keeps what it had gained.
    const { finalPlayWins, ...runStats } = run.runStats as RunState['runStats'] & { finalPlayWins?: number };
    const event = run.event ?? shopPreparation;
    return {
      ...state,
      runStats: finalPlayWins === undefined ? runStats : { ...runStats, wagersWon: runStats.wagersWon ?? finalPlayWins },
      // Saves from before the Apothecary have none of these; drop unknown reagent ids.
      satchel: (run.satchel ?? []).filter((id) => id in REAGENTS),
      apothecary: (run.apothecary ?? []).filter((o) => o && o.reagent in REAGENTS),
      specimen: run.specimen ?? null,
      // Secret hands once had levels and Tomes of their own.
      pokerLevels: sharedLevels(run.pokerLevels),
      shrineOffers: run.shrineOffers.map((o) => ({ ...o, patternKey: levelHand(o.patternKey) })),
      discarded: run.discarded ?? 0,
      encounters,
      relics: run.relics.map(priced).filter(isRelic),
      event: event && event in EVENTS ? event : null,
      trophy: run.trophy?.filter((id) => id in REAGENTS) ?? null,
      crate: run.crate
        ? {
            ...(run.crate.kind ? { kind: run.crate.kind } : {}),
            cost: run.crate.cost,
            items: run.crate.items?.map(priced).filter(isRelic) ?? null,
            ...(run.crate.reagents ? { reagents: run.crate.reagents.filter((id) => id in REAGENTS) } : {}),
            ...(run.crate.tomes ? { tomes: run.crate.tomes.map(levelHand) } : {}),
          }
        : null,
      shopRelics: run.shopRelics.map(priced),
    };
  } catch {
    return null;
  }
}

/** Stores a run in progress, or forgets it once it has ended (victory stays resumable until New Run so Endless can be chosen). */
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
    crate: run.crate ? { ...run.crate, items: run.crate.items?.map(named) ?? null } : null,
    shopRelics: run.shopRelics.map((r) => r && named(r)),
  };
  return JSON.stringify(saved);
}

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
    localStorage.setItem(key, serializeRun(run));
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
      localStorage.removeItem(runKey(sandbox));
    }
    localStorage.removeItem(key);
  } catch {
    // Nothing to clear.
  }
}
