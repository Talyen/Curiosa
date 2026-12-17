import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { POKER_HAND_DEFS, POKER_HAND_ORDER } from '../game/pokerEngine';
import { HandKind } from '../game/types';
import { FaceEmblemSvg } from './FantasyArt';

interface GuideDialogProps {
  open: boolean;
  onClose: () => void;
  pokerLevels: Partial<Record<HandKind, number>>;
  /** The Iron Deck raises every hand's starting Mult. */
  multScale: number;
}

export function GuideDialog({ open, onClose, pokerLevels, multScale }: GuideDialogProps) {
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

  return (
    <dialog
      ref={dialogRef}
      className="guide-dialog"
      aria-labelledby="guide-dialog-title"
      onClose={handleClose}
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      <div className="guide-dialog-inner">
        <div className="guide-header">
          <h1 id="guide-dialog-title" className="guide-title">
            Poker Hands
          </h1>
          <form method="dialog">
            <button type="submit" className="icon-close-btn" aria-label="Close" autoFocus>
              <X size={18} />
            </button>
          </form>
        </div>

        <div className="guide-body">
          <div className="face-legend">
            <div className="face-chip">
              <FaceEmblemSvg rank={11} size={22} />
              <span>J · Justicar (5)</span>
            </div>
            <div className="face-chip">
              <FaceEmblemSvg rank={12} size={22} />
              <span>Q · Queen (5)</span>
            </div>
            <div className="face-chip">
              <FaceEmblemSvg rank={13} size={22} />
              <span>K · King (5)</span>
            </div>
            <div className="face-chip">
              <FaceEmblemSvg rank={14} size={22} />
              <span>A · Archmage (6)</span>
            </div>
          </div>

          <div className="guide-table">
            {POKER_HAND_ORDER.map((key) => {
              const def = POKER_HAND_DEFS[key];
              const lvl = pokerLevels[key] ?? 1;
              const pwr = def.basePower + (lvl - 1) * def.levelPower;
              const mult = Math.ceil((def.baseMult + (lvl - 1) * def.levelMult) * multScale);
              return (
                <div key={key} className="guide-row">
                  <div className="guide-row-name">
                    <span className="lvl-pill">Lv.{lvl}</span>
                    <span>{def.name}</span>
                  </div>
                  <div className="guide-row-score">
                    <span className="val-power">{pwr}</span>
                    <span className="val-x">×</span>
                    <span className="val-mult">{mult}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </dialog>
  );
}
