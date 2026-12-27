/**
 * Centralized image decode cache, state asset manifest, and idle warmer.
 * Every screen, phase, and dialog derives its required artwork from the same
 * state model the UI renders from, so transitions wait for decoded bitmaps.
 */
import { curioArtOf } from './components/CurioArt';
import { CHALLENGE_EMBLEM_IDS } from './components/RunSetup';
import { ELEMENT_LIST } from './game/data';
import type { Unlock } from './game/progress';
import type { ReagentId } from './game/reagents';
import { actBossOf, enemyOf, type RunState } from './game/run';
import type { CardSpec, DeckId, EventId, HandKind } from './game/types';

export type CabinetSection = 'ledger' | 'decks' | 'curios' | 'apothecary' | 'bestiary' | 'omens';

const FRESH_CABINET_TAB: Partial<Record<Unlock['kind'], CabinetSection>> = {
  curio: 'curios',
  deck: 'decks',
  reagent: 'apothecary',
  omen: 'omens',
};

export function cabinetInitialTab(fresh: readonly Unlock[] = []): CabinetSection {
  return fresh.map((u) => FRESH_CABINET_TAB[u.kind]).find(Boolean) ?? 'curios';
}

export function cabinetTabAssets(tab: CabinetSection): string[] {
  if (tab === 'curios') return curioUrls;
  if (tab === 'decks') return deckUrls;
  if (tab === 'apothecary') return reagentUrls;
  if (tab === 'bestiary') return enemyUrls;
  if (tab === 'omens') return omenUrls;
  return [];
}

export function cabinetAllAssets(): string[] {
  return [...curioUrls, ...deckUrls, ...reagentUrls, ...omenUrls, ...enemyUrls];
}

const cardByKey = import.meta.glob<string>('./assets/cards/*.webp', { eager: true, query: '?url', import: 'default' });
const deckByKey = import.meta.glob<string>('./assets/decks/*.webp', { eager: true, query: '?url', import: 'default' });
const omenByKey = import.meta.glob<string>('./assets/omens/*.webp', { eager: true, query: '?url', import: 'default' });
const curioByKey = import.meta.glob<string>('./assets/curios/*.webp', { eager: true, query: '?url', import: 'default' });
const tomeByKey = import.meta.glob<string>('./assets/tomes/*.webp', { eager: true, query: '?url', import: 'default' });
const reagentByKey = import.meta.glob<string>('./assets/reagents/*.webp', { eager: true, query: '?url', import: 'default' });
const eventByKey = import.meta.glob<string>('./assets/events/*.webp', { eager: true, query: '?url', import: 'default' });
const endingByKey = import.meta.glob<string>('./assets/endings/*.webp', { eager: true, query: '?url', import: 'default' });
const enemyByKey = import.meta.glob<string>('./assets/enemies/*.webp', { eager: true, query: '?url', import: 'default' });

const cardUrls = Object.values(cardByKey);
const deckUrls = Object.values(deckByKey);
const omenUrls = Object.values(omenByKey);
const curioUrls = Object.values(curioByKey);
const tomeUrls = Object.values(tomeByKey);
const reagentUrls = Object.values(reagentByKey);
const eventUrls = Object.values(eventByKey);
const endingUrls = Object.values(endingByKey);
const enemyUrls = Object.values(enemyByKey);

/** Pictures for the rehearsal's swatches. */
export const swatchArt = (i: number) => cardUrls[i];

const decoded = new Set<string>();
const pending = new Map<string, Promise<void>>();
/** Retained Image references keep decoded bitmaps resident in browser memory. */
const images = new Map<string, HTMLImageElement>();
let activeBarriers = 0;

export function isImageDecoded(url: string): boolean {
  return !url || decoded.has(url);
}

/** Fetches and decodes an image into a ready bitmap. Never rejects. */
export function ensureImage(url: string): Promise<void> {
  if (!url || decoded.has(url) || typeof Image === 'undefined') return Promise.resolve();
  const inflight = pending.get(url);
  if (inflight) return inflight;

  const img = images.get(url) ?? new Image();
  images.set(url, img);

  const task = new Promise<void>((resolve) => {
    const finish = () => {
      decoded.add(url);
      pending.delete(url);
      resolve();
    };
    const decodeAndFinish = () => {
      if (typeof img.decode === 'function') {
        img.decode().then(finish, finish);
      } else {
        finish();
      }
    };
    if (img.complete && img.naturalWidth > 0) {
      decodeAndFinish();
      return;
    }
    img.addEventListener('load', decodeAndFinish, { once: true });
    img.addEventListener('error', finish, { once: true });
    if (!img.src) img.src = url;
  });

  pending.set(url, task);
  return task;
}

/** Fire-and-forget wrapper for speculative preloading. */
export function preloadImage(url: string) {
  void ensureImage(url);
}

/** Resolves once every URL is decoded (or after timeoutMs as a safety ceiling). */
export function ensureImages(urls: Iterable<string | undefined | null>, timeoutMs = 1500): Promise<void> {
  const todo: Promise<void>[] = [];
  const seen = new Set<string>();
  for (const url of urls) {
    if (!url || decoded.has(url) || seen.has(url)) continue;
    seen.add(url);
    todo.push(ensureImage(url));
  }
  if (!todo.length) return Promise.resolve();
  const all = Promise.all(todo).then(() => {});
  activeBarriers += 1;
  const done = (timeoutMs <= 0 || typeof window === 'undefined'
    ? all
    : Promise.race([
        all,
        new Promise<void>((resolve) => window.setTimeout(resolve, timeoutMs)),
      ])
  ).finally(() => {
    activeBarriers = Math.max(0, activeBarriers - 1);
  });
  return done;
}

/**
 * Runs `fn` synchronously when all URLs are already decoded; otherwise waits for
 * them to decode first. Avoids extra microtask ticks on warm transitions.
 */
export function whenReady(
  urls: Iterable<string | undefined | null>,
  fn: () => void,
  timeoutMs = 1500
): () => void {
  let cancelled = false;
  const missing: string[] = [];
  for (const url of urls) {
    if (url && !decoded.has(url)) missing.push(url);
  }
  if (!missing.length) {
    fn();
    return () => { cancelled = true; };
  }
  void ensureImages(missing, timeoutMs).then(() => {
    if (!cancelled) fn();
  });
  return () => { cancelled = true; };
}

/* ---- URL resolvers matching each component's asset lookup ---- */

const cardArtOf = (card: Pick<CardSpec, 'element' | 'rank' | 'treatment'>): string[] => {
  if (card.treatment === 'chimera') {
    return ELEMENT_LIST.map((el) => cardByKey[`./assets/cards/${el}-${card.rank}.webp`]).filter(Boolean);
  }
  const url = cardByKey[`./assets/cards/${card.element}-${card.rank}.webp`];
  return url ? [url] : [];
};

const deckArtOf = (deck: DeckId) => deckByKey[`./assets/decks/${deck}.webp`];
const tomeArtOf = (kind: HandKind) => tomeByKey[`./assets/tomes/${kind}.webp`];
const reagentArtOf = (id: ReagentId) => reagentByKey[`./assets/reagents/${id}.webp`];
const eventArtOf = (id: EventId) => eventByKey[`./assets/events/${id}.webp`];
const endingArtOf = (phase: 'victory' | 'defeat') => endingByKey[`./assets/endings/${phase}.webp`];

const TITLE_CARD_SPECS: ReadonlyArray<Pick<CardSpec, 'element' | 'rank'>> = [
  { element: 'nature', rank: 12 },
  { element: 'frost', rank: 14 },
  { element: 'fire', rank: 14 },
  { element: 'arcane', rank: 14 },
  { element: 'nature', rank: 14 },
];

export function titleAssets(run: RunState | null): string[] {
  const urls: string[] = [];
  for (const card of TITLE_CARD_SPECS) urls.push(...cardArtOf(card));
  if (run && (run.phase === 'playing' || run.phase === 'shop' || run.phase === 'victory')) {
    const back = deckArtOf(run.deck);
    if (back) urls.push(back);
  }
  return urls;
}

export function setupAssets(): string[] {
  return [
    ...deckUrls,
    ...omenUrls,
    ...CHALLENGE_EMBLEM_IDS.map(curioArtOf).filter((u): u is string => Boolean(u)),
  ];
}

export function runAssets(run: RunState | null): string[] {
  if (!run) return [];
  const urls: string[] = [];
  const push = (url?: string) => { if (url) urls.push(url); };

  push(deckArtOf(run.deck));
  for (const relic of run.relics) push(curioArtOf(relic.id));
  for (const reagent of run.satchel) push(reagentArtOf(reagent));

  if (run.phase === 'playing') {
    push(enemyOf(run).art);
    for (const card of run.hand) urls.push(...cardArtOf(card));
  } else if (run.phase === 'shop') {
    for (const relic of run.shopRelics) if (relic) push(curioArtOf(relic.id));
    for (const relic of run.crate?.items ?? []) push(curioArtOf(relic.id));
    for (const id of run.crate?.reagents ?? []) push(reagentArtOf(id));
    for (const kind of run.crate?.tomes ?? []) push(tomeArtOf(kind));
    for (const offer of run.apothecary) push(reagentArtOf(offer.reagent));
    for (const offer of run.shrineOffers) push(tomeArtOf(offer.patternKey));
    for (const card of run.shopSample ?? []) urls.push(...cardArtOf(card));
    if (run.specimen) urls.push(...cardArtOf(run.specimen.card));
    if (run.event) push(eventArtOf(run.event));
    const nextEnemy = run.encounters[run.encounterIndex + 1];
    if (nextEnemy) push(nextEnemy.art);
    if (run.rival) push(run.rival.art);
    const boss = actBossOf(run);
    if (boss) push(boss.art);
  } else if (run.phase === 'victory' || run.phase === 'defeat') {
    push(endingArtOf(run.phase));
    for (const card of run.winningHand?.cards ?? []) urls.push(...cardArtOf(card));
  }

  return urls;
}

/** Non-blocking lookahead assets warmed in the background after a fight begins. */
export function runAheadAssets(run: RunState | null): string[] {
  if (!run || run.phase !== 'playing') return [];
  const urls: string[] = [];
  for (const card of run.drawPile.slice(0, 8)) urls.push(...cardArtOf(card));
  return urls;
}

export function screenAssets(screen: 'title' | 'setup' | 'run', run: RunState | null): string[] {
  if (screen === 'title') return titleAssets(run);
  if (screen === 'setup') return setupAssets();
  return runAssets(run);
}

export function sheetAssets(
  kind: 'guide' | 'options' | 'pause' | 'runInfo' | 'deck' | 'enemyInspect' | 'cabinet',
  run: RunState | null,
  fresh: readonly Unlock[] = []
): string[] {
  if (kind === 'deck' && run) {
    const urls: string[] = [];
    const back = deckArtOf(run.deck);
    if (back) urls.push(back);
    for (const card of [...run.hand, ...run.drawPile, ...(run.discardPile ?? []), ...run.template]) {
      urls.push(...cardArtOf(card));
    }
    return urls;
  }
  if (kind === 'enemyInspect' && run) {
    return [enemyOf(run).art];
  }
  if (kind === 'cabinet') {
    return cabinetTabAssets(cabinetInitialTab(fresh));
  }
  return [];
}

let warmed = false;

/**
 * Warms all game artwork in small idle batches after initial render,
 * ordered by what the player is most likely to reach next.
 */
export function warmGameAssets(run: RunState | null = null) {
  if (warmed || typeof window === 'undefined') return;
  warmed = true;

  const seen = new Set<string>();
  const queue: string[] = [];
  const add = (list: Iterable<string>) => {
    for (const url of list) {
      if (!url || seen.has(url) || decoded.has(url)) continue;
      seen.add(url);
      queue.push(url);
    }
  };

  // Immediate next screens first, then combat essentials (enemies + cards), then shop/endings.
  add(runAssets(run));
  add(setupAssets());
  add(enemyUrls);
  add(cardUrls);
  add(curioUrls);
  add(tomeUrls);
  add(reagentUrls);
  add(eventUrls);
  add(endingUrls);

  let idx = 0;
  const schedule = (fn: () => void) => {
    const ric = (window as unknown as { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => void })
      .requestIdleCallback;
    if (ric) ric(fn, { timeout: 1200 });
    else window.setTimeout(fn, 120);
  };

  const pump = () => {
    if (activeBarriers > 0) {
      schedule(pump);
      return;
    }
    const end = Math.min(idx + 6, queue.length);
    for (; idx < end; idx++) void ensureImage(queue[idx]);
    if (idx < queue.length) schedule(pump);
  };

  if (queue.length) schedule(pump);
}
