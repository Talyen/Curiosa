import { CardRank, ElementType } from '../game/types';

export function ElementSvg({
  element,
  size = 20,
  className = '',
}: {
  element: ElementType;
  size?: number;
  className?: string;
}) {
  switch (element) {
    case 'fire':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M12.7 2.2c.4 3.2-1.9 5.3-3.1 7.1-1 1.5-1.2 3.1-.4 4.4.4-1.2 1.3-2 2.2-2.6-.2 1.8.8 3.2 2.1 4.2 1 .8 1.5 1.8 1.4 2.9-.1 1.3-1.2 2.4-2.8 2.6 3.5-.1 6.4-2.9 6.4-6.7 0-4.4-3.3-6.4-3.6-10.1-.6 1.1-1.3 1.7-2.2 2.1.4-1.4.4-2.7 0-3.9zM8.5 19.6c-1.8-1-3-2.9-3-5.2 0-2.7 1.7-5 3.6-7.2-.2 1.8.3 3.2 1.2 4.4-1.2 1.3-1.8 2.9-1.8 4.6 0 1.2.4 2.4 1.1 3.4-.4 0-.8 0-1.1 0z" />
        </svg>
      );
    case 'frost':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <path d="M12 2v20M4.93 6.5l14.14 11M19.07 6.5L4.93 17.5" />
          <path d="M9.5 4.5L12 7l2.5-2.5M9.5 19.5L12 17l2.5 2.5" />
          <path d="M5 10l2.5-.5L8 7M19 14l-2.5.5L16 17M19 10l-2.5-.5L16 7M5 14l2.5.5L8 17" />
        </svg>
      );
    case 'nature':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M19.8 3.2C13 3.4 6.5 6.8 4.4 13.7c-.6 2-.4 4.1.4 5.9l2.6-2.6c-.2-1.4.2-3 1.2-4.3 1.8-2.3 4.8-3.6 7.8-4.2-2.6 1.6-4.7 3.7-6.1 6.3-.9 1.6-1.3 3.1-1.2 4.3 2 .7 4.4.6 6.5-.5 4.3-2.2 5.9-7.9 4.2-15.4z" />
        </svg>
      );
    case 'arcane':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M12 1.8l2.5 7.4 7.7 2.8-7.7 2.8L12 22.2l-2.5-7.4L1.8 12l7.7-2.8L12 1.8z" />
        </svg>
      );
  }
}

export function FaceEmblemSvg({ rank, size = 46 }: { rank: CardRank; size?: number }) {
  switch (rank) {
    case 11: // Justicar — paladin shield & radiant blade
      return (
        <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
          <path d="M24 6l13 5v12c0 9-5.5 15-13 19-7.5-4-13-10-13-19V11l13-5z" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="2.3" strokeLinejoin="round" />
          <path d="M24 12v22M17 20h14" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );
    case 12: // Queen — graceful arched diadem
      return (
        <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
          <path d="M10 33c1-8 5-16 14-19 9 3 13 11 14 19H10z" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="2.3" strokeLinejoin="round" />
          <path d="M12 33l4-11 8 6 8-6 4 11" stroke="currentColor" strokeWidth="2.1" strokeLinejoin="round" />
          <circle cx="24" cy="11" r="2.6" fill="currentColor" />
          <rect x="10" y="34" width="28" height="4.5" rx="2" fill="currentColor" />
        </svg>
      );
    case 13: // King — grand royal crown
      return (
        <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
          <path d="M8 33L11 15l9 8 4-12 4 12 9-8 3 18H8z" fill="currentColor" fillOpacity="0.22" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" />
          <rect x="9" y="34" width="30" height="5" rx="2" fill="currentColor" />
          <circle cx="24" cy="10" r="2.2" fill="currentColor" />
        </svg>
      );
    case 14: // Archmage — arcane orb & crescent staff
      return (
        <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
          <circle cx="24" cy="17" r="7" fill="currentColor" fillOpacity="0.22" stroke="currentColor" strokeWidth="2.4" />
          <path d="M11 13c0 9.5 5.8 14.5 13 14.5S37 22.5 37 13" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M24 27.5V42M18 42h12" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M24 12.5l1.4 3.1 3.1 1.4-3.1 1.4L24 21.5l-1.4-3.1-3.1-1.4 3.1-1.4L24 12.5z" fill="currentColor" />
        </svg>
      );
    default:
      return null;
  }
}

export function EnemyCrestSvg({ enemyId, size = 36 }: { enemyId: string; size?: number }) {
  if (enemyId === 'obsidian-wyrm') {
    return (
      <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
        <path d="M20 4l7 8-4 5 11-4 3 10-10 4 3 9-10-4-10 4 3-9-10-4 3-10 11 4-4-5 7-8z" fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
      </svg>
    );
  }
  if (enemyId === 'frost-sentinel') {
    return (
      <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
        <polygon points="20,4 34,12 34,28 20,36 6,28 6,12" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="2" />
        <polygon points="20,11 27,20 20,29 13,20" fill="currentColor" fillOpacity="0.35" />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <path d="M10 14c0-5 4.5-9 10-9s10 4 10 9v9c0 6-4.5 11-10 12-5.5-1-10-6-10-12v-9z" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="2" />
      <path d="M14 19l4 2M26 19l-4 2M15 27c2.5-1.5 7.5-1.5 10 0" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
