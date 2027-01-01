import { type RefObject, type SyntheticEvent, useCallback, useEffect, useRef } from 'react';
import { sfx } from '../audio';
import { dismissAllTooltips } from './Tooltip';

let supportsDisplayTransition: boolean | undefined;
function canTransitionDisplay(): boolean {
  if (supportsDisplayTransition !== undefined) return supportsDisplayTransition;
  if (!window.CSS?.supports?.('transition-behavior', 'allow-discrete') || !document.body) {
    return false;
  }
  const probe = document.createElement('div');
  probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;';
  document.body.appendChild(probe);
  getComputedStyle(probe).display;
  probe.style.display = 'none';
  supportsDisplayTransition = getComputedStyle(probe).display === 'block';
  probe.remove();
  return supportsDisplayTransition;
}

function supportsTopLayerExit(): boolean {
  return Boolean(window.CSS?.supports?.('overlay', 'auto') && canTransitionDisplay());
}

async function closeTopLayer(dialog: HTMLDialogElement) {
  if (!dialog.open) return;
  if (!supportsTopLayerExit()) {
    if (dialog.hasAttribute('data-closing')) return;
    dialog.setAttribute('data-closing', '');
    const animations = dialog.getAnimations({ subtree: false });
    if (animations.length > 0) {
      await Promise.race([
        Promise.allSettled(animations.map((a) => a.finished)),
        new Promise((r) => window.setTimeout(r, 400)),
      ]);
    }
    if (!dialog.hasAttribute('data-closing')) return;
    dialog.removeAttribute('data-closing');
  }
  if (dialog.open) dialog.close();
}

/**
 * Syncs a native `<dialog>` with React's `open` prop, animates top-layer exits
 * in browsers without `overlay` / discrete `display` transitions, and adds the
 * backdrop-click fallback for browsers without `closedby="any"`.
 */
export function useModalDialog(
  dialogRef: RefObject<HTMLDialogElement | null>,
  open: boolean,
  onClose: () => void,
  onOpen?: () => void
) {
  const onOpenRef = useRef(onOpen);
  onOpenRef.current = onOpen;
  const openRef = useRef(open);
  openRef.current = open;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      dialog.removeAttribute('data-closing');
      if (!dialog.open) {
        dismissAllTooltips();
        onOpenRef.current?.();
        dialog.showModal();
        sfx.sheet(true, dialog.classList.contains('is-felt'));
      }
    } else if (dialog.open) {
      dismissAllTooltips();
      void closeTopLayer(dialog);
    }
  }, [dialogRef, open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const onCancel = (e: Event) => {
      dismissAllTooltips();
      // Prevented by the dialog itself, which has gone back a step of its own.
      if (e.defaultPrevented || supportsTopLayerExit()) return;
      e.preventDefault();
      void closeTopLayer(dialog);
    };
    dialog.addEventListener('cancel', onCancel);

    if ('closedBy' in HTMLDialogElement.prototype) {
      return () => dialog.removeEventListener('cancel', onCancel);
    }

    const outside = (e: PointerEvent) => {
      if ((e.target as Element | null)?.closest('[popover]')) return false;
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };

    let pressedOutside = false;
    const onDown = (e: PointerEvent) => {
      pressedOutside = outside(e);
    };
    const onUp = (e: PointerEvent) => {
      const wasOutside = pressedOutside;
      pressedOutside = false;
      if (wasOutside && outside(e)) {
        dismissAllTooltips();
        void closeTopLayer(dialog);
      }
    };
    const onCancelPointer = () => {
      pressedOutside = false;
    };

    dialog.addEventListener('pointerdown', onDown);
    dialog.addEventListener('pointerup', onUp);
    dialog.addEventListener('pointercancel', onCancelPointer);
    return () => {
      dialog.removeEventListener('cancel', onCancel);
      dialog.removeEventListener('pointerdown', onDown);
      dialog.removeEventListener('pointerup', onUp);
      dialog.removeEventListener('pointercancel', onCancelPointer);
    };
  }, [dialogRef]);

  const handleClose = useCallback((e?: SyntheticEvent) => {
    // React hands the close of a dialog inside this one up to it as well.
    if (e && e.target !== e.currentTarget) return;
    if (dialogRef.current) {
      dialogRef.current.removeAttribute('data-closing');
      dialogRef.current.returnValue = '';
    }
    sfx.sheet(false, Boolean(dialogRef.current?.classList.contains('is-felt')));
    if (openRef.current) onClose();
  }, [dialogRef, onClose]);

  return {
    onClose: handleClose,
    ...({ closedby: 'any' } as Record<string, string>),
  };
}
