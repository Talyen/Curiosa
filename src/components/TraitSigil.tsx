import type { TraitId } from '../game/types';

/** One mark per trait, drawn like the marks on what an opponent does next, so both read as its own. */
const MARKS: Record<TraitId, string> = {
  // A drop, taken in
  mending: 'M10 3.2c2.8 3.5 4.8 6 4.8 8.6a4.8 4.8 0 0 1-9.6 0c0-2.6 2-5.1 4.8-8.6zM10 9.4v4.4M7.8 11.6h4.4',
  // A helm
  armored: 'M4.6 16V9.2a5.4 5.4 0 0 1 10.8 0V16h-3.6v-4.4H8.2V16zM10 3.8v4',
  // Two arrows trading places
  shifting: 'M3.8 7.2h11.4M12.6 4.6l2.6 2.6-2.6 2.6M16.2 12.8H4.8M7.4 10.2l-2.6 2.6 2.6 2.6',
  // A Queen's crown
  embrace: 'M4 14.4V7.2l3.2 2.7L10 4.8l2.8 5.1L16 7.2v7.2zM4 17.2h12',
  // A flake of snow
  snowfall: 'M10 3v14M3.9 6.5l12.2 7M16.1 6.5l-12.2 7',
  // Claws, drawn down
  ravenous: 'M5.6 3.4c.5 5-.3 9-1.9 12.4M10.8 3.4c.5 5.2-.3 9.4-1.9 13.2M16 3.4c.5 5-.3 9-1.9 12.4',
  // A boulder at the foot of a slope
  rockslide: 'M2.8 3.4L7 9.4M6.4 13.4l1.4-4 3.8-1.8 3.8 2 1.2 3.8-2.2 3.2H8.2zM2.8 17.2h14.4',
};

export function TraitSigil({ id, size = 17 }: { id: TraitId; size?: number }) {
  return (
    <svg viewBox="0 0 20 20" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={1.75}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={MARKS[id]} />
    </svg>
  );
}
