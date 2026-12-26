import { useEffect, useMemo, useRef } from 'react';
import { swell } from '../flight';
import { ELEMENT_LIST, ELEMENTS } from '../game/data';
import type { CardRank, CardSpec, DeckId, ElementType } from '../game/types';
import { ElementSvg } from './FantasyArt';
import { Tooltip } from './Tooltip';

const MATRIX_RANKS: CardRank[] = [14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2];
const rankShort = (r: CardRank) => (r === 14 ? 'A' : r === 13 ? 'K' : r === 12 ? 'Q' : r === 11 ? 'J' : String(r));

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
    const matrix: Record<ElementType, Partial<Record<CardRank, number>>> = {
      fire: {},
      frost: {},
      nature: {},
      arcane: {},
    };
    let treated = 0;
    let pinned = 0;
    let fossils = 0;
    let chimeras = 0;
    for (const c of cards) {
      if (c.treatment === 'fossil') {
        fossils += 1;
      } else if (c.treatment === 'chimera') {
        chimeras += 1;
      } else {
        byEl[c.element] += 1;
        matrix[c.element][c.rank] = (matrix[c.element][c.rank] ?? 0) + 1;
      }
      if (c.treatment) treated += 1;
      if (c.pin) pinned += 1;
    }
    return { byEl, matrix, treated, pinned, fossils, chimeras };
  }, [cards]);

  const button = (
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

  if (!summary) return button;
  return (
    <Tooltip
      triggerMode="hover"
      preferred="top"
      omitAriaDescription
      content={
        <div className="deck-peek-tip">
          <div className="deck-peek-head">{of === null ? `${count} cards` : `${count} / ${of} left`}</div>
          <div className="deck-peek-matrix" aria-hidden="true">
            <span />
            {MATRIX_RANKS.map((r) => (
              <span key={r} className="deck-peek-rank">{rankShort(r)}</span>
            ))}
            <span />
            {ELEMENT_LIST.map((el) => (
              <div key={el} className="deck-peek-row">
                <span className="deck-peek-suit-icon" style={{ color: ELEMENTS[el].color }}>
                  <ElementSvg element={el} size={12} />
                </span>
                {MATRIX_RANKS.map((r) => {
                  const n = summary.matrix[el][r] ?? 0;
                  return (
                    <span
                      key={r}
                      className={`deck-peek-cell ${n > 0 ? 'has-card' : ''} ${n > 1 ? 'is-multi' : ''}`}
                      style={n > 0 ? { color: ELEMENTS[el].color } : undefined}
                    >
                      {n > 1 ? n : n === 1 ? '1' : ''}
                    </span>
                  );
                })}
                <span className="deck-peek-total" style={{ color: ELEMENTS[el].color }}>{summary.byEl[el]}</span>
              </div>
            ))}
          </div>
          {(summary.treated > 0 || summary.pinned > 0) && (
            <div className="deck-peek-meta">
              {summary.treated > 0 && <span>{summary.treated} treated</span>}
              {summary.pinned > 0 && <span>{summary.pinned} pinned</span>}
              {summary.fossils > 0 && <span>{summary.fossils} fossil</span>}
              {summary.chimeras > 0 && <span>{summary.chimeras} chimera</span>}
            </div>
          )}
        </div>
      }
    >
      {button}
    </Tooltip>
  );
}
