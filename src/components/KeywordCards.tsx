import type { CSSProperties } from 'react';
import { REAGENTS, type ReagentId } from '../game/reagents';
import type { CardRank, CardSpec } from '../game/types';
import { CardFace } from './CardFace';
import { elementVars } from './PlayingCard';

type Shown = Pick<CardSpec, 'rank' | 'element'> & Partial<Pick<CardSpec, 'treatment' | 'cracked' | 'pin'>> & {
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
  return cards ? <Row name={term} cards={cards} /> : null;
}

function Row({ name, cards }: { name: string; cards: readonly Shown[] }) {
  return (
    <span className="meaning-cards" aria-hidden="true" data-apart={cards.length === 2 || undefined}>
      {cards.map((shown, i) => {
        const { played: _, ...face } = shown;
        const card: CardSpec = { uid: `${name}-${i}`, ...face };
        return (
          <span key={i} className={`p-card is-deck-preview ${card.rank >= 11 ? 'is-face' : ''} ${shown.played ? 'is-played' : ''}`} style={{ ...elementVars(card), '--i': i } as CSSProperties}>
            <CardFace card={card} preview />
          </span>
        );
      })}
    </span>
  );
}

const PLAIN: Shown = { rank: 7, element: 'nature' };
/** A plain card, and what this makes of it. Nothing for what takes cards away, doubles them or needs two. */
function madeBy(id: ReagentId): Shown | null {
  const { effect } = REAGENTS[id];
  switch (effect.kind) {
    case 'infuse': return { ...PLAIN, element: effect.element };
    case 'whet': return { ...PLAIN, rank: (PLAIN.rank + 1) as CardRank };
    case 'treat': return { ...PLAIN, treatment: effect.treatment };
    case 'pin': return { ...PLAIN, pin: effect.pin };
    default: return null;
  }
}

/** What a reagent does, seen on a card before and after. */
export function ReagentCards({ id }: { id: ReagentId }) {
  const made = madeBy(id);
  const from = made?.element === 'nature' && REAGENTS[id].effect.kind === 'infuse' ? { ...PLAIN, element: 'fire' as const } : PLAIN;
  return made && <span className="reagent-cards"><Row name={id} cards={[from, made]} /></span>;
}
