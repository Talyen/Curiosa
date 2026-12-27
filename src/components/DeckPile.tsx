import { useEffect, useRef } from 'react';
import { swell } from '../flight';
import type { DeckId, ElementType } from '../game/types';

interface DeckPileProps {
  deckId: DeckId;
  /** Lodestone's element for this run. */
  element?: ElementType;
  count: number;
  /** Cards the pile started with, or null between fights. */
  of: number | null;
  onOpen: () => void;
}

/** The deck itself, face down on the felt. Cards are dealt from it, and it opens to be read. */
export function DeckPile({ deckId, element, count, of, onOpen }: DeckPileProps) {
  // The pile thins as cards leave it.
  const layers = count === 0 ? 0 : Math.max(1, Math.round((count / Math.max(count, of ?? count)) * 4));
  // It gives a little as cards are drawn from it.
  const stack = useRef<HTMLSpanElement>(null);
  const last = useRef(count);
  useEffect(() => {
    if (count < last.current) swell(stack.current, 0.92);
    last.current = count;
  }, [count]);

  return (
    <button
      type="button"
      className="deck-pile"
      data-linger="deck"
      data-deck-pile
      onClick={onOpen}
      aria-label={of === null ? `Deck, ${count} cards` : `Deck, ${count} of ${of} cards left to draw`}
    >
      <span ref={stack} className="deck-pile-stack" data-kept="deck" aria-hidden="true">
        {Array.from({ length: layers }, (_, i) => (
          <span key={i} className={`deck-back is-${deckId}`} data-element={element} style={{ '--layer': i } as React.CSSProperties} />
        ))}
      </span>
      <span className="deck-pile-count" aria-hidden="true">{count}</span>
    </button>
  );
}
