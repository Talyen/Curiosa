import { type CSSProperties, type PointerEvent as ReactPointerEvent, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { sfx } from '../audio';
import { haptic } from '../haptics';
import { curioRule, FINISHES, slotsUsed } from '../game/finishes';
import type { Relic } from '../game/types';
import { prefersReducedMotion } from '../motion';
import { CurioArt } from './CurioArt';
import { dismissAllTooltips, Tooltip } from './Tooltip';
import { TooltipText } from './TooltipText';
import './curio-shelf.css';

/** A Curio acting on the hand being scored. */
export interface RelicFlare {
  relicId: string;
  badge: string;
  kind: 'power' | 'mult' | 'xmult';
  key: number;
}

interface CurioShelfProps {
  relics: Relic[];
  flare?: RelicFlare | null;
  /** Curios that would act on the cards now selected. */
  ready?: string[];
  /** A Curio the opponent has silenced for the next hand. */
  hushedId?: string;
  /** Owned Curios that are Bound (Omen VI) and cannot be sold. */
  boundIds?: string[];
  /** Nothing can be moved while a hand scores. */
  locked?: boolean;
  /** In the shop, a Curio can be picked out to sell. */
  selectedId?: string | null;
  onSelect?: (id: string, button: HTMLButtonElement) => void;
  /** Where a Curio that keeps count stands now. */
  standing?: (relic: Relic) => string | null;
  /** How many can be carried. The shop marks the free places; a fight has no use for them. */
  seats?: number;
  onMove: (id: string, to: number) => void;
}

/** Where a fight has room on both sides of the opponent. The same query lays them out in curio-shelf.css. */
const FLANKS = '(min-width: 961px) and (min-height: 761px)';
const watchFlanks = (changed: () => void) => {
  const query = window.matchMedia(FLANKS);
  query.addEventListener('change', changed);
  return () => query.removeEventListener('change', changed);
};

/** How far a press travels before it is a drag and not a tap. */
const DRAG_START = 6;

/**
 * The Curios being carried, lying on the table where they act. They trigger in this order, so
 * dragging one along the shelf changes how a hand scores.
 */
export function CurioShelf({ relics, flare = null, ready = [], hushedId, boundIds = [], locked = false, selectedId = null, onSelect, standing, seats: places = 0, onMove }: CurioShelfProps) {
  const seats = useRef(new Map<string, HTMLButtonElement>());
  const drag = useRef<{ id: string; pointer: number; x: number; y: number; grabX: number; grabY: number; live: boolean } | null>(null);
  const suppressClick = useRef(false);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  /** The order while a drag is under way. */
  const [order, setOrder] = useState<string[] | null>(null);
  const shown = order
    ? order.flatMap((id) => relics.find((r) => r.id === id) ?? [])
    : relics;
  const shownKey = shown.map((r) => r.id).join();

  const follow = () => {
    const d = drag.current;
    const el = d && seats.current.get(d.id);
    if (!d || !el || !d.live) return;
    el.style.translate = '0 0';
    const r = el.getBoundingClientRect();
    el.style.translate = `${d.x - d.grabX - r.left}px ${d.y - d.grabY - r.top}px`;
  };

  // Neighbors slide aside when the order changes. The Curio in hand stays under the pointer.
  const before = useRef(new Map<string, { left: number; top: number }>());
  useLayoutEffect(() => {
    const now = new Map<string, { left: number; top: number }>();
    seats.current.forEach((el, id) => now.set(id, { left: el.offsetLeft, top: el.offsetTop }));
    if (!prefersReducedMotion()) {
      now.forEach((to, id) => {
        const from = before.current.get(id);
        if (!from || drag.current?.id === id || (from.left === to.left && from.top === to.top)) return;
        seats.current.get(id)!.animate(
          [{ translate: `${from.left - to.left}px ${from.top - to.top}px` }, { translate: '0 0' }],
          { duration: 220, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
        );
      });
    }
    before.current = now;
    follow();
  }, [shownKey]);

  const onPointerDown = (e: ReactPointerEvent) => {
    if (locked || !e.isPrimary || e.button !== 0) return;
    const el = (e.target as Element).closest<HTMLButtonElement>('[data-curio]');
    if (!el) return;
    const r = el.getBoundingClientRect();
    drag.current = {
      id: el.dataset.curio!, pointer: e.pointerId, x: e.clientX, y: e.clientY,
      grabX: e.clientX - r.left, grabY: e.clientY - r.top, live: false,
    };
  };

  const onPointerMove = (e: ReactPointerEvent) => {
    const d = drag.current;
    if (!d || d.pointer !== e.pointerId) return;
    // A press let go beyond the shelf never reported back, so nothing is being held.
    if (locked || !e.buttons) {
      drop(false);
      return;
    }
    if (!d.live) {
      if (relics.length < 2 || Math.hypot(e.clientX - d.x, e.clientY - d.y) < DRAG_START) return;
      d.live = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      dismissAllTooltips();
      setDraggingId(d.id);
      setOrder(relics.map((r) => r.id));
      sfx.cardSelect(true);
    }
    d.x = e.clientX;
    d.y = e.clientY;
    follow();
    // Take the place of whichever seat the pointer is nearest.
    const host = e.currentTarget.getBoundingClientRect();
    const ids = shown.map((r) => r.id);
    let nearest = d.id;
    let best = Infinity;
    for (const id of ids) {
      const el = seats.current.get(id)!;
      const distance = Math.hypot(
        host.left + el.offsetLeft + el.offsetWidth / 2 - d.x,
        host.top + el.offsetTop + el.offsetHeight / 2 - d.y
      );
      if (distance < best) {
        best = distance;
        nearest = id;
      }
    }
    if (nearest === d.id) return;
    const next = ids.filter((id) => id !== d.id);
    next.splice(ids.indexOf(nearest), 0, d.id);
    setOrder(next);
    sfx.slip();
    haptic.tap();
  };

  const drop = (keep: boolean, pointerId?: number) => {
    const d = drag.current;
    if (!d || (pointerId !== undefined && d.pointer !== pointerId)) return;
    drag.current = null;
    if (!d.live) return;
    const el = seats.current.get(d.id);
    if (el) {
      const from = el.style.translate;
      el.style.translate = '';
      if (!prefersReducedMotion()) {
        el.animate([{ translate: from }, { translate: '0 0' }], { duration: 220, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
      }
    }
    suppressClick.current = true;
    window.setTimeout(() => { suppressClick.current = false; }, 0);
    setDraggingId(null);
    setOrder(null);
    sfx.cardSelect(false);
    if (keep && order) onMove(d.id, order.indexOf(d.id));
  };

  useEffect(() => {
    if (locked && drag.current) drop(false);
  }, [locked]);

  const flanking = useSyncExternalStore(watchFlanks, () => window.matchMedia(FLANKS).matches) && !onSelect;
  /** How many lie before the opponent. The rest follow on its other side. */
  const half = Math.ceil(relics.length / 2);
  const free = Math.max(0, places - slotsUsed(relics));
  if (!relics.length && !free) return null;
  return (
    <div
      className="curio-shelf"
      role="group"
      aria-label="Your Curios, in the order they trigger"
      data-many={relics.length + free > 3 || undefined}
      style={{ '--half': half } as CSSProperties}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={(e) => drop(true, e.pointerId)}
      onPointerCancel={(e) => drop(false, e.pointerId)}
    >
      {shown.map((relic, i) => {
        const acting = flare?.relicId === relic.id ? flare : null;
        const isBound = boundIds.includes(relic.id);
        return (
          <Tooltip
            key={relic.id}
            triggerMode={onSelect ? 'hover' : 'inspect'}
            preferred={onSelect ? 'top' : flanking ? 'bottom' : 'left'}
            beside={onSelect || flanking ? undefined : '.curio-shelf'}
            disabled={locked || draggingId !== null || selectedId === relic.id}
            content={
              <TooltipText
                title={relic.name}
                rarity={relic.rarity}
                rule={[curioRule(relic), standing?.(relic), isBound ? 'Bound: cannot be sold.' : null, relic.id === hushedId ? 'Silenced for this hand.' : null].filter(Boolean).join(' ')}
              />
            }
          >
            <button
              ref={(el) => {
                if (el) seats.current.set(relic.id, el);
                else seats.current.delete(relic.id);
              }}
              type="button"
              data-curio={relic.id}
              data-keep={`curio-${relic.id}`}
              className={`curio-seat ${draggingId === relic.id ? 'is-dragging' : ''} ${acting ? 'is-acting' : ''} ${!locked && ready.includes(relic.id) ? 'is-ready' : ''} ${isBound ? 'is-bound' : ''} ${relic.id === hushedId ? 'is-hushed' : ''} ${i === half ? 'is-across' : ''}`}
              aria-label={`${relic.name}, ${relic.rarity}${relic.finish ? `, ${FINISHES[relic.finish].name}` : ''}${isBound ? ', Bound' : ''}${relic.id === hushedId ? ', silenced' : ''}`}
              aria-pressed={onSelect ? selectedId === relic.id : undefined}
              aria-keyshortcuts={relics.length > 1 ? 'Shift+ArrowLeft Shift+ArrowRight Shift+ArrowUp Shift+ArrowDown' : undefined}
              onClick={(e) => {
                if (suppressClick.current || locked) return;
                onSelect?.(relic.id, e.currentTarget);
              }}
              onKeyDown={(e) => {
                if (!e.shiftKey || locked) return;
                const step = e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : 0;
                if (!step) return;
                e.preventDefault();
                const to = i + step;
                if (to < 0 || to >= relics.length) return;
                sfx.slip();
                onMove(relic.id, to);
                requestAnimationFrame(() => seats.current.get(relic.id)?.focus());
              }}
            >
              <span key={acting?.key} className="curio-seat-face"><CurioArt relic={relic} /></span>
              {acting && (
                <span key={`badge-${acting.key}`} className={`curio-seat-badge is-${acting.kind}`} role="status">{acting.badge}</span>
              )}
            </button>
          </Tooltip>
        );
      })}
      {Array.from({ length: free }, (_, i) => <span key={`free-${i}`} className="curio-seat is-free" aria-hidden="true" />)}
    </div>
  );
}
