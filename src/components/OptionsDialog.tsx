import { useEffect, useRef, useState } from 'react';
import { BookOpen, Layers, X } from 'lucide-react';

export type AnimSpeed = 'normal' | 'fast';

interface OptionsDialogProps {
  open: boolean;
  onClose: () => void;
  animSpeed: AnimSpeed;
  onAnimSpeedChange: (speed: AnimSpeed) => void;
  screenShake: boolean;
  onScreenShakeChange: (enabled: boolean) => void;
  deckCount: number;
  deckSize: number;
  /** Deck and End Run only apply during a run. */
  inRun: boolean;
  onOpenHands: () => void;
  onOpenDeck: () => void;
  onEndRun: () => void;
}

export function OptionsDialog({
  open,
  onClose,
  animSpeed,
  onAnimSpeedChange,
  screenShake,
  onScreenShakeChange,
  deckCount,
  deckSize,
  inRun,
  onOpenHands,
  onOpenDeck,
  onEndRun,
}: OptionsDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [confirmingEnd, setConfirmingEnd] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setConfirmingEnd(false);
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
    setConfirmingEnd(false);
    onClose();
  };

  const handleConfirmEndRun = () => {
    setConfirmingEnd(false);
    onEndRun();
    onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      className="guide-dialog options-dialog"
      aria-labelledby="options-dialog-title"
      onClose={handleClose}
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      <div className="guide-dialog-inner">
        <div className="guide-header">
          <h1 id="options-dialog-title" className="guide-title">
            Options
          </h1>
          <form method="dialog">
            <button type="submit" className="icon-close-btn" aria-label="Close options" autoFocus>
              <X size={18} />
            </button>
          </form>
        </div>

        <div className="guide-body">
          <div className="option-quick-links">
            <button
              type="button"
              className="option-link-btn"
              onClick={() => {
                onClose();
                onOpenHands();
              }}
            >
              <BookOpen size={16} />
              <span>Hand Rankings</span>
            </button>
            {inRun && <button
              type="button"
              className="option-link-btn"
              onClick={() => {
                onClose();
                onOpenDeck();
              }}
            >
              <Layers size={16} />
              <span>View Deck ({deckCount}/{deckSize})</span>
            </button>}
          </div>

          <div className="option-row">
            <span className="option-label">Game Speed</span>
            <div className="option-segmented" role="group" aria-label="Game speed">
              {(['normal', 'fast'] as AnimSpeed[]).map((spd) => (
                <button
                  key={spd}
                  type="button"
                  className={`opt-seg-btn ${animSpeed === spd ? 'is-active' : ''}`}
                  aria-pressed={animSpeed === spd}
                  onClick={() => onAnimSpeedChange(spd)}
                >
                  {spd === 'normal' ? '1×' : '2×'}
                </button>
              ))}
            </div>
          </div>

          <div className="option-row">
            <span className="option-label">Hit Shake</span>
            <div className="option-segmented" role="group" aria-label="Hit shake">
              <button
                type="button"
                className={`opt-seg-btn ${screenShake ? 'is-active' : ''}`}
                aria-pressed={screenShake}
                onClick={() => onScreenShakeChange(true)}
              >
                On
              </button>
              <button
                type="button"
                className={`opt-seg-btn ${!screenShake ? 'is-active' : ''}`}
                aria-pressed={!screenShake}
                onClick={() => onScreenShakeChange(false)}
              >
                Off
              </button>
            </div>
          </div>

          {inRun && <div className="option-danger-zone">
            {!confirmingEnd ? (
              <button
                type="button"
                className="danger-outline-btn"
                onClick={() => setConfirmingEnd(true)}
              >
                End Current Run
              </button>
            ) : (
              <div className="confirm-end-box">
                <span className="confirm-end-text">Abandon this run and return to the deck table?</span>
                <div className="confirm-end-actions">
                  <button
                    type="button"
                    className="confirm-yes-btn"
                    onClick={handleConfirmEndRun}
                  >
                    End Run
                  </button>
                  <button
                    type="button"
                    className="confirm-cancel-btn"
                    onClick={() => setConfirmingEnd(false)}
                  >
                    Keep Playing
                  </button>
                </div>
              </div>
            )}
          </div>}
        </div>
      </div>
    </dialog>
  );
}
