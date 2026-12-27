import { useRef, useState } from 'react';
import { MenuConfirm, MenuItem } from './MenuList';
import { useModalDialog } from './useModalDialog';

interface PauseDialogProps {
  open: boolean;
  onClose: () => void;
  onOpenRunInfo: () => void;
  onOpenOptions: () => void;
  daily: boolean;
  sessionOnly: boolean;
  onRestartRun: () => void;
  onSaveAndExit: () => void;
}

export function PauseDialog({
  open,
  onClose,
  onOpenRunInfo,
  onOpenOptions,
  daily,
  sessionOnly,
  onRestartRun,
  onSaveAndExit,
}: PauseDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [confirming, setConfirming] = useState(false);
  const reset = () => setConfirming(false);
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
          <MenuItem onSelect={() => leaveTo(onOpenOptions)}>Options</MenuItem>
          {confirming ? (
            <MenuConfirm question={daily ? 'Replay this Daily Deal?' : 'Replay with current unlocks?'} confirm="Restart" onConfirm={() => leaveTo(onRestartRun)} onCancel={reset} />
          ) : (
            <MenuItem onSelect={() => setConfirming(true)}>Restart Run</MenuItem>
          )}
          <MenuItem note={sessionOnly ? 'Session only' : 'On this device'} onSelect={() => leaveTo(onSaveAndExit)}>
            {sessionOnly ? 'Return to Menu' : 'Save and Quit'}
          </MenuItem>
        </nav>
      </div>
    </dialog>
  );
}
