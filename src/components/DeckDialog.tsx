import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { ELEMENT_LIST, ELEMENTS } from '../game/data';
import { getRankFull, getRankShort } from '../game/pokerEngine';
import { ArcanaCard } from '../game/types';
import { ElementSvg, FaceEmblemSvg } from './FantasyArt';

interface DeckDialogProps {
  open: boolean;
  onClose: () => void;
  deck: ArcanaCard[];
}

const CARDS_PER_PAGE = 12;

export function DeckDialog({ open, onClose, deck }: DeckDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [page, setPage] = useState(0);

  const sortedDeck = useMemo(() => {
    const elOrder = new Map(ELEMENT_LIST.map((e, i) => [e, i]));
    return [...deck].sort(
      (a, b) =>
        (elOrder.get(a.element) ?? 0) - (elOrder.get(b.element) ?? 0) || b.rank - a.rank
    );
  }, [deck]);

  const totalPages = Math.max(1, Math.ceil(sortedDeck.length / CARDS_PER_PAGE));
  const safePage = Math.min(page, totalPages - 1);
  const visibleCards = sortedDeck.slice(
    safePage * CARDS_PER_PAGE,
    (safePage + 1) * CARDS_PER_PAGE
  );

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setPage(0);
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;

    const outside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };

    let pressedOutside = false;
    const onDown = (e: PointerEvent) => {
      pressedOutside = outside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && outside(e)) dialog.close();
    };

    dialog.addEventListener('pointerdown', onDown);
    dialog.addEventListener('pointerup', onUp);
    return () => {
      dialog.removeEventListener('pointerdown', onDown);
      dialog.removeEventListener('pointerup', onUp);
    };
  }, []);

  const handleClose = () => {
    if (dialogRef.current) dialogRef.current.returnValue = '';
    onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      className="guide-dialog deck-cards-dialog"
      aria-labelledby="deck-dialog-title"
      onClose={handleClose}
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      <div className="guide-dialog-inner">
        <div className="guide-header">
          <h1 id="deck-dialog-title" className="guide-title">
            Remaining Deck ({deck.length})
          </h1>
          <form method="dialog">
            <button type="submit" className="icon-close-btn" aria-label="Close deck" autoFocus>
              <X size={18} />
            </button>
          </form>
        </div>

        <div className="guide-body">
          <div className="deck-full-grid">
            {visibleCards.map((card) => {
              const el = ELEMENTS[card.element];
              const shortRank = getRankShort(card.rank);
              const fullRank = getRankFull(card.rank);
              const isFace = card.rank >= 11;
              return (
                <div
                  key={card.id}
                  className={`p-card is-deck-preview ${isFace ? 'is-face' : ''}`}
                  style={
                    {
                      '--el-color': el.color,
                      '--el-ink': el.ink,
                      '--el-bg': el.bg,
                    } as React.CSSProperties
                  }
                >
                  <div className="p-card-inner">
                    <div className="p-card-corner top">
                      <span className="p-card-rank">{shortRank}</span>
                      <ElementSvg element={card.element} size={14} className="p-card-suit" />
                    </div>
                    <div className="p-card-art">
                      {isFace ? (
                        <FaceEmblemSvg rank={card.rank} size={46} />
                      ) : (
                        <ElementSvg element={card.element} size={42} />
                      )}
                    </div>
                    {isFace && <span className="p-card-face-name">{fullRank}</span>}
                  </div>
                </div>
              );
            })}
          </div>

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
