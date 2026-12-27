import { RELIC_POOL } from './game/data.ts';
import { DECK_BY_ID } from './game/decks.ts';
import { enemyArt } from './game/enemies.ts';
import { completeProfile, parseProfile, type Profile } from './game/progress.ts';
import { EVENTS } from './game/events.ts';
import { FINISHES } from './game/finishes.ts';
import { levelHand, sharedLevels } from './game/pokerEngine.ts';
import { REAGENTS } from './game/reagents.ts';
import type { RunState } from './game/run.ts';
import type { Enemy, EventId, FinishId, Relic } from './game/types.ts';

const PROFILE_KEY = 'curiosa.profile';
const runKey = (sandbox: boolean) => sandbox ? 'curiosa.sandbox.run' : 'curiosa.run';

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

interface PricedId {
  id: string;
  cost: number;
  finish?: FinishId;
}

/** A run as stored: art and Curio effects are looked up again when it loads. */
interface SavedRun extends Omit<RunState, 'encounters' | 'relics' | 'shopRelics' | 'rival' | 'crate'> {
  version: 1;
  encounters: Omit<Enemy, 'art'>[];
  rival?: Omit<Enemy, 'art'> | null;
  relics: PricedId[];
  shopRelics: (PricedId | null)[];
  crate?: { kind?: 'curio' | 'apothecary' | 'tome'; cost: number; items: PricedId[] | null; reagents?: string[] | null; tomes?: string[] | null } | null;
  /** Before there were events, a boss left its bargain in the shop. */
  shopPreparation?: EventId | null;
}

const named = ({ id, cost, finish }: Relic): PricedId => ({ id, cost, finish });
const isRelic = (r: Relic | null): r is Relic => Boolean(r);

const withoutArt = ({ art: _art, ...rest }: Enemy): Omit<Enemy, 'art'> => rest;

function priced(item: PricedId | null): Relic | null {
  const relic = item && RELIC_POOL.find((r) => r.id === item.id);
  return relic ? { ...relic, cost: item.cost, ...(item.finish && item.finish in FINISHES && { finish: item.finish }) } : null;
}

export function loadRun(sandbox: boolean): RunState | null {
  if (unlockAll) return null;
  try {
    const run = JSON.parse(localStorage.getItem(runKey(sandbox)) ?? 'null') as SavedRun | null;
    if (
      !run ||
      typeof run !== 'object' ||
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
    const encounters = run.encounters.map((e) => ({ ...e, art: enemyArt(e.id) }));
    if (encounters.some((e) => !e.art)) return null;
    const rivalArt = run.rival ? enemyArt(run.rival.id) : '';
    const { version: _version, shopPreparation, ...state } = run;
    const event = run.event ?? shopPreparation;
    return {
      ...state,
      // Saves from before the Apothecary have none of these; drop unknown reagent ids.
      satchel: (run.satchel ?? []).filter((id) => id in REAGENTS),
      apothecary: (run.apothecary ?? []).filter((o) => o && o.reagent in REAGENTS),
      specimen: run.specimen ?? null,
      // Secret hands once had levels and Tomes of their own.
      pokerLevels: sharedLevels(run.pokerLevels),
      shrineOffers: run.shrineOffers.map((o) => ({ ...o, patternKey: levelHand(o.patternKey) })),
      discarded: run.discarded ?? 0,
      encounters,
      rival: run.rival && rivalArt ? { ...run.rival, art: rivalArt } : null,
      relics: run.relics.map(priced).filter(isRelic),
      event: event && event in EVENTS ? event : null,
      trophy: run.trophy?.filter((id) => id in REAGENTS) ?? null,
      crate: run.crate
        ? {
            ...(run.crate.kind ? { kind: run.crate.kind } : {}),
            cost: run.crate.cost,
            items: run.crate.items?.map(priced).filter(isRelic) ?? null,
            ...(run.crate.reagents ? { reagents: run.crate.reagents.filter((id) => id in REAGENTS) as (keyof typeof REAGENTS)[] } : {}),
            ...(run.crate.tomes ? { tomes: run.crate.tomes as RunState['encounters'] extends never ? never : NonNullable<NonNullable<RunState['crate']>['tomes']> } : {}),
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
export const isSessionOnly = (sandbox: boolean) => unlockAll || sessionOnly.has(runKey(sandbox));

export function serializeRun(run: RunState): string {
  const saved: SavedRun = {
    ...run,
    version: 1,
    encounters: run.encounters.map(withoutArt),
    rival: run.rival ? withoutArt(run.rival) : null,
    relics: run.relics.map(named),
    crate: run.crate
      ? {
          ...(run.crate.kind ? { kind: run.crate.kind } : {}),
          cost: run.crate.cost,
          items: run.crate.items?.map(named) ?? null,
          ...(run.crate.reagents ? { reagents: run.crate.reagents } : {}),
          ...(run.crate.tomes ? { tomes: run.crate.tomes } : {}),
        }
      : null,
    shopRelics: run.shopRelics.map((r) => r && named(r)),
  };
  return JSON.stringify(saved);
}

export function saveRun(run: RunState, sandbox: boolean) {
  if (unlockAll) return;
  if (run.phase === 'defeat') return clearRun(sandbox);
  try {
    localStorage.setItem(runKey(sandbox), serializeRun(run));
    sessionOnly.delete(runKey(sandbox));
  } catch {
    sessionOnly.add(runKey(sandbox));
  }
}

export function clearRun(sandbox: boolean) {
  if (unlockAll) return;
  try {
    localStorage.removeItem(runKey(sandbox));
  } catch {
    // Nothing to clear.
  }
}
