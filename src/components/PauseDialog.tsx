import { useRef } from 'react';
import { MenuItem } from './MenuList';
import { useModalDialog } from './useModalDialog';

interface PauseDialogProps {
  open: boolean;
  onClose: () => void;
  onOpenRunInfo: () => void;
  onOpenOptions: () => void;
  sessionOnly: boolean;
  onRestartRun: () => void;
  onSaveAndExit: () => void;
}

export function PauseDialog({
  open,
  onClose,
  onOpenRunInfo,
  onOpenOptions,
  sessionOnly,
  onRestartRun,
  onSaveAndExit,
}: PauseDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const dialogProps = useModalDialog(dialogRef, open, onClose);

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
          <MenuItem note={sessionOnly ? 'Session only' : 'On this device'} onSelect={() => leaveTo(onSaveAndExit)}>
            {sessionOnly ? 'Return to Menu' : 'Save and Quit'}
          </MenuItem>
          {/* Last, away from what is pressed most, since it gives up the run. */}
          <MenuItem note="Starts again from Act I" onSelect={() => leaveTo(onRestartRun)}>Restart Run</MenuItem>
        </nav>
      </div>
    </dialog>
  );
}
