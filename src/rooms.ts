import type { EventId } from './game/types';

const eventRooms = import.meta.glob<string>('./assets/events/rooms/*.webp', { eager: true, query: '?url&no-inline', import: 'default' });
const enemyRooms = import.meta.glob<string>('./assets/enemies/rooms/*.webp', { eager: true, query: '?url&no-inline', import: 'default' });
const enemyArt = import.meta.glob<string>('./assets/enemies/*.webp', { eager: true, query: '?url', import: 'default' });

const fileOf = (url: string) => url.split('/').at(-1)!.split('?')[0]!;
/** An enemy knows its painting only by address, so its room is found by the same name. */
const byPainting = new Map(Object.entries(enemyArt).map(([key, url]) => [fileOf(url), enemyRooms[key.replace('enemies/', 'enemies/rooms/')]]));

/** The dim room each painting makes, from scripts/rooms.py. */
export const eventRoomOf = (id: EventId) => eventRooms[`./assets/events/rooms/${id}.webp`];
export const enemyRoomOf = (art: string) => byPainting.get(fileOf(art));
