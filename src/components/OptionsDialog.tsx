import { useRef, useState } from 'react';
import { BookOpen, Check, Copy, Download, Layers, Upload, X } from 'lucide-react';
import type { SoundVolume } from '../audio';
import { exportProfileCode, importProfileCode, type Profile } from '../game/progress';
import { useModalDialog } from './useModalDialog';

export type AnimSpeed = 'normal' | 'fast';

interface OptionsDialogProps {
  open: boolean;
  onClose: () => void;
  animSpeed: AnimSpeed;
  onAnimSpeedChange: (speed: AnimSpeed) => void;
  screenShake: boolean;
  onScreenShakeChange: (enabled: boolean) => void;
  volume: SoundVolume;
  onVolumeChange: (vol: SoundVolume) => void;
  ambience: boolean;
  onAmbienceChange: (enabled: boolean) => void;
  seed?: string;
  deckCount: number;
  deckSize: number;
  /** Between fights, show only the total deck size. */
  wholeDeck?: boolean;
  /** Deck and End Run only apply during a run. */
  inRun: boolean;
  onOpenHands: () => void;
  onOpenDeck: () => void;
  onEndRun: () => void;
  profile: Profile;
  onImportProfile: (profile: Profile) => void;
}

export function OptionsDialog({
  open,
  onClose,
  animSpeed,
  onAnimSpeedChange,
  screenShake,
  onScreenShakeChange,
  volume,
  onVolumeChange,
  ambience,
  onAmbienceChange,
  seed,
  deckCount,
  deckSize,
  wholeDeck = false,
  inRun,
  onOpenHands,
  onOpenDeck,
  onEndRun,
  profile,
  onImportProfile,
}: OptionsDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [confirmingEnd, setConfirmingEnd] = useState(false);
  const [copiedSeed, setCopiedSeed] = useState(false);
  const [copiedBackup, setCopiedBackup] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [backupInput, setBackupInput] = useState('');
  const [backupStatus, setBackupStatus] = useState<'idle' | 'ok' | 'err'>('idle');
  const resetTransient = () => {
    setConfirmingEnd(false);
    setCopiedSeed(false);
    setCopiedBackup(false);
    setRestoring(false);
    setBackupInput('');
    setBackupStatus('idle');
  };
  const dialogProps = useModalDialog(
    dialogRef,
    open,
    () => {
      resetTransient();
      onClose();
    },
    resetTransient
  );

  const handleCopyBackup = () => {
    navigator.clipboard?.writeText(exportProfileCode(profile)).catch(() => {});
    setCopiedBackup(true);
    window.setTimeout(() => setCopiedBackup(false), 1800);
  };

  const handleApplyBackup = () => {
    const parsed = importProfileCode(backupInput);
    if (!parsed) {
      setBackupStatus('err');
      return;
    }
    onImportProfile(parsed);
    setBackupInput('');
    setRestoring(false);
    setBackupStatus('ok');
    window.setTimeout(() => setBackupStatus('idle'), 2400);
  };

  const handleCopySeed = () => {
    if (!seed) return;
    navigator.clipboard?.writeText(seed).catch(() => {});
    setCopiedSeed(true);
    window.setTimeout(() => setCopiedSeed(false), 1600);
  };

  const handleConfirmEndRun = () => {
    setConfirmingEnd(false);
    onEndRun();
    onClose();
  };

  const switchTo = (openNext: () => void) => {
    // Close this modal synchronously before the next dialog calls showModal(), so native focus
    // restoration doesn't pull focus out of the newly opened dialog.
    if (dialogRef.current?.open) dialogRef.current.close();
    else onClose();
    openNext();
  };

  return (
    <dialog
      ref={dialogRef}
      className="guide-dialog options-dialog"
      aria-labelledby="options-dialog-title"
      {...dialogProps}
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
          <div className={`option-quick-links ${inRun ? '' : 'is-single'}`}>
            <button
              type="button"
              className="option-link-btn"
              onClick={() => switchTo(onOpenHands)}
            >
              <BookOpen size={16} />
              <span>Hand Rankings</span>
            </button>
            {inRun && <button
              type="button"
              className="option-link-btn"
              onClick={() => switchTo(onOpenDeck)}
            >
              <Layers size={16} />
              <span>View Deck ({wholeDeck ? deckCount : `${deckCount}/${deckSize}`})</span>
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

          <div className="option-row">
            <span className="option-label">Table Sound</span>
            <div className="option-segmented" role="group" aria-label="Table sound volume">
              {(
                [
                  ['off', 'Off'],
                  ['low', 'Low'],
                  ['med', 'Med'],
                  ['high', 'High'],
                ] as [SoundVolume, string][]
              ).map(([level, label]) => (
                <button
                  key={level}
                  type="button"
                  className={`opt-seg-btn ${volume === level ? 'is-active' : ''}`}
                  aria-pressed={volume === level}
                  onClick={() => onVolumeChange(level)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {volume !== 'off' && (
            <div className="option-row">
              <span className="option-label">Ambience</span>
              <div className="option-segmented" role="group" aria-label="Table ambience">
                <button
                  type="button"
                  className={`opt-seg-btn ${ambience ? 'is-active' : ''}`}
                  aria-pressed={ambience}
                  onClick={() => onAmbienceChange(true)}
                >
                  On
                </button>
                <button
                  type="button"
                  className={`opt-seg-btn ${!ambience ? 'is-active' : ''}`}
                  aria-pressed={!ambience}
                  onClick={() => onAmbienceChange(false)}
                >
                  Off
                </button>
              </div>
            </div>
          )}

          {inRun && seed && (
            <div className="option-row">
              <span className="option-label">Run Seed</span>
              <button
                type="button"
                className="opt-seg-btn option-seed-btn"
                onClick={handleCopySeed}
                aria-label={copiedSeed ? 'Seed copied' : `Copy seed ${seed}`}
              >
                <span className="option-seed-code">{seed}</span>
                {copiedSeed ? <Check size={14} /> : <Copy size={14} />}
              </button>
            </div>
          )}

          <div className="option-row">
            <span className="option-label">Cabinet Backup</span>
            <div className="option-segmented" role="group" aria-label="Cabinet backup">
              <button
                type="button"
                className="opt-seg-btn option-seed-btn"
                onClick={handleCopyBackup}
              >
                {copiedBackup ? <Check size={14} /> : <Download size={14} />}
                <span>{copiedBackup ? 'Copied' : 'Copy'}</span>
              </button>
              <button
                type="button"
                className={`opt-seg-btn option-seed-btn ${restoring ? 'is-active' : ''}`}
                aria-expanded={restoring}
                onClick={() => {
                  setRestoring((v) => !v);
                  setBackupStatus('idle');
                }}
              >
                <Upload size={14} />
                <span>Restore</span>
              </button>
            </div>
          </div>
          {backupStatus === 'ok' && (
            <p className="option-backup-msg is-ok" role="status">Cabinet restored.</p>
          )}
          {restoring && (
            <div className="option-backup-box">
              <input
                type="text"
                className="option-backup-input"
                value={backupInput}
                onChange={(e) => {
                  setBackupInput(e.target.value);
                  if (backupStatus === 'err') setBackupStatus('idle');
                }}
                placeholder="Paste CURIOSA1:… code"
                aria-label="Cabinet backup code"
                spellCheck={false}
                autoComplete="off"
              />
              {backupStatus === 'err' && (
                <span className="option-backup-msg is-err" role="alert">That backup code isn’t valid.</span>
              )}
              <div className="confirm-end-actions">
                <button
                  type="button"
                  className="opt-seg-btn is-active"
                  disabled={!backupInput.trim()}
                  onClick={handleApplyBackup}
                >
                  Apply
                </button>
                <button
                  type="button"
                  className="confirm-cancel-btn"
                  onClick={() => {
                    setRestoring(false);
                    setBackupInput('');
                    setBackupStatus('idle');
                  }}
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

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
