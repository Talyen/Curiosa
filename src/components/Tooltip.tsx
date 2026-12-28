import { sfx } from '../audio';
import { copyOf } from '../flight';
import { haptic } from '../haptics';
import { ARRIVE, GLIDE, prefersReducedMotion } from '../motion';
import { createPortal } from 'react-dom';
import {
  cloneElement,
  isValidElement,
  ReactElement,
  ReactNode,
  Ref,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

/** Where the mouse last came to rest. An element is entered before the move that reached it is counted here. */
const pointerAt = { x: -1, y: -1 };
if (typeof document !== 'undefined') {
  const note = (e: PointerEvent) => {
    pointerAt.x = e.clientX;
    pointerAt.y = e.clientY;
  };
  document.addEventListener('pointermove', note, { passive: true, capture: true });
  document.addEventListener('pointerdown', note, { passive: true, capture: true });
}

export type TooltipPlacement = 'top' | 'bottom' | 'left' | 'right';
type TooltipVariant = 'rich' | 'compact';
/**
 * - 'hover': Mouse/pen hover and keyboard focus. Touch never triggers hover.
 * - 'inspect': Hover/focus on desktop/keyboard + tap toggle on touch.
 * - 'long-press': Hover/focus on desktop/keyboard + press-and-hold peek on touch.
 */
type TooltipTriggerMode = 'hover' | 'inspect' | 'long-press';

interface TooltipProps {
  children: ReactElement;
  content: ReactNode;
  disabled?: boolean;
  variant?: TooltipVariant;
  preferred?: TooltipPlacement;
  triggerMode?: TooltipTriggerMode;
  /** Omit aria-describedby when tooltip text duplicates the trigger's accessible name. */
  omitAriaDescription?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Called when a touch long-press activates so parents (e.g. sweep-select) can cancel. */
  onLongPressStart?: () => void;
  /** Begin to rise under any touch that lingers, well before a long press. It doesn't stop the press. */
  eager?: boolean;
  tooltipClassName?: string;
  /** Stand to the side of the closest element matching this, not just of the trigger. */
  beside?: string;
}

const EDGE_PAD = 12;
const DESKTOP_GAP = 10;
const TOUCH_GAP = 18;
const CARET_CLAMP = 14;
const RICH_OPEN_DELAY = 220;
const COMPACT_OPEN_DELAY = 320;
const CLOSE_GRACE_MS = 85;
const WARM_WINDOW_MS = 250;
/** From one thing to its neighbor. Long enough that a pointer passing over a whole row doesn't open them all. */
const WARM_OPEN_DELAY = 70;
const LEAVE_MS = 150;
const HANDOFF_MS = 280;
/** Farther than this, a tooltip opens afresh and doesn't slide over. */
const HANDOFF_REACH = 420;
const LONG_PRESS_MS = 350;
/** A press this long shows there is something to read. Let go before a long press, it still presses. */
const GLIMPSE_MS = 130;
const MOVE_CANCEL_PX = 8;

// Single-active tooltip coordinator + warm-handoff timestamp
let activeId: string | null = null;
let activeClose: (() => void) | null = null;
let lastClosedAt = 0;
/** Where the last one lay, so the next can set out from there. */
let lastPlace: { left: number; top: number } | null = null;

/** A tooltip sinks back toward what it was about. A copy does so, since the real one is gone at once. */
function sinkAway(tip: HTMLElement) {
  const host = tip.parentElement;
  if (!host || prefersReducedMotion()) return;
  const at = tip.getBoundingClientRect();
  if (!at.width) return;
  const look = getComputedStyle(tip);
  const start = { opacity: look.opacity, scale: look.scale, translate: look.translate };
  const origin = look.transformOrigin;
  const ghost = copyOf(tip, new DOMRect(tip.offsetLeft, tip.offsetTop, tip.offsetWidth, tip.offsetHeight), host);
  ghost.removeAttribute('role');
  ghost.style.left = tip.style.left;
  ghost.style.top = tip.style.top;
  ghost.style.transformOrigin = origin;
  try {
    ghost.showPopover?.();
  } catch {
    // It fades beneath whatever else is in the top layer.
  }
  const leave = ghost.animate([start, { opacity: 0, scale: '0.97', translate: start.translate }], { duration: LEAVE_MS, easing: GLIDE, fill: 'forwards' });
  leave.onfinish = leave.oncancel = () => ghost.remove();
}

/** Immediately close any open tooltip across the app (e.g. on cast start or dialog open). */
export function dismissAllTooltips() {
  activeClose?.();
}

function assignRef<T>(ref: Ref<T> | undefined, value: T | null) {
  if (!ref) return;
  if (typeof ref === 'function') ref(value);
  else (ref as { current: T | null }).current = value;
}

interface ComputedPos {
  left: number;
  top: number;
  placement: TooltipPlacement;
  caretOffset: number;
}

function computePosition(
  tr: DOMRect,
  tipW: number,
  tipH: number,
  preferred: TooltipPlacement,
  gap: number,
  side: { left: number; right: number } = tr
): ComputedPos {
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  const fits = (place: TooltipPlacement): boolean => {
    if (place === 'top') return tr.top - tipH - gap >= EDGE_PAD;
    if (place === 'bottom') return tr.bottom + tipH + gap <= vh - EDGE_PAD;
    if (place === 'right') return side.right + tipW + gap <= vw - EDGE_PAD;
    return side.left - tipW - gap >= EDGE_PAD;
  };

  const order: Record<TooltipPlacement, TooltipPlacement[]> = {
    top: ['top', 'bottom', 'right', 'left'],
    bottom: ['bottom', 'top', 'right', 'left'],
    right: ['right', 'left', 'bottom', 'top'],
    left: ['left', 'right', 'bottom', 'top'],
  };

  const placement = order[preferred].find(fits) ?? preferred;

  let left = 0;
  let top = 0;

  if (placement === 'top' || placement === 'bottom') {
    left = tr.left + tr.width / 2 - tipW / 2;
    left = Math.max(EDGE_PAD, Math.min(vw - tipW - EDGE_PAD, left));
    top = placement === 'top' ? tr.top - tipH - gap : tr.bottom + gap;
    top = Math.max(EDGE_PAD, Math.min(vh - tipH - EDGE_PAD, top));
    const caretOffset = Math.max(
      CARET_CLAMP,
      Math.min(tipW - CARET_CLAMP, tr.left + tr.width / 2 - left)
    );
    return { left, top, placement, caretOffset };
  }

  top = tr.top + tr.height / 2 - tipH / 2;
  top = Math.max(EDGE_PAD, Math.min(vh - tipH - EDGE_PAD, top));
  left = placement === 'right' ? side.right + gap : side.left - tipW - gap;
  left = Math.max(EDGE_PAD, Math.min(vw - tipW - EDGE_PAD, left));
  const caretOffset = Math.max(
    CARET_CLAMP,
    Math.min(tipH - CARET_CLAMP, tr.top + tr.height / 2 - top)
  );
  return { left, top, placement, caretOffset };
}

type TriggerElementProps = {
  ref?: Ref<HTMLElement>;
  'aria-describedby'?: string;
  'aria-expanded'?: boolean;
  onPointerEnter?: (e: React.PointerEvent<HTMLElement>) => void;
  onPointerLeave?: (e: React.PointerEvent<HTMLElement>) => void;
  onPointerDown?: (e: React.PointerEvent<HTMLElement>) => void;
  onPointerMove?: (e: React.PointerEvent<HTMLElement>) => void;
  onPointerUp?: (e: React.PointerEvent<HTMLElement>) => void;
  onPointerCancel?: (e: React.PointerEvent<HTMLElement>) => void;
  onClick?: (e: React.MouseEvent<HTMLElement>) => void;
  onFocus?: (e: React.FocusEvent<HTMLElement>) => void;
  onBlur?: (e: React.FocusEvent<HTMLElement>) => void;
  onContextMenu?: (e: React.MouseEvent<HTMLElement>) => void;
};

export function Tooltip({
  children,
  content,
  disabled = false,
  variant = 'rich',
  preferred = 'top',
  triggerMode = 'hover',
  omitAriaDescription = false,
  onOpenChange,
  onLongPressStart,
  eager = false,
  tooltipClassName = '',
  beside,
}: TooltipProps) {
  const tipId = useId();
  const triggerRef = useRef<HTMLElement | null>(null);
  const tipRef = useRef<HTMLDivElement | null>(null);

  const [open, setOpen] = useState(false);
  const [touchPeek, setTouchPeek] = useState(false);
  const [pos, setPos] = useState<ComputedPos>({
    left: 0,
    top: 0,
    placement: preferred,
    caretOffset: 24,
  });

  const openTimer = useRef<number>(0);
  const closeTimer = useRef<number>(0);
  const longPressTimer = useRef<number>(0);
  const glimpseTimer = useRef<number>(0);
  /** It rose under a press that isn't long yet. */
  const glimpsed = useRef(false);
  const endGlimpse = () => {
    window.clearTimeout(glimpseTimer.current);
    if (glimpsed.current) closeNow();
    glimpsed.current = false;
  };
  const pressOrigin = useRef<{ x: number; y: number; pointerId: number } | null>(null);
  const didLongPress = useRef(false);
  const stillPointer = useRef(false);
  const suppressClick = useRef(false);
  const lastPointerType = useRef<string>('mouse');
  /** Opened by resting the pointer on it, and not by asking for it. */
  const byHover = useRef(false);
  /** Handed over from a neighbor, so it slides from there instead of growing in place. */
  const handedFrom = useRef<{ left: number; top: number } | null>(null);
  const onOpenChangeRef = useRef(onOpenChange);
  onOpenChangeRef.current = onOpenChange;

  const clearTimers = useCallback(() => {
    window.clearTimeout(openTimer.current);
    window.clearTimeout(closeTimer.current);
    window.clearTimeout(longPressTimer.current);
    window.clearTimeout(glimpseTimer.current);
  }, []);

  const closeNow = useCallback(() => {
    clearTimers();
    if (activeId === tipId) {
      activeId = null;
      activeClose = null;
      lastClosedAt = performance.now();
      if (tipRef.current) {
        lastPlace = { left: tipRef.current.offsetLeft, top: tipRef.current.offsetTop };
        sinkAway(tipRef.current);
      }
    }
    setOpen(false);
    setTouchPeek(false);
  }, [clearTimers, tipId]);

  const openNow = useCallback(
    (isTouchPeek = false) => {
      if (disabled) return;
      clearTimers();
      if (activeId && activeId !== tipId) {
        activeClose?.();
      }
      handedFrom.current = performance.now() - lastClosedAt < WARM_WINDOW_MS ? lastPlace : null;
      activeId = tipId;
      activeClose = closeNow;
      setTouchPeek(isTouchPeek);
      setOpen(true);
    },
    [disabled, clearTimers, tipId, closeNow]
  );

  const scheduleOpen = useCallback(() => {
    if (disabled) return;
    window.clearTimeout(closeTimer.current);
    window.clearTimeout(openTimer.current);
    byHover.current = true;
    const isWarm = activeId !== null || performance.now() - lastClosedAt < WARM_WINDOW_MS;
    const delay = isWarm ? WARM_OPEN_DELAY : variant === 'compact' ? COMPACT_OPEN_DELAY : RICH_OPEN_DELAY;
    openTimer.current = window.setTimeout(() => openNow(false), delay);
  }, [disabled, variant, openNow]);

  const scheduleClose = useCallback(() => {
    window.clearTimeout(openTimer.current);
    window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(closeNow, CLOSE_GRACE_MS);
  }, [closeNow]);

  // Close immediately when disabled turns true
  useEffect(() => {
    if (disabled && open) closeNow();
  }, [disabled, open, closeNow]);

  // Notify parent of open state changes
  useEffect(() => {
    onOpenChangeRef.current?.(open);
  }, [open]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      clearTimers();
      if (activeId === tipId) {
        activeId = null;
        activeClose = null;
      }
    };
  }, [clearTimers, tipId]);

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    const tip = tipRef.current;
    if (!trigger || !tip) return;
    const tr = trigger.getBoundingClientRect();
    const tipW = tip.offsetWidth || 224;
    const tipH = tip.offsetHeight || 72;
    const gap = touchPeek ? TOUCH_GAP : DESKTOP_GAP;
    const group = beside ? trigger.closest(beside)?.getBoundingClientRect() : undefined;
    const next = computePosition(tr, tipW, tipH, preferred, gap, group);
    setPos(next);
    return next;
  }, [preferred, touchPeek, beside]);

  // Promote into top layer via native Popover API when available, and track position / dismissal.
  useLayoutEffect(() => {
    if (!open) return;
    const tip = tipRef.current;
    if (tip && typeof tip.showPopover === 'function') {
      try {
        if (!tip.matches(':popover-open')) tip.showPopover();
      } catch {
        // Ignore if element is detached or already open
      }
    }
    const place = updatePosition();
    const from = handedFrom.current;
    handedFrom.current = null;
    if (tip && place && from && !prefersReducedMotion() && Math.hypot(from.left - place.left, from.top - place.top) < HANDOFF_REACH) {
      tip.style.animation = 'none';
      tip.animate(
        [{ translate: `${from.left - place.left}px ${from.top - place.top}px` }, { translate: '0 0' }],
        { duration: HANDOFF_MS, easing: ARRIVE }
      );
      tip.animate([{ opacity: 0 }, { opacity: 1 }], { duration: LEAVE_MS, easing: 'ease-out' });
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      // A tooltip that only happened to be under the pointer doesn't use up the key.
      if (!byHover.current) {
        e.preventDefault();
        e.stopPropagation();
      }
      closeNow();
    };

    const onPointerDownOutside = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target) || tipRef.current?.contains(target)) return;
      closeNow();
    };

    const onScroll = () => {
      const trigger = triggerRef.current;
      if (!trigger) return;
      const tr = trigger.getBoundingClientRect();
      const scrollHost = trigger.closest('.guide-body');
      if (scrollHost) {
        const sr = scrollHost.getBoundingClientRect();
        if (tr.bottom < sr.top || tr.top > sr.bottom) {
          closeNow();
          return;
        }
      }
      updatePosition();
    };

    window.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('pointerdown', onPointerDownOutside, true);
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', onScroll, true);

    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('pointerdown', onPointerDownOutside, true);
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', onScroll, true);
      if (tip && typeof tip.hidePopover === 'function') {
        try {
          if (tip.matches(':popover-open')) tip.hidePopover();
        } catch {
          // Ignore
        }
      }
    };
  }, [open, updatePosition, closeNow]);

  if (!isValidElement(children)) {
    return children;
  }

  const childProps = children.props as TriggerElementProps;

  const mergedProps: TriggerElementProps = {
    ref: (node: HTMLElement | null) => {
      triggerRef.current = node;
      assignRef(childProps.ref, node);
    },
    onPointerEnter: (e) => {
      childProps.onPointerEnter?.(e);
      if (e.pointerType === 'touch') return;
      lastPointerType.current = e.pointerType;
      // Something laid beneath a pointer that never moved hasn't been asked about, so it waits for the pointer to move.
      stillPointer.current = e.clientX === pointerAt.x && e.clientY === pointerAt.y;
      if (!stillPointer.current) scheduleOpen();
    },
    onPointerLeave: (e) => {
      childProps.onPointerLeave?.(e);
      if (e.pointerType === 'touch') return;
      stillPointer.current = false;
      scheduleClose();
    },
    onPointerDown: (e) => {
      lastPointerType.current = e.pointerType;
      childProps.onPointerDown?.(e);

      if (e.pointerType === 'touch' && triggerMode === 'long-press' && !disabled) {
        didLongPress.current = false;
        pressOrigin.current = { x: e.clientX, y: e.clientY, pointerId: e.pointerId };
        window.clearTimeout(longPressTimer.current);
        window.clearTimeout(glimpseTimer.current);
        glimpsed.current = false;
        const hold = () => {
          didLongPress.current = true;
          haptic.tap();
          suppressClick.current = true;
          onLongPressStart?.();
          byHover.current = false;
          if (!glimpsed.current) openNow(true);
        };
        longPressTimer.current = window.setTimeout(hold, LONG_PRESS_MS);
        if (eager) {
          glimpseTimer.current = window.setTimeout(() => {
            glimpsed.current = true;
            byHover.current = false;
            // Opening clears every timer, so the long press is counted on from here.
            openNow(true);
            longPressTimer.current = window.setTimeout(hold, LONG_PRESS_MS - GLIMPSE_MS);
          }, GLIMPSE_MS);
        }
      }
    },
    onPointerMove: (e) => {
      childProps.onPointerMove?.(e);
      if (stillPointer.current && (e.movementX || e.movementY)) {
        stillPointer.current = false;
        scheduleOpen();
      }
      const origin = pressOrigin.current;
      if (origin && e.pointerId === origin.pointerId) {
        if (Math.hypot(e.clientX - origin.x, e.clientY - origin.y) > MOVE_CANCEL_PX) {
          window.clearTimeout(longPressTimer.current);
          pressOrigin.current = null;
          if (!didLongPress.current) endGlimpse();
        }
      }
    },
    onPointerUp: (e) => {
      childProps.onPointerUp?.(e);
      window.clearTimeout(longPressTimer.current);
      pressOrigin.current = null;
      if (!didLongPress.current) endGlimpse();
      if (didLongPress.current) {
        didLongPress.current = false;
        closeNow();
        window.setTimeout(() => {
          suppressClick.current = false;
        }, 60);
      }
    },
    onPointerCancel: (e) => {
      childProps.onPointerCancel?.(e);
      window.clearTimeout(longPressTimer.current);
      pressOrigin.current = null;
      if (!didLongPress.current) endGlimpse();
      if (didLongPress.current) {
        didLongPress.current = false;
        suppressClick.current = false;
        closeNow();
      }
    },
    onContextMenu: (e) => {
      if (triggerMode === 'long-press' && (lastPointerType.current === 'touch' || didLongPress.current)) {
        e.preventDefault();
      }
      childProps.onContextMenu?.(e);
    },
    onClick: (e) => {
      if (suppressClick.current) {
        e.preventDefault();
        e.stopPropagation();
        suppressClick.current = false;
        return;
      }
      childProps.onClick?.(e);
      if (disabled) return;
      if (triggerMode !== 'inspect') {
        // The press has its own answer, which the tooltip would lie across.
        closeNow();
        return;
      }
      // A mouse has already opened it by hovering, so its press only sounds.
      const toggles = lastPointerType.current === 'touch' || e.detail === 0;
      sfx.goods(!(toggles && open));
      if (toggles) {
        byHover.current = false;
        if (open) closeNow();
        else openNow(false);
      }
    },
    onFocus: (e) => {
      childProps.onFocus?.(e);
      if (
        !disabled &&
        // Only for someone moving by keyboard. A closing dialog hands focus back, and that is not a question.
        document.documentElement.dataset.keyboard !== undefined
      ) {
        lastPointerType.current = 'mouse';
        byHover.current = false;
        openNow(false);
      }
    },
    onBlur: (e) => {
      childProps.onBlur?.(e);
      const related = e.relatedTarget as Node | null;
      if (related && (triggerRef.current?.contains(related) || tipRef.current?.contains(related))) {
        return;
      }
      closeNow();
    },
  };

  if (!disabled) {
    if (triggerMode === 'inspect') {
      mergedProps['aria-expanded'] = open;
      if (!omitAriaDescription && open) mergedProps['aria-describedby'] = tipId;
    } else if (!omitAriaDescription) {
      mergedProps['aria-describedby'] = open ? tipId : undefined;
    }
  }

  const triggerElement = cloneElement(children, mergedProps);

  const portalTarget =
    typeof document !== 'undefined'
      ? triggerRef.current?.closest('dialog') ?? document.body
      : null;

  const bubble =
    open && portalTarget
      ? createPortal(
          <div
            id={tipId}
            ref={tipRef}
            role="tooltip"
            {...({ popover: 'manual' } as Record<string, string>)}
            data-placement={pos.placement}
            className={`curiosa-tooltip is-${variant} ${touchPeek ? 'is-touch-peek' : ''} ${tooltipClassName}`}
            style={
              {
                left: `${pos.left}px`,
                top: `${pos.top}px`,
                '--caret-offset': `${pos.caretOffset}px`,
              } as React.CSSProperties
            }
            onPointerEnter={(e) => {
              if (e.pointerType === 'touch') return;
              window.clearTimeout(closeTimer.current);
            }}
            onPointerLeave={(e) => {
              if (e.pointerType === 'touch') return;
              scheduleClose();
            }}
          >
            {content}
          </div>,
          portalTarget
        )
      : null;

  return (
    <>
      {triggerElement}
      {bubble}
    </>
  );
}
