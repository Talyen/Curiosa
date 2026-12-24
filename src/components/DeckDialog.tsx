import { type CSSProperties, useMemo, useRef } from 'react';
import { X } from 'lucide-react';
import { ELEMENT_LIST, ELEMENTS } from '../game/data';
import { sortHand } from '../game/run';
import { cardChanges } from '../game/treatments';
import type { CardSpec, DeckId, ElementType } from '../game/types';
import { CardFace } from './CardFace';
import { ElementSvg } from './FantasyArt';
import { cardName, elementVars } from './PlayingCard';
import { RichEffectText } from './RichEffectText';
import { Tooltip } from './Tooltip';
import { useModalDialog } from './useModalDialog';

type DeckCard = CardSpec & { id?: string };

interface DeckDialogProps {
  open: boolean;
  onClose: () => void;
  /** Every card in the run's deck. */
  deck: CardSpec[];
  /** Cards still to draw in this fight. Left out between fights. */
  drawPile?: DeckCard[];
  /** Cards drawn in this fight, which on the Nacre Deck have this fight's elements. */
  drawn?: DeckCard[];
  deckId?: DeckId;
  hasKiln?: boolean;
}

interface Row {
  key: ElementType | 'other';
  label: string;
  cards: (DeckCard & { spent: boolean })[];
}

/** The whole deck at once, a row to each suit. Cards already drawn this fight are dimmed. */
export function DeckDialog({ open, onClose, deck, drawPile, drawn, deckId, hasKiln = false }: DeckDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const dialogProps = useModalDialog(dialogRef, open, onClose);

  const rows = useMemo(() => {
    if (!open) return [];
    const waiting = new Set(drawPile?.map((c) => c.uid));
    const inPlay = new Map(drawn?.map((c) => [c.uid, c]));
    const cards = drawPile
      ? [
          ...drawPile.map((c) => ({ ...c, spent: false })),
          ...deck.filter((c) => !waiting.has(c.uid)).map((c) => ({ ...(inPlay.get(c.uid) ?? c), spent: true })),
        ]
      : deck.map((c) => ({ ...c, spent: false }));
    // Chimeras are every element and Fossils are none, so they share a row of their own.
    const mixed = (c: CardSpec) => c.treatment === 'chimera' || c.treatment === 'fossil';
    const all: Row[] = [
      ...ELEMENT_LIST.map((el) => ({
        key: el, label: ELEMENTS[el].name, cards: sortHand(cards.filter((c) => c.element === el && !mixed(c)), 'rank'),
      })),
      { key: 'other', label: 'Chimeras and Fossils', cards: sortHand(cards.filter(mixed), 'rank') },
    ];
    return all.filter((row) => row.cards.length > 0);
  }, [open, deck, drawPile, drawn]);

  return (
    <dialog ref={dialogRef} className="guide-dialog deck-cards-dialog is-felt" aria-labelledby="deck-dialog-title" {...dialogProps}>
      <div className="guide-dialog-inner">
        <div className="guide-header">
          <h1 id="deck-dialog-title" className="guide-title">
            Deck
            <span className="deck-title-count">
              {drawPile ? `${drawPile.length} left to draw` : `${deck.length} cards`}
            </span>
          </h1>
          <form method="dialog">
            <button type="submit" className="icon-close-btn" aria-label="Close deck" autoFocus><X size={18} /></button>
          </form>
        </div>

        <div className="guide-body">
          {rows.map((row) => {
            const left = row.cards.filter((c) => !c.spent).length;
            return (
              <div key={row.key} className="deck-row" role="group" aria-label={`${row.label}, ${left}`}>
                <span className="deck-row-mark" style={row.key === 'other' ? undefined : { color: ELEMENTS[row.key].color }}>
                  {row.key !== 'other' && <ElementSvg element={row.key} size={16} />}
                  <span className="deck-row-count">{left}</span>
                </span>
                <div className="deck-row-cards">
                  {row.cards.map((card, i) => {
                    const changes = cardChanges(card, deckId, hasKiln);
                    const seat = { ...elementVars(card), '--i': i } as CSSProperties;
                    const className = `p-card is-deck-preview ${card.rank >= 11 && card.treatment !== 'fossil' ? 'is-face' : ''}`;
                    const label = `${cardName(card)}${card.spent ? ', drawn' : ''}`;
                    return (
                      <span key={card.id ?? card.uid} className={`deck-row-seat ${card.spent ? 'is-spent' : ''}`}>
                        {changes.length > 0 ? (
                          <Tooltip
                            triggerMode="inspect"
                            preferred="top"
                            content={
                              <>
                                <div className="curiosa-tooltip-head">
                                  <strong className="curiosa-tooltip-title">{cardName(card)}</strong>
                                </div>
                                <p><RichEffectText text={changes.map((c) => c.rule).join(' ')} /></p>
                              </>
                            }
                          >
                            <button type="button" aria-label={label} className={`${className} is-inspectable`} style={seat}>
                              <CardFace card={card} preview />
                            </button>
                          </Tooltip>
                        ) : (
                          <span role="img" aria-label={label} className={className} style={seat}>
                            <CardFace card={card} preview />
                          </span>
                        )}
                      </span>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </dialog>
  );
}
