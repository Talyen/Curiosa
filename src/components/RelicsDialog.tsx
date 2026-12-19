import { useRef } from 'react';
import { X } from 'lucide-react';
import { Relic } from '../game/types';
import { OwnedCurio } from './CurioArt';
import { RichEffectText } from './RichEffectText';
import { Tooltip } from './Tooltip';
import { useModalDialog } from './useModalDialog';

interface RelicsDialogProps {
  open: boolean;
  onClose: () => void;
  relics: Relic[];
  maxCurios: number;
  canSell?: boolean;
  onSellRelic?: (relicId: string) => void;
}

export function RelicsDialog({
  open,
  onClose,
  relics,
  maxCurios,
  canSell = false,
  onSellRelic,
}: RelicsDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const dialogProps = useModalDialog(dialogRef, open, onClose);

  const emptySlots = Math.max(0, maxCurios - relics.length);

  return (
    <dialog
      ref={dialogRef}
      className="guide-dialog relics-inventory-dialog"
      aria-labelledby="relics-dialog-title"
      {...dialogProps}
    >
      <div className="guide-dialog-inner">
        <div className="guide-header">
          <h1 id="relics-dialog-title" className="guide-title">
            Curios ({relics.length}/{maxCurios})
          </h1>
          <form method="dialog">
            <button type="submit" className="icon-close-btn" aria-label="Close curios" autoFocus>
              <X size={18} />
            </button>
          </form>
        </div>

        <div className="guide-body">
          {relics.length === 0 && (
            <p className="deck-empty-note">No Curios equipped yet.</p>
          )}
          <div className="relic-inventory-grid">
            {relics.map((relic) => {
              const sellValue = Math.max(1, Math.floor(relic.cost / 2));
              return (
                <div key={relic.id} className="relic-inv-item">
                  <Tooltip
                    triggerMode="inspect"
                    preferred="top"
                    content={
                      <>
                        <div className="curiosa-tooltip-head">
                          <strong className="curiosa-tooltip-title">{relic.name}</strong>
                          <span className={`rarity-pill rarity-${relic.rarity}`}>
                            {relic.rarity}
                          </span>
                        </div>
                        <p>
                          <RichEffectText text={relic.description} />
                        </p>
                      </>
                    }
                  >
                    <button
                      type="button"
                      className={`relic-art-card rarity-${relic.rarity}`}
                      style={{ '--relic-accent': relic.accent } as React.CSSProperties}
                      aria-label={`${relic.name}, ${relic.rarity}`}
                    >
                      <OwnedCurio relic={relic} />
                    </button>
                  </Tooltip>
                  {canSell && onSellRelic && (
                    <button
                      type="button"
                      className="relic-inv-sell"
                      onClick={() => onSellRelic(relic.id)}
                    >
                      Sell ${sellValue}
                    </button>
                  )}
                </div>
              );
            })}

            {Array.from({ length: emptySlots }).map((_, idx) => (
              <div key={`empty-${idx}`} className="relic-inv-empty" aria-hidden="true" />
            ))}
          </div>
        </div>
      </div>
    </dialog>
  );
}
