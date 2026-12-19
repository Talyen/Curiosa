import { useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { ELEMENTS } from '../game/data';
import { sortHand } from '../game/run';
import { cardChanges } from '../game/treatments';
import type { CardSpec, DeckId } from '../game/types';
import { CardFace } from './CardFace';
import { cardName } from './PlayingCard';
import { RichEffectText } from './RichEffectText';
import { Tooltip } from './Tooltip';
import { useModalDialog } from './useModalDialog';

interface DeckDialogProps {
  open: boolean;
  onClose: () => void;
  deck: (CardSpec & { id?: string })[];
  deckId?: DeckId;
  /** Between fights, the whole deck rather than what is left to draw. */
  whole?: boolean;
  hasKiln?: boolean;
}

const CARDS_PER_PAGE = 12;

export function DeckDialog({ open, onClose, deck, deckId, whole = false, hasKiln = false }: DeckDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [page, setPage] = useState(0);
  const dialogProps = useModalDialog(dialogRef, open, onClose, () => setPage(0));

  const sortedDeck = useMemo(() => sortHand(deck, 'element'), [deck]);

  const totalPages = Math.max(1, Math.ceil(sortedDeck.length / CARDS_PER_PAGE));
  const safePage = Math.min(page, totalPages - 1);
  const visibleCards = sortedDeck.slice(
    safePage * CARDS_PER_PAGE,
    (safePage + 1) * CARDS_PER_PAGE
  );

  // What was done to the cards on this page, each explained once.
  const legend = [...new Map(visibleCards.flatMap((c) => cardChanges(c, deckId, hasKiln)).map((c) => [c.name, c.rule]))];

  return (
    <dialog
      ref={dialogRef}
      className="guide-dialog deck-cards-dialog"
      aria-labelledby="deck-dialog-title"
      {...dialogProps}
    >
      <div className="guide-dialog-inner">
        <div className="guide-header">
          <h1 id="deck-dialog-title" className="guide-title">
            {whole ? 'Your Deck' : 'Remaining Deck'} ({deck.length})
          </h1>
          <form method="dialog">
            <button type="submit" className="icon-close-btn" aria-label="Close deck" autoFocus>
              <X size={18} />
            </button>
          </form>
        </div>

        <div className="guide-body">
          {visibleCards.length === 0 ? (
            <p className="deck-empty-note">
              {whole ? 'Your deck is empty.' : 'Draw pile is empty — shuffles on the next draw.'}
            </p>
          ) : (
            <div className="deck-full-grid">
              {visibleCards.map((card) => {
                const el = ELEMENTS[card.element];
                const isFace = card.rank >= 11 && card.treatment !== 'fossil';
                const changes = cardChanges(card, deckId, hasKiln);
                const cardStyle = {
                  '--el-color': el.color,
                  '--el-ink': el.ink,
                  '--el-bg': el.bg,
                } as React.CSSProperties;

                if (changes.length > 0) {
                  return (
                    <Tooltip
                      key={card.id ?? card.uid}
                      triggerMode="inspect"
                      preferred="top"
                      content={
                        <>
                          <div className="curiosa-tooltip-head">
                            <strong className="curiosa-tooltip-title">{cardName(card)}</strong>
                          </div>
                          <p>
                            <RichEffectText text={changes.map((c) => c.rule).join(' ')} />
                          </p>
                        </>
                      }
                    >
                      <button
                        type="button"
                        aria-label={cardName(card)}
                        className={`p-card is-deck-preview is-inspectable ${isFace ? 'is-face' : ''}`}
                        style={cardStyle}
                      >
                        <CardFace card={card} preview />
                      </button>
                    </Tooltip>
                  );
                }

                return (
                  <div
                    key={card.id ?? card.uid}
                    role="img"
                    aria-label={cardName(card)}
                    className={`p-card is-deck-preview ${isFace ? 'is-face' : ''}`}
                    style={cardStyle}
                  >
                    <CardFace card={card} preview />
                  </div>
                );
              })}
            </div>
          )}

          {legend.length > 0 && (
            <dl className="deck-legend">
              {legend.map(([name, rule]) => (
                <div key={name}><dt>{name}</dt><dd><RichEffectText text={rule} /></dd></div>
              ))}
            </dl>
          )}

          {totalPages > 1 && (
            <div className="deck-pagination">
              <button
                type="button"
                className="deck-page-btn"
                disabled={safePage === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
              >
                <ChevronLeft size={16} />
                <span>Prev</span>
              </button>
              <span className="deck-page-indicator">
                Page {safePage + 1} / {totalPages}
              </span>
              <button
                type="button"
                className="deck-page-btn"
                disabled={safePage >= totalPages - 1}
                onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
              >
                <span>Next</span>
                <ChevronRight size={16} />
              </button>
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
}
