/**
 * Centralized image decode cache, state asset manifest, and idle warmer.
 * Every screen, phase, and dialog derives its required artwork from the same
 * state model the UI renders from, so transitions wait for decoded bitmaps.
 */
import { crateRoom, enemyRoomOf, eventRoomOf, reagentRoomOf } from './rooms';
import { quitGame } from './device';
import { HAND_EXAMPLES } from './handExamples';
import { closeLook, curioLayers } from './cabinetArt';
import { curioArtOf } from './components/CurioArt';
import { type CollectionArt, CURIO_SETS, type Place } from './collectionSets';
import { ELEMENT_LIST } from './game/data';
import type { Unlock } from './game/progress';
import type { ReagentId } from './game/reagents';
import { actBossOf, enemyOf, type RunState } from './game/run';
import { OMENS } from './game/rules';
import { DECKS } from './game/decks';
import type { CardSpec, DeckId, EventId, HandKind } from './game/types';

const boards = import.meta.glob<string>('./assets/tables/*.webp', { eager: true, query: '?url', import: 'default' });
const smallBoards = import.meta.glob<string>('./assets/tables/small/*.webp', { eager: true, query: '?url', import: 'default' });
/** A table as it lies in the Collection. The whole one is far too heavy to read them all. */
export const smallTableArt = (id: string) => smallBoards[`./assets/tables/small/${id}.webp`];
export const tableArt = (id?: string) => boards[`./assets/tables/${id}.webp`];

/** The card every treatment and pin is shown on. */
export const SAMPLE_CARD = { element: 'arcane', rank: 14 } as const;

const cardByKey = import.meta.glob<string>('./assets/cards/*.webp', { eager: true, query: '?url', import: 'default' });
const deckByKey = import.meta.glob<string>('./assets/decks/*.webp', { eager: true, query: '?url', import: 'default' });
const omenByKey = import.meta.glob<string>('./assets/omens/*.webp', { eager: true, query: '?url', import: 'default' });
const curioByKey = import.meta.glob<string>('./assets/curios/*.webp', { eager: true, query: '?url', import: 'default' });
/** Each Curio's painting in layers. They load as one is picked up. */
export const cabinetByKey = import.meta.glob<string>('./assets/cabinet/*.webp', { eager: true, query: '?url', import: 'default' });
const collectionByKey = import.meta.glob<string>('./assets/collection/*.webp', { eager: true, query: '?url', import: 'default' });
const setupByKey = import.meta.glob<string>('./assets/setup/*.webp', { eager: true, query: '?url', import: 'default' });
const tomeByKey = import.meta.glob<string>('./assets/tomes/*.webp', { eager: true, query: '?url', import: 'default' });
const reagentByKey = import.meta.glob<string>('./assets/reagents/*.webp', { eager: true, query: '?url', import: 'default' });
const eventByKey = import.meta.glob<string>('./assets/events/*.webp', { eager: true, query: '?url', import: 'default' });
export const keeperByKey = import.meta.glob<string>('./assets/keepers/*.webp', { eager: true, query: '?url', import: 'default' });
/** The shopkeeper's whole painting stays behind: only his layers are shown, and his room is made from it. */
const shopByKey = import.meta.glob<string>(['./assets/shop/*.webp', '!./assets/shop/shopkeeper.webp'], { eager: true, query: '?url', import: 'default' });
/** The layers of each boss that moves, cut from its painting by scripts/boss-layers.py. */
export const bossByKey = import.meta.glob<string>('./assets/bosses/*.webp', { eager: true, query: '?url', import: 'default' });
const bossSharedArt: string[] = [];
const bossLayersById = new Map<string, string[]>();
for (const [path, url] of Object.entries(bossByKey)) {
  const file = path.slice('./assets/bosses/'.length);
  if (file.startsWith('all-')) {
    bossSharedArt.push(url);
    continue;
  }
  const dash = file.indexOf('-');
  if (dash > 0) {
    // Keys like `blood-countess-body.webp` have multi-part boss IDs; index by all prefix segments ending at `-`.
    for (let i = dash; i !== -1; i = file.indexOf('-', i + 1)) {
      const prefix = file.slice(0, i);
      const list = bossLayersById.get(prefix);
      if (list) list.push(url);
      else bossLayersById.set(prefix, [url]);
    }
  }
}
/** What a boss is drawn from in battle besides its painting, so none of it arrives late. */
const bossLayerArt = (boss: string) => {
  const own = bossLayersById.get(boss);
  return own ? [...own, ...bossSharedArt] : [];
};
const enemyByKey = import.meta.glob<string>('./assets/enemies/*.webp', { eager: true, query: '?url', import: 'default' });

/** The pieces an enemy's ability moves its painting by. */
const partByKey = import.meta.glob<string>('./assets/enemies/parts/*.webp', { eager: true, query: '?url', import: 'default' });
const enemyPartsById = new Map<string, string[]>();
for (const [path, url] of Object.entries(partByKey)) {
  const file = path.slice('./assets/enemies/parts/'.length);
  for (let i = file.indexOf('-'); i !== -1; i = file.indexOf('-', i + 1)) {
    const prefix = file.slice(0, i);
    const list = enemyPartsById.get(prefix);
    if (list) list.push(url);
    else enemyPartsById.set(prefix, [url]);
  }
}
const enemyPartArt = (id: string) => enemyPartsById.get(id) ?? [];

/** What enemies do to cards, shared among them all, so every fight has the whole set ready. */
const effectByKey = import.meta.glob<string>('./assets/effects/*.webp', { eager: true, query: '?url', import: 'default' });

const menuByKey = import.meta.glob<string>('./assets/menu/*.webp', { eager: true, query: '?url', import: 'default' });

/** One layer of a painting the menu is dealt from. */
export const menuArt = (name: string) => menuByKey[`./assets/menu/${name}.webp`] ?? '';
const menuUrls = Object.values(menuByKey);
/** The pieces each menu painting moves by, besides its figure, scene and room. */
const MENU_PIECES: Record<string, string> = { 'frost-14': 'orca-', 'nature-14': 'walnut-', 'fire-13': 'flame', 'fire-14': 'eye-', 'arcane-12': 'queen-', 'nature-11': 'mantis-' };
const menuEntries = Object.entries(menuByKey).map(([path, url]) => [path.slice('./assets/menu/'.length), url] as const);
const menuPaintingCache = new Map<string, string[]>();
const menuPainting = (card: string) => {
  let urls = menuPaintingCache.get(card);
  if (!urls) {
    const piece = MENU_PIECES[card] ?? '?';
    urls = menuEntries.filter(([name]) => name.startsWith(`${card}-`) || name.startsWith(piece)).map(([, url]) => url);
    menuPaintingCache.set(card, urls);
  }
  return urls;
};

const cardUrls = Object.values(cardByKey);
const deckUrls = Object.values(deckByKey);
const omenUrls = Object.values(omenByKey);
const curioUrls = Object.values(curioByKey);
const tomeUrls = Object.values(tomeByKey);
const reagentUrls = Object.values(reagentByKey);
const eventUrls = Object.values(eventByKey);
const shopUrls = [...Object.values(shopByKey), ...Object.values(keeperByKey), crateRoom];
const enemyUrls = Object.values(enemyByKey);

/** The strip of painting behind a collection's name. */
export const bannerArt = (art: CollectionArt) => collectionByKey[`./assets/collection/${art}-banner.webp`] ?? '';
/** The dim painting around a piece with no place of its own. */
export const placeArt = (place: Place) => collectionByKey[`./assets/collection/${place}-room.webp`] ?? '';

/** What the Collection needs before it can be opened: every banner, what lies under the first, and the Curio in hand. */
export function collectionAssets(): string[] {
  return [
    ...Object.entries(collectionByKey).filter(([path]) => path.endsWith('-banner.webp')).map(([, url]) => url),
    ...closeLook(curioLayers(CURIO_SETS[0]!.curios[0]!)),
    ...CURIO_SETS[0]!.curios.map(curioArtOf).filter((u): u is string => Boolean(u)),
  ];
}

/** Pictures for the rehearsal's swatches. */
export const swatchArt = (i: number) => cardUrls[i] ?? '';

// Asset imports return paths, while new URL(...).href returns absolute URLs.
// Share one request and decode even when different screens use different forms.
const keys = new Map<string, string>();
/** Every screen asks about all its pictures, so each address is worked out once. */
const keyOf = (url: string) => {
  let key = keys.get(url);
  if (key === undefined) keys.set(url, key = new URL(url, import.meta.url).href);
  return key;
};
const decoded = new Set<string>();
const pending = new Map<string, Promise<void>>();
const images = new Map<string, HTMLImageElement>();
let activeBarriers = 0;

/** Keep distant artwork compressed until a screen or the next draw needs it. */
function loadImage(key: string, priority: 'low' | 'high') {
  const current = images.get(key);
  if (current) {
    if (priority === 'high') current.fetchPriority = priority;
    return current;
  }
  const img = new Image();
  img.fetchPriority = priority;
  images.set(key, img);
  img.onerror = () => images.delete(key);
  img.src = key;
  return img;
}

function loaded(img: HTMLImageElement): Promise<void> {
  if (img.complete) return Promise.resolve();
  return new Promise((resolve) => {
    const finish = () => {
      img.removeEventListener('load', finish);
      img.removeEventListener('error', finish);
      resolve();
    };
    img.addEventListener('load', finish);
    img.addEventListener('error', finish);
  });
}

/** A failed request lets the transition finish and can be retried later. */
function ensureImage(key: string): Promise<void> {
  const inflight = pending.get(key);
  if (inflight) return inflight;

  const img = loadImage(key, 'high');
  const task = loaded(img).then(async () => {
    if (!img.naturalWidth) return;
    await img.decode?.();
    decoded.add(key);
  }).catch(() => {}).finally(() => pending.delete(key));
  pending.set(key, task);
  return task;
}

/** Resolves once every URL is decoded (or after timeoutMs as a safety ceiling). */
export function ensureImages(urls: Iterable<string | undefined | null>, timeoutMs = 1500): Promise<void> {
  const todo = new Set<Promise<void>>();
  if (typeof Image === 'undefined') return Promise.resolve();
  for (const url of urls) {
    if (!url) continue;
    const key = keyOf(url);
    if (!decoded.has(key)) todo.add(ensureImage(key));
  }
  if (!todo.size) return Promise.resolve();
  const all = Promise.all(todo).then(() => {});
  activeBarriers += 1;
  let timer: number | undefined;
  return (timeoutMs <= 0 || typeof window === 'undefined'
    ? all
    : Promise.race([
        all,
        new Promise<void>((resolve) => { timer = window.setTimeout(resolve, timeoutMs); }),
      ])
  ).finally(() => {
    if (timer !== undefined) window.clearTimeout(timer);
    activeBarriers -= 1;
  });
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
    if (url && !decoded.has(keyOf(url))) missing.push(url);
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

export const cardArtOf = (card: Pick<CardSpec, 'element' | 'rank' | 'treatment'>): string[] => {
  if (card.treatment === 'chimera') {
    return ELEMENT_LIST.map((el) => cardByKey[`./assets/cards/${el}-${card.rank}.webp`]).filter((u): u is string => Boolean(u));
  }
  const url = cardByKey[`./assets/cards/${card.element}-${card.rank}.webp`];
  return url ? [url] : [];
};

/** One layer of a deck's back, its room or an Omen's scene, on New Run. */
export const setupArt = (name: string) => setupByKey[`./assets/setup/${name}.webp`] ?? '';
const isDeckPart = (path: string) => DECKS.some(({ id }) => path.includes(`/${id}-`));
/** A deck held up large, in the parts it moves by. */
export const setupDeckAssets = (deck: DeckId) => Object.entries(setupByKey).filter(([path]) => path.includes(`/${deck}-`)).map(([, url]) => url);
/** What each Omen brings to the table. */
export const omenSceneAssets = () => Object.entries(setupByKey).filter(([path]) => !isDeckPart(path)).map(([, url]) => url);

export const deckArtOf = (deck: DeckId) => deckByKey[`./assets/decks/${deck}.webp`];
export const tomeArtOf = (kind: HandKind) => tomeByKey[`./assets/tomes/${kind}.webp`];
const reagentArtOf = (id: ReagentId) => reagentByKey[`./assets/reagents/${id}.webp`];
/** The dice table is met with its dice cut out, so that they can roll. */
const eventPartsOf = (id: EventId) => (id === 'dice-table' ? ['dice-table-bare', 'dice-faces'] : [id]).map((part) => eventByKey[`./assets/events/${part}.webp`]);

export const omenArtOf = (level: number) => omenByKey[`./assets/omens/${OMENS[level - 1]?.name.toLowerCase().replaceAll(' ', '-')}.webp`];
export const unlockArtOf = ({ kind, id }: Pick<Unlock, 'kind' | 'id'>) => (kind === 'curio' ? curioArtOf(id)
  : kind === 'reagent' ? reagentArtOf(id as ReagentId)
  : kind === 'deck' ? deckArtOf(id as DeckId)
  : kind === 'table' ? tableArt(id)
  : kind === 'omen' ? omenArtOf(Number(id)) : undefined);

/** The title's hand: Continue, New Run, the Collection, How to Play and Options, and Quit in a window that can. */
export function titleAssets(run: RunState | null): string[] {
  const cards = [...(run && ['playing', 'shop', 'victory'].includes(run.phase) ? ['frost-14'] : []), 'nature-14', 'fire-2', 'arcane-12', 'nature-11', ...(quitGame ? ['fire-13'] : [])];
  return [menuArt('stroke'), ...cards.flatMap(menuPainting)];
}

/** What New Run needs to open on a deck, and on the Omen it was last played with. */
export function setupAssets(deck: DeckId, omen: number): string[] {
  return [...deckUrls, ...omenUrls, ...setupDeckAssets(deck), ...(omen ? omenSceneAssets() : [])];
}

export function runAssets(run: RunState | null): string[] {
  if (!run) return [];
  const urls: string[] = [];
  const push = (url?: string) => { if (url) urls.push(url); };

  push(deckArtOf(run.deck));
  for (const relic of run.relics) push(curioArtOf(relic.id));
  for (const reagent of run.satchel) { push(reagentArtOf(reagent)); if (run.phase === 'shop') push(reagentRoomOf(reagent)); }

  if (run.opening) {
    urls.push(...shopUrls);
    for (const id of run.opening) push(curioArtOf(id));
  } else if (run.phase === 'playing') {
    push(enemyOf(run).art);
    push(enemyRoomOf(enemyOf(run).art));
    urls.push(...bossLayerArt(enemyOf(run).id), ...enemyPartArt(enemyOf(run).id), ...Object.values(effectByKey));
    for (const card of run.hand) urls.push(...cardArtOf(card));
  } else if (run.phase === 'shop') {
    urls.push(...shopUrls);
    for (const relic of run.shopRelics) if (relic) push(curioArtOf(relic.id));
    for (const relic of run.crate?.items ?? []) push(curioArtOf(relic.id));
    for (const id of run.crate?.reagents ?? []) push(reagentArtOf(id));
    for (const kind of run.crate?.tomes ?? []) push(tomeArtOf(kind));
    for (const offer of run.apothecary) push(reagentArtOf(offer.reagent));
    for (const offer of run.shrineOffers) push(tomeArtOf(offer.patternKey));
    for (const card of run.shopSample ?? []) urls.push(...cardArtOf(card));
    if (run.specimen) urls.push(...cardArtOf(run.specimen.card));
    if (run.event) { for (const part of eventPartsOf(run.event)) push(part); push(eventRoomOf(run.event)); }
    for (const id of run.trophy ?? []) push(reagentArtOf(id));
    if (run.trophy) { push(enemyOf(run).art); push(enemyRoomOf(enemyOf(run).art)); }
    const nextEnemy = run.encounters[run.encounterIndex + 1];
    if (nextEnemy) { push(nextEnemy.art); push(enemyRoomOf(nextEnemy.art)); urls.push(...bossLayerArt(nextEnemy.id), ...enemyPartArt(nextEnemy.id), ...Object.values(effectByKey)); }
    const boss = actBossOf(run);
    if (boss) push(boss.art);
  } else if (run.phase === 'victory' || run.phase === 'defeat') {
    for (const enemy of run.encounters.slice(0, run.encounterIndex + 1)) push(enemy.art);
    if (run.phase === 'victory') urls.push(...bossLayerArt(enemyOf(run).id).filter((url) => url.includes('-sky')));
    for (const unlock of run.unlocks) push(unlockArtOf(unlock));
    for (const card of (run.winningHand ?? run.losingHand)?.cards ?? []) urls.push(...cardArtOf(card));
  }

  return urls;
}

/** A hand's Tome, and the cards on the other side of it. */
export const handLevelAssets = (kind: HandKind) =>
  [tomeArtOf(kind), ...HAND_EXAMPLES[kind].flatMap(([rank, element, idle]) => (idle ? [] : cardArtOf({ rank, element })))];

/** Non-blocking lookahead assets warmed in the background after a fight begins. */
export function runAheadAssets(run: RunState | null): string[] {
  if (!run || run.phase !== 'playing') return [];
  // The first fight waits behind the first Curios.
  if (run.opening) return runAssets({ ...run, opening: undefined });
  const urls: string[] = [];
  for (const card of run.drawPile.slice(0, 8)) urls.push(...cardArtOf(card));
  return urls;
}

/** Everything This Run shows: who has been met, the whole deck, and what is carried. */
export function overviewAssets(run: RunState): string[] {
  const boss = actBossOf(run);
  return [
    menuArt('fire-14-room'),
    ...run.encounters.slice(0, run.encounterIndex + 1).map((e) => e.art),
    ...(boss ? [boss.art] : []),
    ...run.relics.map((r) => curioArtOf(r.id)).filter((u): u is string => Boolean(u)),
    ...omenUrls,
    ...sheetAssets('deck', run),
  ];
}

export function sheetAssets(
  kind: 'guide' | 'options' | 'pause' | 'runInfo' | 'deck' | 'enemyInspect' | 'collection',
  run: RunState | null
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
  // A painting never lands with half of itself missing.
  if (kind === 'pause') return [...menuUrls, ...(run ? [deckArtOf(run.deck) ?? ''] : [])];
  if (kind === 'guide') return menuPainting('arcane-12');
  if (kind === 'options') return menuPainting('nature-11');
  if (kind === 'runInfo' && run) return overviewAssets(run);
  if (kind === 'enemyInspect' && run) {
    return [enemyOf(run).art];
  }
  if (kind === 'collection') {
    return collectionAssets();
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

  const queue = [...new Set([
    ...runAssets(run), ...menuUrls, ...deckUrls, ...omenUrls, ...Object.values(setupByKey), ...enemyUrls, ...cardUrls, ...curioUrls,
    ...shopUrls, ...tomeUrls, ...reagentUrls, ...eventUrls,
  ].map(keyOf))];

  let idx = 0;
  const schedule = (fn: () => void) => {
    const ric = (window as unknown as { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => void })
      .requestIdleCallback;
    if (ric) ric(fn, { timeout: 1200 });
    else window.setTimeout(fn, 120);
  };

  const pump = async () => {
    if (activeBarriers > 0) {
      window.setTimeout(() => schedule(pump), 120);
      return;
    }
    // Idle callbacks can run much faster than the network. Leave connections
    // free for a press and wait for this batch before scheduling another.
    const batch: Promise<void>[] = [];
    while (idx < queue.length && batch.length < 3) {
      const key = queue[idx++];
      if (key && !images.has(key)) batch.push(loaded(loadImage(key, 'low')));
    }
    await Promise.all(batch);
    if (idx < queue.length) schedule(pump);
  };

  if (queue.length) schedule(pump);
}
