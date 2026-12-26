import { useEffect, useMemo, useRef } from 'react';
import { swell } from '../flight';
import { ELEMENT_LIST, ELEMENTS } from '../game/data';
import type { CardSpec, DeckId, ElementType } from '../game/types';
import { ElementSvg } from './FantasyArt';
import { Tooltip } from './Tooltip';

interface DeckPileProps {
  deckId: DeckId;
  /** Lodestone's element for this run. */
  element?: ElementType;
  count: number;
  /** Cards the pile started with, or null between fights. */
  of: number | null;
  /** Remaining cards in the draw pile (or full deck in the shop), for the quick-peek tooltip. */
  cards?: CardSpec[];
  onOpen: () => void;
}

/** The deck itself, face down on the felt. Cards are dealt from it, and it opens to be read. */
export function DeckPile({ deckId, element, count, of, cards, onOpen }: DeckPileProps) {
  // The pile thins as cards leave it.
  const layers = count === 0 ? 0 : Math.max(1, Math.round((count / Math.max(count, of ?? count)) * 4));
  // It gives a little as cards are drawn from it.
  const stack = useRef<HTMLSpanElement>(null);
  const last = useRef(count);
  useEffect(() => {
    if (count < last.current) swell(stack.current, 0.92);
    last.current = count;
  }, [count]);

  const summary = useMemo(() => {
    if (!cards?.length) return null;
    const byEl: Record<ElementType, number> = { fire: 0, frost: 0, nature: 0, arcane: 0 };
    let treated = 0;
    let pinned = 0;
    for (const c of cards) {
      if (c.treatment !== 'fossil' && c.treatment !== 'chimera') byEl[c.element] += 1;
      if (c.treatment) treated += 1;
      if (c.pin) pinned += 1;
    }
    return { byEl, treated, pinned };
  }, [cards]);

  const button = (
    <button
      type="button"
      className="deck-pile"
      data-deck-pile
      onClick={onOpen}
      aria-label={of === null ? `Deck, ${count} cards` : `Deck, ${count} of ${of} cards left to draw`}
    >
      <span ref={stack} className="deck-pile-stack" aria-hidden="true">
        {Array.from({ length: layers }, (_, i) => (
          <span key={i} className={`deck-back is-${deckId}`} data-element={element} style={{ '--layer': i } as React.CSSProperties} />
        ))}
      </span>
      <span className="deck-pile-count" aria-hidden="true">{count}</span>
    </button>
  );

  if (!summary) return button;
  return (
    <Tooltip
      triggerMode="hover"
      preferred="top"
      omitAriaDescription
      content={
        <div className="deck-peek-tip">
          <div className="deck-peek-head">{of === null ? `${count} cards in deck` : `${count} of ${of} left to draw`}</div>
          <div className="deck-peek-suits">
            {ELEMENT_LIST.map((el) => (
              <span key={el} className="deck-peek-suit" style={{ color: ELEMENTS[el].color }}>
                <ElementSvg element={el} size={13} />
                <span>{summary.byEl[el]}</span>
              </span>
            ))}
          </div>
          {(summary.treated > 0 || summary.pinned > 0) && (
            <div className="deck-peek-meta">
              {summary.treated > 0 && <span>{summary.treated} treated</span>}
              {summary.pinned > 0 && <span>{summary.pinned} pinned</span>}
            </div>
          )}
        </div>
      }
    >
      {button}
    </Tooltip>
  );
}
