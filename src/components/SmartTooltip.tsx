import { createPortal } from 'react-dom';
import {
  cloneElement,
  isValidElement,
  ReactElement,
  ReactNode,
  useCallback,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

interface SmartTooltipProps {
  children: ReactNode;
  content: ReactNode;
  className?: string;
}

const EDGE_PAD = 12;
const GAP = 10;

export function SmartTooltip({ children, content, className = '' }: SmartTooltipProps) {
  const triggerRef = useRef<HTMLDivElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const tipId = useId();
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ left: number; top: number; placement: 'top' | 'bottom' }>({
    left: 0,
    top: 0,
    placement: 'top',
  });

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    const tip = tipRef.current;
    if (!trigger || !tip) return;

    const tr = trigger.getBoundingClientRect();
    const tipW = tip.offsetWidth || 215;
    const tipH = tip.offsetHeight || 76;

    // Center horizontally over trigger, then clamp within viewport margins
    let left = tr.left + tr.width / 2 - tipW / 2;
    left = Math.max(EDGE_PAD, Math.min(window.innerWidth - tipW - EDGE_PAD, left));

    // Prefer above; flip below if insufficient room at top, then clamp within viewport
    let placement: 'top' | 'bottom' = 'top';
    let top = tr.top - tipH - GAP;
    if (top < EDGE_PAD && tr.bottom + tipH + GAP <= window.innerHeight - EDGE_PAD) {
      placement = 'bottom';
      top = tr.bottom + GAP;
    } else if (top < EDGE_PAD) {
      top = EDGE_PAD;
    }
    top = Math.max(EDGE_PAD, Math.min(window.innerHeight - tipH - EDGE_PAD, top));

    setPos({ left, top, placement });
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
    const dismissKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      setOpen(false);
    };
    const dismissOutside = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target) || tipRef.current?.contains(target)) return;
      setOpen(false);
    };
    document.addEventListener('keydown', dismissKey);
    document.addEventListener('pointerdown', dismissOutside);
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      document.removeEventListener('keydown', dismissKey);
      document.removeEventListener('pointerdown', dismissOutside);
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [open, updatePosition]);

  // Attach aria-describedby to the interactive trigger child when open.
  const triggerChild = isValidElement(children)
    ? cloneElement(children as ReactElement<{ 'aria-describedby'?: string; onClick?: (e: React.MouseEvent) => void }>, {
        'aria-describedby': open ? tipId : undefined,
        onClick: (e: React.MouseEvent) => {
          (children as ReactElement<{ onClick?: (e: React.MouseEvent) => void }>).props.onClick?.(e);
          setOpen((v) => !v);
        },
      })
    : children;

  return (
    <div
      ref={triggerRef}
      className={`smart-tip-wrap ${className}`}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOpen(false);
      }}
    >
      {triggerChild}
      {open && createPortal(
        <div
          id={tipId}
          ref={tipRef}
          className={`smart-tooltip is-${pos.placement}`}
          role="tooltip"
          style={{ left: `${pos.left}px`, top: `${pos.top}px` }}
        >
          {content}
        </div>,
        // A transformed card fan would otherwise offset fixed coordinates.
        triggerRef.current?.closest('dialog') ?? document.body
      )}
    </div>
  );
}
