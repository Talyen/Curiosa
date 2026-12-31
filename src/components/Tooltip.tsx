import { sfx } from '../audio';
import { haptic } from '../haptics';
import { createPortal } from 'react-dom';
import {
  cloneElement,
  isValidElement,
  type ReactElement,
  type ReactNode,
  type Ref,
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
 * - 'tap': As 'long-press', and a tap on touch reads it as well, in place of pressing it. Only for what a finger can use another way.
 */
type TooltipTriggerMode = 'hover' | 'inspect' | 'long-press' | 'tap';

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
  tooltipClassName?: string;
  /** Turning true raises it at once, for something that has just changed under the pointer or finger. */
  summoned?: boolean;
  /** Stand to the side of the closest element matching this, not just of the trigger. */
  beside?: string;
}

const EDGE_PAD = 12;
const DESKTOP_GAP = 10;
const TOUCH_GAP = 18;
const CARET_CLAMP = 14;
/** Long enough that a pointer passing over raises nothing. */
const RICH_OPEN_DELAY = 120;
const COMPACT_OPEN_DELAY = 250;
/** This soon after one closes, the next opens at once and without an entrance. It covers the gap between neighbors. */
const WARM_WINDOW_MS = 300;
const LONG_PRESS_MS = 350;
const MOVE_CANCEL_PX = 8;

// Only one is ever open
let activeId: string | null = null;
let activeClose: (() => void) | null = null;
let lastClosedAt = 0;

/** Something is being carried, and paper would lie across where it is going. */
let hushed = false;
export function hushTooltips(on: boolean) {
  hushed = on;
  if (on) activeClose?.();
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
  side: { left: number; right: number } = tr,
  bottom = tr.bottom
): ComputedPos {
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  const fits = (place: TooltipPlacement): boolean => {
    if (place === 'top') return tr.top - tipH - gap >= EDGE_PAD;
    if (place === 'bottom') return bottom + tipH + gap <= vh - EDGE_PAD;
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
    top = placement === 'top' ? tr.top - tipH - gap : bottom + gap;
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
  tooltipClassName = '',
  summoned = false,
  beside,
}: TooltipProps) {
  const tipId = useId();
  const triggerRef = useRef<HTMLElement | null>(null);
  const tipRef = useRef<HTMLDivElement | null>(null);

  const [open, setOpen] = useState(false);
  const [touchPeek, setTouchPeek] = useState(false);
  /** Follows straight on from another, so it is simply there. */
  const [follows, setFollows] = useState(false);
  const [pos, setPos] = useState<ComputedPos>({
    left: 0,
    top: 0,
    placement: preferred,
    caretOffset: 24,
  });

  const openTimer = useRef<number>(0);
  const longPressTimer = useRef<number>(0);
  const pressOrigin = useRef<{ x: number; y: number; pointerId: number } | null>(null);
  const didLongPress = useRef(false);
  const stillPointer = useRef(false);
  const suppressClick = useRef(false);
  const lastPointerType = useRef<string>('mouse');
  /** Opened by resting the pointer on it, and not by asking for it. */
  const byHover = useRef(false);
  const onOpenChangeRef = useRef(onOpenChange);
  onOpenChangeRef.current = onOpenChange;

  const clearTimers = useCallback(() => {
    window.clearTimeout(openTimer.current);
    window.clearTimeout(longPressTimer.current);
  }, []);

  const closeNow = useCallback(() => {
    clearTimers();
    if (activeId === tipId) {
      activeId = null;
      activeClose = null;
      lastClosedAt = performance.now();
    }
    setOpen(false);
    setTouchPeek(false);
  }, [clearTimers, tipId]);

  const openNow = useCallback(
    (isTouchPeek = false) => {
      if (disabled || hushed) return;
      clearTimers();
      if (activeId && activeId !== tipId) {
        activeClose?.();
      }
      setFollows(performance.now() - lastClosedAt < WARM_WINDOW_MS);
      activeId = tipId;
      activeClose = closeNow;
      setTouchPeek(isTouchPeek);
      setOpen(true);
    },
    [disabled, clearTimers, tipId, closeNow]
  );

  const scheduleOpen = useCallback(() => {
    if (disabled) return;
    window.clearTimeout(openTimer.current);
    byHover.current = true;
    if (activeId !== null || performance.now() - lastClosedAt < WARM_WINDOW_MS) {
      openNow(false);
      return;
    }
    openTimer.current = window.setTimeout(() => openNow(false), variant === 'compact' ? COMPACT_OPEN_DELAY : RICH_OPEN_DELAY);
  }, [disabled, variant, openNow]);

  // Close immediately when disabled turns true
  useEffect(() => {
    if (disabled && open) closeNow();
  }, [disabled, open, closeNow]);

  const openNowRef = useRef(openNow);
  openNowRef.current = openNow;
  useEffect(() => {
    if (!summoned) return;
    // A mouse that has moved on is no longer asking.
    const asked = triggerRef.current?.matches(':focus-visible') || lastPointerType.current === 'touch';
    if (!asked && !triggerRef.current?.matches(':hover')) return;
    byHover.current = !asked;
    openNowRef.current(false);
  }, [summoned]);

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
    // A price can hang below the button. Leave it visible when opening underneath.
    const foot = trigger.querySelector('[data-tooltip-foot]');
    const bottom = foot?.getBoundingClientRect().bottom;
    const tipW = tip.offsetWidth || 224;
    const tipH = tip.offsetHeight || 72;
    const gap = touchPeek ? TOUCH_GAP : DESKTOP_GAP;
    const group = beside ? trigger.closest(beside)?.getBoundingClientRect() : undefined;
    const next = computePosition(tr, tipW, tipH, preferred, gap, group, bottom);
    setPos((prev) =>
      prev && prev.left === next.left && prev.top === next.top && prev.placement === next.placement && prev.caretOffset === next.caretOffset
        ? prev
        : next
    );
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
    updatePosition();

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
      if (triggerRef.current?.contains(target)) return;
      // The sale it brings up stands beside it, and has to stay for the press on it.
      if ((target as Element).closest?.('.sell-tag') && triggerRef.current?.parentElement?.contains(target)) return;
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

  // Heard from the element itself. React works these out from pointerout, which Chrome can leave out once the thing
  // under the pointer has lifted, and then one tooltip stays up while the next never opens.
  const suppressClickTimer = useRef(0);
  useEffect(() => () => window.clearTimeout(suppressClickTimer.current), []);

  useEffect(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const enter = (e: PointerEvent) => {
      if (e.pointerType === 'touch' || activeId === tipId) return;
      lastPointerType.current = e.pointerType;
      // Something laid beneath a pointer that never moved hasn't been asked about, so it waits for the pointer to move.
      stillPointer.current = e.clientX === pointerAt.x && e.clientY === pointerAt.y;
      if (!stillPointer.current) scheduleOpen();
    };
    const leave = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      stillPointer.current = false;
      closeNow();
    };
    trigger.addEventListener('pointerenter', enter);
    trigger.addEventListener('pointerleave', leave);
    return () => {
      trigger.removeEventListener('pointerenter', enter);
      trigger.removeEventListener('pointerleave', leave);
    };
  }, [scheduleOpen, closeNow, tipId]);

  const childRef = isValidElement(children) ? (children.props as TriggerElementProps).ref : undefined;
  const childRefLatest = useRef(childRef);
  childRefLatest.current = childRef;
  const setTriggerNode = useCallback((node: HTMLElement | null) => {
    triggerRef.current = node;
    assignRef(childRefLatest.current, node);
  }, []);

  if (!isValidElement(children)) {
    return children;
  }

  const childProps = children.props as TriggerElementProps;
  const holds = triggerMode === 'long-press' || triggerMode === 'tap';

  const mergedProps: TriggerElementProps = {
    ref: setTriggerNode,
    onPointerDown: (e) => {
      lastPointerType.current = e.pointerType;
      window.clearTimeout(suppressClickTimer.current);
      suppressClick.current = false;
      childProps.onPointerDown?.(e);

      if (e.pointerType === 'touch' && holds && !disabled) {
        didLongPress.current = false;
        pressOrigin.current = { x: e.clientX, y: e.clientY, pointerId: e.pointerId };
        window.clearTimeout(longPressTimer.current);
        longPressTimer.current = window.setTimeout(() => {
          didLongPress.current = true;
          haptic.tap();
          suppressClick.current = true;
          onLongPressStart?.();
          byHover.current = false;
          openNow(true);
        }, LONG_PRESS_MS);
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
        }
      }
    },
    onPointerUp: (e) => {
      childProps.onPointerUp?.(e);
      window.clearTimeout(longPressTimer.current);
      pressOrigin.current = null;
      if (didLongPress.current) {
        didLongPress.current = false;
        closeNow();
        window.clearTimeout(suppressClickTimer.current);
        suppressClickTimer.current = window.setTimeout(() => {
          suppressClick.current = false;
        }, 60);
      }
    },
    onPointerCancel: (e) => {
      childProps.onPointerCancel?.(e);
      window.clearTimeout(longPressTimer.current);
      pressOrigin.current = null;
      if (didLongPress.current) {
        didLongPress.current = false;
        suppressClick.current = false;
        closeNow();
      }
    },
    onContextMenu: (e) => {
      if (holds && (lastPointerType.current === 'touch' || didLongPress.current)) {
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
      // A press made by a drag, a key or a screen reader has no tap behind it, and goes through.
      const reads = triggerMode === 'tap' && !disabled && e.isTrusted && e.detail > 0 && lastPointerType.current === 'touch';
      if (reads) {
        sfx.goods(!open);
        byHover.current = false;
        if (open) closeNow();
        else openNow(true);
        return;
      }
      childProps.onClick?.(e);
      if (disabled || e.defaultPrevented) return;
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
      if (related && triggerRef.current?.contains(related)) {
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
            className={`curiosa-tooltip is-${variant} ${follows ? 'is-following' : ''} ${tooltipClassName}`}
            style={
              {
                left: `${pos.left}px`,
                top: `${pos.top}px`,
                '--caret-offset': `${pos.caretOffset}px`,
              } as React.CSSProperties
            }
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
