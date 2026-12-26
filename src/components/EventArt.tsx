import type { EventId } from '../game/types';

const portraits = import.meta.glob<string>('../assets/events/*.webp', {
  eager: true, query: '?url', import: 'default',
});

/** Whoever strikes the bargain, on the event screen and later under This Run. */
export function EventArt({ id }: { id: EventId }) {
  const portrait = portraits[`../assets/events/${id}.webp`];
  return portrait ? <img className="card-illustration" src={portrait} alt="" decoding="sync" draggable={false} /> : null;
}
