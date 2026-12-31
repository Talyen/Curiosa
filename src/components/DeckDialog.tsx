import { type CSSProperties, useMemo, useRef } from 'react';
import { ELEMENT_LIST, ELEMENTS } from '../game/data';
import { sortHand } from '../game/run';
import { cardChanges, hasElement, type treatmentEffects } from '../game/treatments';
import type { CardSpec, DeckId, ElementType } from '../game/types';
import { DialogHeader } from './DialogParts';
import { CardFace } from './CardFace';
import { ElementSvg } from './FantasyArt';
import { cardName, elementVars } from './PlayingCard';
import { Tooltip } from './Tooltip';
import { TooltipText } from './TooltipText';
import { useModalDialog } from './useModalDialog';

type DeckCard = CardSpec & { id?: string };

interface DeckDialogProps {
  open: boolean;
  onClose: () => void;
  /** Every card in the run's deck. */
  deck: CardSpec[];
  /** Cards still to draw in this fight. Left out between fights. */
  drawPile?: DeckCard[];
  /** How many cards this fight began with. An Elusive opponent leaves some of the deck out. */
  size?: number;
  /** Cards drawn in this fight, which on the Nacre Deck have this fight's elements. */
  drawn?: DeckCard[];
  deckId?: DeckId;
  effects?: ReturnType<typeof treatmentEffects>;
}

interface Row {
  key: ElementType | 'other';
  label: string;
  /** `spent` is why a card isn't to come, or nothing if it is. */
  cards: (DeckCard & { spent?: string })[];
}

type DeckRowsProps = Pick<DeckDialogProps, 'deck' | 'drawPile' | 'drawn' | 'deckId' | 'effects'>;

/** A row to each suit. Cards already drawn this fight are dimmed. */
function DeckRows({ deck, drawPile, drawn, deckId, effects }: DeckRowsProps) {
  const rows = useMemo<Row[]>(() => {
    const waiting = new Set(drawPile?.map((c) => c.uid));
    const inPlay = new Map(drawn?.map((c) => [c.uid, c]));
    const cards = drawPile
      ? [
          ...drawPile.map((c) => ({ ...c, spent: undefined })),
          ...deck.filter((c) => !waiting.has(c.uid)).map((c) => ({ ...(inPlay.get(c.uid) ?? c), spent: inPlay.has(c.uid) ? 'drawn' : 'out of this fight' })),
        ]
      : deck.map((c) => ({ ...c, spent: undefined }));
    // Chimeras are every element, and Fossils and gnawed cards are none, so they share a row of their own.
    const all: Row[] = [
      ...ELEMENT_LIST.map((el) => ({
        key: el, label: ELEMENTS[el].name, cards: sortHand(cards.filter((c) => c.element === el && hasElement(c)), 'rank'),
      })),
      { key: 'other', label: 'Cards without one element', cards: sortHand(cards.filter((c) => !hasElement(c)), 'rank') },
    ];
    return all.filter((row) => row.cards.length > 0);
  }, [deck, drawPile, drawn]);

  return rows.map((row) => {
            const left = row.cards.filter((c) => !c.spent).length;
            return (
              <div key={row.key} className="deck-row" role="group" aria-label={`${row.label}, ${left}`}>
                <span className="deck-row-mark" style={row.key === 'other' ? undefined : { color: ELEMENTS[row.key].color }}>
                  {row.key !== 'other' && <ElementSvg element={row.key} size={16} />}
                  <span className="deck-row-count">{left}</span>
                </span>
                <div className="deck-row-cards">
                  {row.cards.map((card, i) => {
                    const changes = cardChanges(card, deckId, effects);
                    const seat = { ...elementVars(card), '--i': i } as CSSProperties;
                    const className = `p-card is-deck-preview ${card.rank >= 11 && card.treatment !== 'fossil' ? 'is-face' : ''}`;
                    const label = `${cardName(card)}${card.spent ? `, ${card.spent}` : ''}`;
                    return (
                      <span key={card.id ?? card.uid} className={`deck-row-seat ${card.spent ? 'is-spent' : ''}`}>
                        {changes.length > 0 ? (
                          <Tooltip
                            triggerMode="inspect"
                            preferred="top"
                            content={<TooltipText title={cardName(card)} rule={changes.map((c) => c.rule).join(' ')} />}
                          >
                            <button type="button" aria-label={label} className="deck-row-trigger">
                              <span className={className} style={seat}>
                                <CardFace card={card} preview />
                              </span>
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
  });
}

/** The whole deck at once. */
export function DeckDialog({ open, onClose, deck, drawPile, size = deck.length, ...rest }: DeckDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const dialogProps = useModalDialog(dialogRef, open, onClose);

  return (
    <dialog ref={dialogRef} className="guide-dialog deck-cards-dialog is-felt" aria-labelledby="deck-dialog-title" {...dialogProps}>
      <div className="guide-dialog-inner">
        <DialogHeader id="deck-dialog-title" closeLabel="Close deck">
          Deck
            <span className="deck-title-count">
              {drawPile ? `${drawPile.length} of ${size} left` : `${deck.length} cards`}
            </span>
        </DialogHeader>

        <div className="guide-body">
          <DeckRows deck={deck} drawPile={drawPile} {...rest} />
        </div>
      </div>
    </dialog>
  );
}
