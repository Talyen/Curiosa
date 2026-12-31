import type { CSSProperties } from 'react';
import type { CardSpec } from '../game/types';
import { CardFace } from './CardFace';
import { elementVars } from './PlayingCard';

type Shown = Pick<CardSpec, 'rank' | 'element'> & Partial<Pick<CardSpec, 'treatment' | 'cracked'>> & {
  /** Played, so it stands above those kept in hand. */
  played?: boolean;
};

/** What each word looks like on the table. */
const EXAMPLES: Record<string, readonly Shown[]> = {
  Solo: [{ rank: 14, element: 'arcane' }],
  Face: [{ rank: 11, element: 'fire' }, { rank: 12, element: 'nature' }, { rank: 13, element: 'frost' }],
  Pure: [{ rank: 3, element: 'frost' }, { rank: 7, element: 'frost' }, { rank: 12, element: 'frost' }],
  Held: [{ rank: 4, element: 'nature' }, { rank: 9, element: 'arcane', played: true }, { rank: 7, element: 'fire' }],
  Streak: [{ rank: 4, element: 'fire' }, { rank: 4, element: 'nature' }],
  Crystal: [{ rank: 7, element: 'fire', treatment: 'crystal' }, { rank: 7, element: 'fire', treatment: 'crystal', cracked: true }],
  Talisman: [{ rank: 13, element: 'frost', treatment: 'talisman' }],
};

/** A word shown on real cards, beside what it means. The meaning says it all, so they are only a picture. */
export function KeywordCards({ term }: { term: string }) {
  const cards = EXAMPLES[term];
  if (!cards) return null;
  return (
    <span className="meaning-cards" aria-hidden="true" data-apart={cards.length === 2 || undefined}>
      {cards.map((shown, i) => {
        const { played: _, ...face } = shown;
        const card: CardSpec = { uid: `${term}-${i}`, ...face };
        return (
          <span key={i} className={`p-card is-deck-preview ${card.rank >= 11 ? 'is-face' : ''} ${shown.played ? 'is-played' : ''}`} style={{ ...elementVars(card), '--i': i } as CSSProperties}>
            <CardFace card={card} preview />
          </span>
        );
      })}
    </span>
  );
}
