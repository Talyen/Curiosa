/**
 * Idle-priority asset preloader so card fronts, shop illustrations, and ending
 * screens are already decoded before transitions.
 */

const cardUrls = Object.values(
  import.meta.glob<string>('./assets/cards/*.webp', { eager: true, query: '?url', import: 'default' })
);
const shopUrls = [
  ...Object.values(import.meta.glob<string>('./assets/decks/*.webp', { eager: true, query: '?url', import: 'default' })),
  ...Object.values(import.meta.glob<string>('./assets/omens/*.webp', { eager: true, query: '?url', import: 'default' })),
  ...Object.values(import.meta.glob<string>('./assets/curios/*.webp', { eager: true, query: '?url', import: 'default' })),
  ...Object.values(import.meta.glob<string>('./assets/tomes/*.webp', { eager: true, query: '?url', import: 'default' })),
  ...Object.values(import.meta.glob<string>('./assets/reagents/*.webp', { eager: true, query: '?url', import: 'default' })),
  ...Object.values(import.meta.glob<string>('./assets/events/*.webp', { eager: true, query: '?url', import: 'default' })),
  ...Object.values(import.meta.glob<string>('./assets/endings/*.webp', { eager: true, query: '?url', import: 'default' })),
];

/** Pictures for the rehearsal's swatches. */
export const swatchArt = (i: number) => cardUrls[i];

const images = new Map<string, HTMLImageElement>();

export function preloadImage(url: string) {
  if (!url || images.has(url) || typeof Image === 'undefined') return;
  const img = new Image();
  images.set(url, img);
  img.decoding = 'async';
  img.src = url;
}

/** Fetches everything a run can show, for the loading screen. It gives up waiting after `limit`, and the rest follows. */
export function loadGameAssets(limit: number): Promise<void> {
  const loads = [...cardUrls, ...shopUrls].map((url) => {
    preloadImage(url);
    const img = images.get(url);
    return !img || img.complete ? null : new Promise<void>((r) => { img.onload = img.onerror = () => r(); });
  });
  return Promise.race([Promise.all(loads).then(() => {}), new Promise<void>((r) => window.setTimeout(r, limit))]);
}

let warmed = false;

/** Warms card, shop, and ending artwork in small idle batches after initial render. */
export function warmGameAssets() {
  if (warmed || typeof window === 'undefined') return;
  warmed = true;
  const queue = [...cardUrls, ...shopUrls];
  let idx = 0;

  const schedule = (fn: () => void) => {
    const ric = (window as unknown as { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => void })
      .requestIdleCallback;
    if (ric) ric(fn, { timeout: 1200 });
    else window.setTimeout(fn, 120);
  };

  const pump = () => {
    const end = Math.min(idx + 6, queue.length);
    for (; idx < end; idx++) preloadImage(queue[idx]);
    if (idx < queue.length) schedule(pump);
  };

  schedule(pump);
}
