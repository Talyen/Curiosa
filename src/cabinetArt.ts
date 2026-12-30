import details from './assets/cabinet/curios.json';
import { curioArtOf } from './components/CurioArt';

/** One Curio's painting taken apart: the thing, the place it stands in, and that place as a dim room. */
export interface CurioLayers {
  /** The thing alone, small and trimmed, as it stands among the others. */
  obj: string;
  /** The thing at full size, where it stands in the painting. */
  fig: string;
  /** The painting without it. */
  bg: string;
  room: string;
  /** Where the thing lies in the painting: left, top, width and height, each out of one. */
  box: number[];
  foot: number[];
  /** How far it grows to step past the top of its card. */
  rise: number;
  deep: string;
  bright: string;
  pale: string;
}

const files = import.meta.glob<string>('./assets/cabinet/*.webp', { eager: true, query: '?url', import: 'default' });
const paintings = import.meta.glob<string>('./assets/curios/*.webp', { eager: true, query: '?url', import: 'default' });
const plain = (url: string) => new URL(url, document.baseURI).pathname;
const nameOf = new Map(Object.entries(paintings).map(([path, url]) => [plain(url), path.slice('./assets/curios/'.length, -'.webp'.length)]));

const known = new Map<string, CurioLayers | undefined>();
export function curioLayers(id: string): CurioLayers | undefined {
  if (!known.has(id)) {
    const art = curioArtOf(id);
    const name = art ? nameOf.get(plain(art)) : undefined;
    const about = name ? (details as Record<string, Omit<CurioLayers, 'obj' | 'fig' | 'bg' | 'room'>>)[name] : undefined;
    const file = (layer: string) => files[`./assets/cabinet/${name}-${layer}.webp`] ?? '';
    known.set(id, about && { ...about, obj: file('obj'), fig: file('fig'), bg: file('bg'), room: file('room') });
  }
  return known.get(id);
}

/** All that a close look at one Curio draws. */
export const closeLook = (layers?: CurioLayers) => (layers ? [layers.fig, layers.bg, layers.room] : []);
