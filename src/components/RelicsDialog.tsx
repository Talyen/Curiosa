import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { MAX_RELICS } from '../game/data';
import { Relic, RelicTriggerLog } from '../game/types';
import { RelicIcon } from './RelicIcon';
import { RichEffectText } from './RichEffectText';
import { SmartTooltip } from './SmartTooltip';

interface RelicsDialogProps {
  open: boolean;
  onClose: () => void;
  relics: Relic[];
  activeTriggers: RelicTriggerLog[];
  canSell?: boolean;
  onSellRelic?: (relicId: string) => void;
}

export function RelicsDialog({
  open,
  onClose,
  relics,
  activeTriggers,
  canSell = false,
  onSellRelic,
}: RelicsDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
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

  const triggerMap = new Map(activeTriggers.map((t) => [t.relicId, t]));
  const emptySlots = Math.max(0, MAX_RELICS - relics.length);

  return (
    <dialog
      ref={dialogRef}
      className="guide-dialog relics-inventory-dialog"
      aria-labelledby="relics-dialog-title"
      onClose={handleClose}
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      <div className="guide-dialog-inner">
        <div className="guide-header">
          <h1 id="relics-dialog-title" className="guide-title">
            Curios ({relics.length}/{MAX_RELICS})
          </h1>
          <form method="dialog">
            <button type="submit" className="icon-close-btn" aria-label="Close curios" autoFocus>
              <X size={18} />
            </button>
          </form>
        </div>

        <div className="guide-body">
          <div className="relic-inventory-grid">
            {relics.map((relic) => {
              const trigger = triggerMap.get(relic.id);
              const sellValue = Math.max(1, Math.floor(relic.cost / 2));
              return (
                <div key={relic.id} className="relic-inv-item">
                  <SmartTooltip
                    content={
                      <>
                        <div className="relic-tooltip-head">
                          <strong>{relic.name}</strong>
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
                    <div
                      className={`relic-art-card rarity-${relic.rarity} ${
                        trigger ? 'is-active' : ''
                      }`}
                      style={{ '--relic-accent': relic.accent } as React.CSSProperties}
                      tabIndex={0}
                    >
                      <div className="relic-art-inner">
                        <div className="relic-art-frame">
                          <RelicIcon name={relic.icon} size={34} />
                        </div>
                        <div className="relic-art-name">{relic.name}</div>
                      </div>
                    </div>
                  </SmartTooltip>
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
