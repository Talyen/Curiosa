import { useEffect, useRef } from 'react';
import { ShieldAlert, Skull, X } from 'lucide-react';
import { ELEMENTS } from '../game/data';
import { Enemy } from '../game/types';
import { ElementSvg, EnemyCrestSvg } from './FantasyArt';

interface EnemyInspectDialogProps {
  open: boolean;
  onClose: () => void;
  enemy: Enemy;
  currentHp: number;
}

export function EnemyInspectDialog({
  open,
  onClose,
  enemy,
  currentHp,
}: EnemyInspectDialogProps) {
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

  const weak = ELEMENTS[enemy.weakness];
  const resist = ELEMENTS[enemy.resistance];
  const hpPct = Math.max(0, Math.min(100, Math.round((currentHp / enemy.maxHp) * 100)));

  return (
    <dialog
      ref={dialogRef}
      className="guide-dialog options-dialog"
      aria-labelledby="enemy-inspect-title"
      onClose={handleClose}
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      <div className="guide-dialog-inner">
        <div className="guide-header">
          <h1 id="enemy-inspect-title" className="guide-title inspect-enemy-title">
            {enemy.isBoss && <Skull size={18} className="inspect-boss-icon" />}
            <span>{enemy.name}</span>
          </h1>
          <form method="dialog">
            <button type="submit" className="icon-close-btn" aria-label="Close enemy details" autoFocus>
              <X size={18} />
            </button>
          </form>
        </div>

        <div className="guide-body">
          <div className="inspect-hero">
            <div
              className="inspect-crest-box"
              style={{
                color: enemy.isBoss ? '#f5b841' : weak.color,
                boxShadow: `inset 0 0 32px ${enemy.isBoss ? 'rgba(245, 184, 65, 0.16)' : weak.bg}`,
              }}
            >
              <EnemyCrestSvg enemyId={enemy.id} size={56} />
            </div>

            <div className="inspect-status-col">
              <div className="inspect-hp-label">Vitality · {hpPct}%</div>
              <div className="enemy-stage-hp-bar">
                <div className="hud-hp-fill" style={{ width: `${hpPct}%` }} />
              </div>
            </div>
          </div>

          <div className="inspect-affinities">
            <div className="inspect-aff-row">
              <span className="inspect-aff-label">Weakness</span>
              <span
                className="hud-aff-chip is-weak"
                style={{ color: weak.color, borderColor: weak.border }}
              >
                <ElementSvg element={enemy.weakness} size={13} />
                <span>{weak.name} (+25% / card)</span>
              </span>
            </div>

            <div className="inspect-aff-row">
              <span className="inspect-aff-label">Resistance</span>
              <span className="hud-aff-chip is-resist" style={{ color: resist.color }}>
                <ElementSvg element={enemy.resistance} size={13} />
                <span>{resist.name} (-25% / card)</span>
              </span>
            </div>
          </div>

          {enemy.curseName && (
            <div className="enemy-stage-curse">
              <ShieldAlert size={14} />
              <span><strong>{enemy.curseName}</strong> · {enemy.curseShort}</span>
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
}
