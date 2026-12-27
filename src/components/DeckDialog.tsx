import { type CSSProperties, useMemo, useRef, useState } from 'react';
import { ELEMENT_LIST, ELEMENTS } from '../game/data';
import { getRankShort } from '../game/pokerEngine';
import { sortHand } from '../game/run';
import { cardChanges } from '../game/treatments';
import type { CardRank, CardSpec, DeckId, ElementType } from '../game/types';
import { DialogHeader } from './DialogParts';
import { CardFace } from './CardFace';
import { ElementSvg } from './FantasyArt';
import { cardName, elementVars } from './PlayingCard';
import { Tooltip } from './Tooltip';
import { TooltipText } from './TooltipText';
import { Settle } from './Settle';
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
  held?: DeckCard[];
  deckId?: DeckId;
  hasKiln?: boolean;
}

interface Row {
  key: ElementType | 'other';
  label: string;
  cards: (DeckCard & { spent: boolean })[];
}

const RANKS_DESC: CardRank[] = [14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2];

/** The whole deck at once, a row to each suit. Cards already drawn this fight are dimmed. */
export function DeckDialog({ open, onClose, deck, drawPile, drawn, held, deckId, hasKiln = false }: DeckDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [onlyChanged, setOnlyChanged] = useState(false);
  const dialogProps = useModalDialog(dialogRef, open, onClose, () => setOnlyChanged(false));

  const { rows, rankCounts, faceCount, treatedCount, pinnedCount } = useMemo(() => {
    if (!open) return { rows: [] as Row[], rankCounts: new Map<CardRank, number>(), faceCount: 0, treatedCount: 0, pinnedCount: 0 };
    const waiting = new Set(drawPile?.map((c) => c.uid));
    const inPlay = new Map(drawn?.map((c) => [c.uid, c]));
    const cards = drawPile
      ? [
          ...drawPile.map((c) => ({ ...c, spent: false })),
          ...deck.filter((c) => !waiting.has(c.uid)).map((c) => ({ ...(inPlay.get(c.uid) ?? c), spent: true })),
        ]
      : deck.map((c) => ({ ...c, spent: false }));
    const active = cards.filter((c) => !c.spent);
    const counts = new Map<CardRank, number>();
    let faces = 0;
    let treated = 0;
    let pinned = 0;
    for (const c of active) {
      if (c.treatment !== 'fossil') {
        counts.set(c.rank, (counts.get(c.rank) ?? 0) + 1);
        if (c.rank >= 11 && c.rank <= 13) faces += 1;
      }
      if (c.treatment) treated += 1;
      if (c.pin) pinned += 1;
    }
    const hasChanges = (c: CardSpec) => Boolean(c.treatment || c.pin || c.bonusPower);
    const shownCards = onlyChanged ? cards.filter(hasChanges) : cards;
    // Chimeras are every element and Fossils are none, so they share a row of their own.
    const mixed = (c: CardSpec) => c.treatment === 'chimera' || c.treatment === 'fossil';
    const all: Row[] = [
      ...ELEMENT_LIST.map((el) => ({
        key: el, label: ELEMENTS[el].name, cards: sortHand(shownCards.filter((c) => c.element === el && !mixed(c)), 'rank'),
      })),
      { key: 'other', label: 'Chimeras and Fossils', cards: sortHand(shownCards.filter(mixed), 'rank') },
    ];
    return {
      rows: all.filter((row) => row.cards.length > 0),
      rankCounts: counts,
      faceCount: faces,
      treatedCount: treated,
      pinnedCount: pinned,
    };
  }, [open, deck, drawPile, drawn, onlyChanged]);

  return (
    <dialog ref={dialogRef} className="guide-dialog deck-cards-dialog is-felt" aria-labelledby="deck-dialog-title" {...dialogProps}>
      <Settle host={dialogRef} grow things=".deck-row, .deck-row-seat" />
      <div className="guide-dialog-inner">
        <DialogHeader id="deck-dialog-title" closeLabel="Close deck">
          Deck
            <span className="deck-title-count">
              {drawPile ? `${drawPile.length} left. Raised cards in hand.` : `${deck.length} cards`}
            </span>
        </DialogHeader>

        <div className="guide-body">
          <div className="deck-summary" aria-label="Remaining card counts">
            <div className="deck-ranks" role="list" aria-label="Counts by rank">
              {RANKS_DESC.map((rank) => {
                const n = rankCounts.get(rank) ?? 0;
                return (
                  <span key={rank} role="listitem" className={`deck-rank-cell ${n === 0 ? 'is-empty' : ''}`}>
                    <span className="deck-rank-label">{getRankShort(rank)}</span>
                    <span className="deck-rank-num">{n}</span>
                  </span>
                );
              })}
            </div>
            <div className="deck-composition">
              <span><strong>{faceCount}</strong> Face</span>
              {treatedCount > 0 && <span><strong>{treatedCount}</strong> Treated</span>}
              {pinnedCount > 0 && <span><strong>{pinnedCount}</strong> Pinned</span>}
              {(treatedCount > 0 || pinnedCount > 0) && (
                <button
                  type="button"
                  className="deck-filter-btn"
                  aria-pressed={onlyChanged}
                  onClick={() => setOnlyChanged((prev) => !prev)}
                >
                  {onlyChanged ? 'Show All' : 'Modified Only'}
                </button>
              )}
            </div>
          </div>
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
                    const inHand = card.spent && held?.some(c => c.uid === card.uid);
                    const label = `${cardName(card)}${inHand ? ', in hand' : card.spent ? ', drawn' : ''}`;
                    return (
                      <span key={card.id ?? card.uid} className={`deck-row-seat ${inHand ? 'is-held' : card.spent ? 'is-spent' : ''}`}>
                        {changes.length > 0 ? (
                          <Tooltip
                            triggerMode="inspect"
                            preferred="top"
                            content={<TooltipText title={cardName(card)} rule={changes.map((c) => c.rule).join(' ')} />}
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
