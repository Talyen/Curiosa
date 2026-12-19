import { useRef } from 'react';
import { X } from 'lucide-react';
import { GUIDE_HAND_ORDER, POKER_HAND_DEFS } from '../game/pokerEngine';
import { HandKind } from '../game/types';
import { FaceEmblemSvg } from './FantasyArt';
import { useModalDialog } from './useModalDialog';

interface GuideDialogProps {
  open: boolean;
  onClose: () => void;
  pokerLevels: Partial<Record<HandKind, number>>;
  /** The Iron Deck raises every hand's starting Mult. */
  multScale: number;
}

export function GuideDialog({ open, onClose, pokerLevels, multScale }: GuideDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const dialogProps = useModalDialog(dialogRef, open, onClose);

  return (
    <dialog
      ref={dialogRef}
      className="guide-dialog"
      aria-labelledby="guide-dialog-title"
      {...dialogProps}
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
            {GUIDE_HAND_ORDER.map((key) => {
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
