import places from './assets/bosses/layers.json';
import { bossByKey } from './preload';

export const bossLayer = (boss: string, layer: string) => bossByKey[`./assets/bosses/${boss}-${layer}.webp`] ?? '';

/** Where one layer lies in its painting, as percentages: left, top, width and height. */
export const bossLayerPlace = (boss: string, layer: string) =>
  (places as unknown as Record<string, Record<string, [number, number, number, number]>>)[boss]?.[layer] ?? [0, 0, 100, 100] as const;

export const bossMoves = (boss: string) => boss in places;
