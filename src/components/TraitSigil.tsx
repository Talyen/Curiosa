import type { TraitId } from '../game/types';

/** One mark per trait, drawn like the marks on what an opponent does next, so both read as its own. */
const MARKS: Record<TraitId, string> = {
  // A shield
  warded: 'M10 3.2l5.8 2.1v4.6c0 3.4-2.4 5.7-5.8 7-3.4-1.3-5.8-3.6-5.8-7V5.3z',
  // A drop, taken in
  mending: 'M10 3.2c2.8 3.5 4.8 6 4.8 8.6a4.8 4.8 0 0 1-9.6 0c0-2.6 2-5.1 4.8-8.6zM10 9.4v4.4M7.8 11.6h4.4',
  // Walls closing in
  crowding: 'M3.4 4v12M16.6 4v12M5.8 10h3M7.2 8l2 2-2 2M14.2 10h-3M12.8 8l-2 2 2 2',
  // It keeps coming
  relentless: 'M4 5l5 5-5 5M10 5l5 5-5 5',
  // Gone from sight
  elusive: 'M3 10c2-3.2 4.3-4.8 7-4.8s5 1.6 7 4.8c-2 3.2-4.3 4.8-7 4.8S5 13.2 3 10zM4.5 16l11-12',
  // Scales
  'thick-hide': 'M3.2 5.4h13.6M3.2 5.4c0 4.4 4.5 4.4 4.5 0 0 4.4 4.6 4.4 4.6 0 0 4.4 4.5 4.4 4.5 0M5.5 9.4c0 4.4 4.5 4.4 4.5 0 0 4.4 4.5 4.4 4.5 0M7.7 13.2c0 4.2 4.6 4.2 4.6 0',
  // A helm
  armored: 'M4.6 16V9.2a5.4 5.4 0 0 1 10.8 0V16h-3.6v-4.4H8.2V16zM10 3.8v4',
  // A crown, struck out
  dull: 'M4.2 14.6V7l3.1 2.8L10 4.6l2.7 5.2L15.8 7v7.6zM3.4 17L16.6 3.4',
  // Mult, brought down
  austere: 'M3.6 6l5.6 5.6M9.2 6l-5.6 5.6M14.2 4.4v10.8M11.6 12.6l2.6 2.6 2.6-2.6',
  // Two arrows trading places
  shifting: 'M3.8 7.2h11.4M12.6 4.6l2.6 2.6-2.6 2.6M16.2 12.8H4.8M7.4 10.2l-2.6 2.6 2.6 2.6',
  // Never the same again
  fickle: 'M15.8 10a5.8 5.8 0 1 1-1.9-4.3M14.4 2.8v3.3h-3.3M7.8 7.8l4.4 4.4M12.2 7.8l-4.4 4.4',
  // Five, as on a die
  exacting: 'M6 6h.01M14 6h.01M10 10h.01M6 14h.01M14 14h.01',
  // Lightning
  volatile: 'M11.4 2.8L5.2 11.2h4.6l-1.2 6 6.2-8.4h-4.6z',
  // Louder and louder
  crescendo: 'M4.4 15.6v-2.4M8.1 15.6v-5M11.9 15.6V7.8M15.6 15.6V4.6',
};

export function TraitSigil({ id, size = 17 }: { id: TraitId; size?: number }) {
  return (
    <svg viewBox="0 0 20 20" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={id === 'exacting' ? 3 : 1.75}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={MARKS[id]} />
    </svg>
  );
}
