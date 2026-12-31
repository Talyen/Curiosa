import { type CSSProperties, useMemo, useRef } from 'react';
import { ELEMENT_LIST, ELEMENTS } from '../game/data';
import { sortHand } from '../game/run';
import { cardChanges, hasElement, type treatmentEffects } from '../game/treatments';
import type { CardSpec, DeckId, ElementType } from '../game/types';
import { CardFace } from './CardFace';
import { ElementSvg } from './FantasyArt';
import { cardName, elementVars } from './PlayingCard';
import { Tooltip } from './Tooltip';
import { TooltipText } from './TooltipText';
import { useModalDialog } from './useModalDialog';
import { WayOut } from './WayOut';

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

/** How far along its row each card lies, in ranks from the Ace. Cards of one rank share its place, each a little further on. */
function placesOf(row: Row): Map<DeckCard, number> {
  // Fossils have no rank to stand by, so their row is only laid out in order.
  if (row.key === 'other') return new Map(row.cards.map((c, i) => [c, row.cards.length > 13 ? (i * 12) / (row.cards.length - 1) : i]));
  const waiting = row.cards.filter((c) => !c.spent);
  return new Map(row.cards.map((c) => {
    const same = waiting.filter((o) => o.rank === c.rank);
    return [c, 14 - c.rank + Math.max(0, same.indexOf(c)) / Math.max(1, same.length)];
  }));
}

/** A row to each suit and a column to each rank. A card already drawn this fight leaves its place empty. */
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

  const lain = rows.map((row) => ({ ...row, places: placesOf(row) }));
  // More than one 2 needs the room of another column.
  const span = Math.max(12, ...lain.flatMap((row) => [...row.places.values()]));
  return (
    <div className="deck-plane" style={{ '--rows': rows.length, '--span': span } as CSSProperties}>
      {lain.map((row, r) => {
        const left = row.cards.filter((c) => !c.spent);
        return (
          <div key={row.key} className="deck-row" role="group" aria-label={`${row.label}, ${left.length}`} style={{ '--suit': r } as CSSProperties}>
            <span className="deck-row-mark" style={row.key === 'other' ? undefined : { color: ELEMENTS[row.key].color }}>
              {row.key !== 'other' && <ElementSvg element={row.key} size={20} />}
              <span className="deck-row-count">{left.length}</span>
            </span>
            {row.cards.map((card, i) => {
              const label = `${cardName(card)}${card.spent ? `, ${card.spent}` : ''}`;
              const at = row.places.get(card)!;
              if (card.spent) {
                const covered = row.key !== 'other' && left.some((c) => c.rank === card.rank);
                return <span key={card.id ?? card.uid} role="img" aria-label={label} className={`deck-row-seat ${covered ? '' : 'is-spent'}`} style={{ '--at': at } as CSSProperties} />;
              }
              const changes = cardChanges(card, deckId, effects);
              // As much of it as the next card leaves in sight.
              const next = Math.min(...left.map((c) => row.places.get(c)!).filter((a) => a > at));
              const face = (
                <span className={`p-card is-deck-preview ${card.rank >= 11 && card.treatment !== 'fossil' ? 'is-face' : ''}`} style={elementVars(card)}>
                  <CardFace card={card} preview />
                </span>
              );
              return (
                <span key={card.id ?? card.uid} className="deck-row-seat" style={{ '--at': at, '--shown': Math.min(next - at, 1), '--i': i } as CSSProperties}>
                  {changes.length > 0 ? (
                    <Tooltip
                      triggerMode="inspect"
                      preferred="top"
                      content={<TooltipText title={cardName(card)} rule={changes.map((c) => c.rule).join(' ')} />}
                    >
                      <button type="button" aria-label={label} className="deck-row-trigger">{face}</button>
                    </Tooltip>
                  ) : <span role="img" aria-label={label}>{face}</span>}
                </span>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}

/** The whole deck at once. */
export function DeckDialog({ open, onClose, deck, drawPile, size = deck.length, ...rest }: DeckDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const dialogProps = useModalDialog(dialogRef, open, onClose);

  return (
    <dialog ref={dialogRef} className="guide-dialog deck-cards-dialog is-felt" aria-labelledby="deck-dialog-title" {...dialogProps}>
      <div className="guide-dialog-inner">
        <header className="deck-head">
          <h1 id="deck-dialog-title" className="deck-title"><span className="deck-title-number">{drawPile ? drawPile.length : deck.length}</span> {drawPile ? `of ${size} cards left` : 'cards in your deck'}</h1>
        </header>
        <form method="dialog"><WayOut to="back" type="submit" aria-label="Close deck" autoFocus /></form>

        <div className="guide-body">
          <DeckRows deck={deck} drawPile={drawPile} {...rest} />
        </div>
      </div>
    </dialog>
  );
}
