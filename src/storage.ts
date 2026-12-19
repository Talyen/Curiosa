import { RELIC_POOL } from './game/data';
import { DECK_BY_ID } from './game/decks';
import { enemyArt } from './game/enemies';
import { completeProfile, parseProfile, Profile, Unlock } from './game/progress';
import type { ApothecaryOffer, ReagentId } from './game/reagents';
import { ArcanaCard, CardSpec, DeckId, Enemy, HandKind, Relic } from './game/types';
import type { ShrineOffer } from './components/ShopPanel';

const PROFILE_KEY = 'curiosa.profile';
const RUN_KEY = 'curiosa.run';

/** In development, `?unlock-all` opens the whole cabinet for this visit without saving it. */
const unlockAll = import.meta.env.DEV && new URLSearchParams(location.search).has('unlock-all');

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

export interface RunStats {
  tomes: number;
  straights: number;
}

interface PricedId {
  id: string;
  cost: number;
}

/** A settled moment of a run: the start of a turn or a visit to the shop. */
export interface SavedRun {
  version: 1;
  phase: 'playing' | 'shop';
  deck: DeckId;
  omen: number;
  template: CardSpec[];
  encounters: Omit<Enemy, 'art'>[];
  encounterIndex: number;
  enemyHp: number;
  turnsLeft: number;
  discardsLeft: number;
  gold: number;
  relics: PricedId[];
  pokerLevels: Partial<Record<HandKind, number>>;
  hand: ArcanaCard[];
  drawPile: ArcanaCard[];
  deckSize: number;
  shopRelics: (PricedId | null)[];
  shrineOffers: ShrineOffer[];
  rerollCost: number;
  runStats: RunStats;
  fightWeakness: boolean;
  /** Cards discarded this fight. Older saves have none. */
  discarded?: number;
  /** Older saves have neither. */
  satchel?: ReagentId[];
  apothecary?: ApothecaryOffer[];
  unlocks: Unlock[];
}

export interface LoadedRun extends Omit<SavedRun, 'encounters' | 'relics' | 'shopRelics'> {
  encounters: Enemy[];
  relics: Relic[];
  shopRelics: (Relic | null)[];
}

function priced(item: PricedId | null): Relic | null {
  const relic = item && RELIC_POOL.find((r) => r.id === item.id);
  return relic ? { ...relic, cost: item.cost } : null;
}

export function loadRun(): LoadedRun | null {
  try {
    const run = JSON.parse(localStorage.getItem(RUN_KEY) ?? 'null') as SavedRun | null;
    if (!run || run.version !== 1 || !(run.deck in DECK_BY_ID) || !run.encounters?.[run.encounterIndex]) return null;
    // Runs saved before cards had lasting uids can't take deck changes; start fresh.
    if (!run.template.every((c) => c.uid)) return null;
    const encounters = run.encounters.map((e) => ({ ...e, art: enemyArt(e.id) }));
    if (encounters.some((e) => !e.art)) return null;
    return {
      ...run,
      encounters,
      relics: run.relics.map(priced).filter((r): r is Relic => Boolean(r)),
      shopRelics: run.shopRelics.map(priced),
    };
  } catch {
    return null;
  }
}

export function saveRun(run: LoadedRun) {
  const saved: SavedRun = {
    ...run,
    encounters: run.encounters.map(({ art: _art, ...rest }) => rest),
    relics: run.relics.map(({ id, cost }) => ({ id, cost })),
    shopRelics: run.shopRelics.map((r) => (r ? { id: r.id, cost: r.cost } : null)),
  };
  try {
    localStorage.setItem(RUN_KEY, JSON.stringify(saved));
  } catch {
    // Storage may be unavailable. The run continues unsaved.
  }
}

export function clearRun() {
  try {
    localStorage.removeItem(RUN_KEY);
  } catch {
    // Nothing to clear.
  }
}
