import { useRef, useState } from 'react';
import { MenuConfirm, MenuItem } from './MenuList';
import { useModalDialog } from './useModalDialog';

interface PauseDialogProps {
  open: boolean;
  onClose: () => void;
  onOpenRunInfo: () => void;
  onOpenHowToPlay: () => void;
  onOpenOptions: () => void;
  onRestartRun: () => void;
  onSaveAndExit: () => void;
  onAbandonRun: () => void;
}

export function PauseDialog({
  open,
  onClose,
  onOpenRunInfo,
  onOpenHowToPlay,
  onOpenOptions,
  onRestartRun,
  onSaveAndExit,
  onAbandonRun,
}: PauseDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [confirming, setConfirming] = useState<'restart' | 'abandon' | null>(null);
  const reset = () => setConfirming(null);
  const dialogProps = useModalDialog(dialogRef, open, () => {
    reset();
    onClose();
  }, reset);

  const leaveTo = (next: () => void) => {
    if (dialogRef.current?.open) dialogRef.current.close();
    else onClose();
    next();
  };

  return (
    <dialog ref={dialogRef} className="guide-dialog pause-dialog is-felt" aria-labelledby="pause-dialog-title" {...dialogProps}>
      <div className="guide-dialog-inner">
        <div className="guide-header">
          <h1 id="pause-dialog-title" className="guide-title">Paused</h1>
        </div>
        <nav className="menu-list" aria-label="Pause menu">
          <MenuItem lead onSelect={onClose}>Resume</MenuItem>
          <MenuItem onSelect={() => leaveTo(onOpenRunInfo)}>This Run</MenuItem>
          <MenuItem onSelect={() => leaveTo(onOpenHowToPlay)}>How to Play</MenuItem>
          <MenuItem onSelect={() => leaveTo(onOpenOptions)}>Options</MenuItem>
          {confirming === 'restart' ? (
            <MenuConfirm question="Start over from Act I?" confirm="Restart" onConfirm={() => leaveTo(onRestartRun)} onCancel={reset} />
          ) : (
            <MenuItem onSelect={() => setConfirming('restart')}>Restart Run</MenuItem>
          )}
          {confirming === 'abandon' ? (
            <MenuConfirm question="Lose this run?" confirm="Abandon" cancel="Keep" danger onConfirm={() => leaveTo(onAbandonRun)} onCancel={reset} />
          ) : (
            <MenuItem onSelect={() => setConfirming('abandon')}>Abandon Run</MenuItem>
          )}
          <MenuItem onSelect={() => leaveTo(onSaveAndExit)}>Save and Quit</MenuItem>
        </nav>
      </div>
    </dialog>
  );
}
