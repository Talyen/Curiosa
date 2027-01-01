import { type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { sfx } from '../audio';
import { swell, thump } from '../flight';
import { haptic } from '../haptics';
import { curioName, curioRule, curioTitle, slotsUsed } from '../game/finishes';
import { HEATED_X } from '../game/traits';
import type { Relic } from '../game/types';
import { GLIDE, prefersReducedMotion, released } from '../motion';
import { CurioLock, LoanTag } from './Ailments';
import { CurioEffect } from './CardEffect';
import { CurioArt } from './CurioArt';
import { dismissAllTooltips, Tooltip } from './Tooltip';
import { CurioHand, CurioNow } from './KeywordCards';
import { TooltipText } from './TooltipText';
import { usePile } from '../usePile';
import type { ShopDrag } from '../useShopDrag';
import './curio-shelf.css';

/** A Curio acting on the hand being scored. */
export interface RelicFlare {
  relicId: string;
  badge: string;
  /** Red is only ever Mult, so money is gold and a changed card is paper. */
  kind: 'power' | 'mult' | 'xmult' | 'gold' | 'deed';
  /** How much it multiplies by, while a hand is counted. */
  times?: number;
  key: number;
}

export interface CurioShelfProps {
  relics: Relic[];
  flare?: RelicFlare | null;
  /** Curios that would act on the cards now selected. */
  ready?: string[];
  /** A Curio the opponent has silenced for the next hand. */
  hushedId?: string;
  /** A Curio the opponent is about to silence after the next play. */
  hushTargetId?: string;
  /** The Curio a Forge Golem has heated for this play. */
  heatedId?: string;
  /** The Curio on the Hook Hunter's chain, gone once it has no plays left. */
  hooked?: { id: string; left: number };
  /** Curios under the Toll-Keeper's padlocks, and what he asks for each. `onOpen` says whether it was paid. */
  padlocks?: { ids: string[]; price: number; onOpen: (id: string) => boolean };
  /** The Curio the Archivist has lent in place of the player's own. */
  lentId?: string;
  /** Owned Curios that are Bound (Omen VI) and cannot be sold. */
  boundIds?: string[];
  /** Nothing can be moved while a hand scores. */
  locked?: boolean;
  /** What hangs under each one: in the shop, its sale. */
  foot?: (relic: Relic) => ReactNode;
  /** Where a Curio that keeps count stands now. */
  standing?: (relic: Relic) => string | null;
  /** How many can be carried. The shop marks the free places; a fight has no use for them. */
  seats?: number;
  /** In the shop, the pile lies open while something in it has to go. */
  spread?: boolean;
  /** In the shop, one can also be carried across the table and sold. */
  trade?: ShopDrag;
  onMove: (id: string, to: number) => void;
  /** The Curio being read, while it is. */
  onRead?: (id: string, open: boolean) => void;
}

/** Where they lie on both sides of the opponent, not in a row above it. The same query lays them out in curio-shelf.css. */
const FLANKS = '(min-width: 961px), (min-width: 651px) and (max-height: 959px)';
const watchFlanks = (changed: () => void) => {
  const query = window.matchMedia(FLANKS);
  query.addEventListener('change', changed);
  return () => query.removeEventListener('change', changed);
};

/** What a growing Curio would score now, taken from the words that say so. */
const worthNow = (standing: string | null | undefined) => standing?.match(/\{(\w):([+×])([\d.]+)/) ?? null;
const GROWN_MS = 1600;
/** How long the number takes to climb, and the wait between one Curio and the next that grew with it. */
const GROW_MS = 320;
const GROW_APART_MS = 110;

/** Every so much that a Curio grows is a round number, which lands harder: ×2 and ×3, each 10 Mult, each 50 Power. */
const ROUND = { xmult: 1, mult: 10, power: 50 };
type Growth = { from: number; to: number; sign: string; kind: keyof typeof ROUND };
const isRound = ({ from, to, kind }: Growth) => Math.floor(to / ROUND[kind]) > Math.floor(from / ROUND[kind]);
/** How high its note is, from 0 to 8. Each step to the next round number is a few notes. */
const heightOf = ({ to, kind }: Growth) => Math.min(8, Math.round((kind === 'xmult' ? to - 1 : to / ROUND[kind]) * 3));

/** What a Curio is now worth, climbing from what it was. It writes to its own text, so the shelf doesn't render for each step. */
function Grown({ growth: { from, to, sign, kind }, wait }: { growth: Growth; wait: number }) {
  const text = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const digits = String(to).split('.')[1]?.length ?? 0;
    const show = (value: number) => { if (text.current) text.current.textContent = `${sign}${Number(value.toFixed(digits))}`; };
    if (prefersReducedMotion()) return show(to);
    const start = performance.now() + wait;
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.max(0, Math.min(1, (now - start) / GROW_MS));
      show(from + (to - from) * (1 - (1 - t) ** 3));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [from, to, sign, wait]);
  return <span ref={text} className={`curio-seat-badge is-${kind} is-grown`} aria-hidden="true">{sign}{from}</span>;
}

/** How far a press travels before it is a drag and not a tap. */
const DRAG_START = 6;

/**
 * The Curios being carried, lying on the table where they act. They trigger in this order, so
 * dragging one along the shelf changes how a hand scores.
 */
export function CurioShelf({ relics, flare = null, ready = [], hushedId, hushTargetId, heatedId, hooked, lentId, padlocks, boundIds = [], locked = false, foot, standing, seats: places = 0, spread = false, trade, onMove, onRead }: CurioShelfProps) {
  const shelf = useRef<HTMLDivElement>(null);
  const seats = useRef(new Map<string, HTMLButtonElement>());
  const drag = useRef<{ id: string; pointer: number; x: number; y: number; grabX: number; grabY: number; live: boolean } | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  /** The order while a drag is under way. */
  const [order, setOrder] = useState<string[] | null>(null);
  const shown = order
    ? order.flatMap((id) => relics.find((r) => r.id === id) ?? [])
    : relics;
  const shownKey = shown.map((r) => r.id).join();

  /** What moves when it is carried: in the shop, its price goes with it. */
  const carried = (id: string) => {
    const seat = seats.current.get(id);
    return (foot ? seat?.parentElement : seat) ?? undefined;
  };
  const follow = () => {
    const d = drag.current;
    const el = d && carried(d.id);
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
        const seat = seats.current.get(id)!;
        const tag = seat.parentElement!.querySelector('.sell-tag');
        // Its sale goes with it. Settle has slid that already when the shop changed as well, and one of them is enough.
        tag?.getAnimations().forEach((slide) => { if (!(slide instanceof CSSTransition)) slide.cancel(); });
        for (const el of [seat, tag]) {
          released(el?.animate(
            [{ translate: `${from.left - to.left}px ${from.top - to.top}px` }, { translate: '0 0' }],
            { duration: 280, easing: GLIDE }
          ));
        }
      });
    }
    before.current = now;
    follow();
    // Only as the order changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shownKey]);

  // One that grew swells once the hand is over, and its number climbs on its face.
  const [grown, setGrown] = useState<Record<string, Growth>>({});
  const worth = useRef(new Map<string, string>());
  const standings = locked || foot ? '' : relics.map((r) => `${r.id} ${worthNow(standing?.(r))?.slice(1).join(' ') ?? ''}`).join('\n');
  useEffect(() => {
    if (!standings) return;
    const news: typeof grown = {};
    for (const line of standings.split('\n')) {
      const [id, tint, sign, value] = line.split(' ');
      if (!id) continue;
      const last = worth.current.get(id);
      if (last !== undefined && value && Number(value) > Number(last)) news[id] = { from: sign === '×' ? Math.max(1, Number(last)) : Number(last), to: Number(value), sign: sign ?? '+', kind: tint === 'b' ? 'power' : sign === '×' ? 'xmult' : 'mult' };
      worth.current.set(id, value ?? '0');
    }
    if (!Object.keys(news).length) return;
    setGrown(news);
    const timers = Object.entries(news).map(([id, growth], i) => window.setTimeout(() => {
      const round = isRound(growth);
      const face = seats.current.get(id)?.querySelector('.curio-seat-face');
      sfx.grows(heightOf(growth), round);
      if (round) {
        haptic.hit(0.2, false);
        thump(face, null);
      } else {
        haptic.tick(false);
        swell(face, 1.1);
      }
    }, prefersReducedMotion() ? 0 : i * GROW_APART_MS + GROW_MS * 0.5));
    timers.push(window.setTimeout(() => setGrown({}), GROWN_MS));
    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
      setGrown({});
    };
  }, [standings]);

  const onPointerDown = (e: ReactPointerEvent) => {
    if (locked || !e.isPrimary || e.button !== 0) return;
    const el = (e.target as Element).closest<HTMLButtonElement>('[data-curio]');
    if (!el) return;
    const r = el.getBoundingClientRect();
    drag.current = {
      id: el.dataset.curio!, pointer: e.pointerId, x: e.clientX, y: e.clientY,
      grabX: e.clientX - r.left, grabY: e.clientY - r.top, live: false,
    };
    attachDragListeners();
  };

  const onPointerMove = (e: PointerEvent) => {
    const d = drag.current;
    const table = shelf.current;
    if (!table || !d || d.pointer !== e.pointerId) return;
    // A press let go beyond the shelf never reported back, so nothing is being held.
    if (locked || !e.buttons) {
      drop(false);
      return;
    }
    if (!d.live) {
      if ((relics.length < 2 && !trade) || Math.hypot(e.clientX - d.x, e.clientY - d.y) < DRAG_START) return;
      d.live = true;
      try { table.setPointerCapture(e.pointerId); } catch { /* pointer ended */ }
      dismissAllTooltips();
      setDraggingId(d.id);
      setOrder(relics.map((r) => r.id));
      sfx.goods(true);
    }
    d.x = e.clientX;
    d.y = e.clientY;
    // Held over the shop's side it is for sale, and the order waits.
    const carriedEl = carried(d.id);
    if (!carriedEl) return;
    const selling = Boolean(trade?.aim(carriedEl, d.y));
    let nextOrder: string[] | null = null;
    if (!selling) {
      // Read shelf/seat layout before follow() mutates translate so we avoid a second forced reflow.
      const host = table.getBoundingClientRect();
      const ids = shown.map((r) => r.id);
      let nearest = d.id;
      let best = Infinity;
      for (const id of ids) {
        const el = seats.current.get(id);
        if (!el) continue;
        const distance = Math.hypot(
          host.left + el.offsetLeft + el.offsetWidth / 2 - d.x,
          host.top + el.offsetTop + el.offsetHeight / 2 - d.y
        );
        if (distance < best) {
          best = distance;
          nearest = id;
        }
      }
      if (nearest !== d.id) {
        const next = ids.filter((id) => id !== d.id);
        next.splice(ids.indexOf(nearest), 0, d.id);
        nextOrder = next;
      }
    }
    follow();
    if (!nextOrder) return;
    setOrder(nextOrder);
    sfx.uiTab();
    haptic.tap();
  };

  const drop = (keep: boolean, pointerId?: number) => {
    const d = drag.current;
    if (!d || (pointerId !== undefined && d.pointer !== pointerId)) return;
    drag.current = null;
    detachDragListeners();
    if (!d.live) return;
    const el = carried(d.id);
    const sold = Boolean(keep && el && trade?.release(el, d.y));
    trade?.rest();
    if (el && !sold) {
      const from = el.style.translate;
      el.style.translate = '';
      if (!prefersReducedMotion()) {
        released(el.animate([{ translate: from }, { translate: '0 0' }], { duration: 280, easing: GLIDE }));
      }
    }
    setDraggingId(null);
    setOrder(null);
    if (sold) return;
    sfx.goods(false);
    if (keep && order) onMove(d.id, order.indexOf(d.id));
  };

  // Followed across the whole window only while a drag is active.
  const following = useRef({ move: onPointerMove, drop });
  following.current = { move: onPointerMove, drop };
  const dragListeners = useRef<{ move: (e: PointerEvent) => void; up: (e: PointerEvent) => void; cancel: (e: PointerEvent) => void } | null>(null);
  const detachDragListeners = () => {
    const l = dragListeners.current;
    if (!l) return;
    dragListeners.current = null;
    window.removeEventListener('pointermove', l.move);
    window.removeEventListener('pointerup', l.up);
    window.removeEventListener('pointercancel', l.cancel);
  };
  const attachDragListeners = () => {
    if (dragListeners.current) return;
    const l = {
      move: (e: PointerEvent) => following.current.move(e),
      up: (e: PointerEvent) => following.current.drop(true, e.pointerId),
      cancel: (e: PointerEvent) => following.current.drop(false, e.pointerId),
    };
    dragListeners.current = l;
    window.addEventListener('pointermove', l.move);
    window.addEventListener('pointerup', l.up);
    window.addEventListener('pointercancel', l.cancel);
  };
  useEffect(() => detachDragListeners, []);

  useEffect(() => {
    if (locked && drag.current) drop(false);
    // Only as the shelf locks.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locked]);

  /** Locks just paid for, while they fall away. */
  const [opened, setOpened] = useState<string[]>([]);
  const unlockTimers = useRef<number[]>([]);
  useEffect(() => () => unlockTimers.current.forEach((t) => window.clearTimeout(t)), []);
  const unlock = (id: string) => {
    if (locked || !padlocks?.ids.includes(id)) return;
    dismissAllTooltips();
    if (!padlocks.onOpen(id)) {
      const lock = seats.current.get(id)?.querySelector('.lock-tag');
      if (!prefersReducedMotion()) released(lock?.animate([{ rotate: '0deg' }, { rotate: '-9deg' }, { rotate: '8deg' }, { rotate: '-5deg' }, { rotate: '0deg' }], { duration: 300 }));
      return;
    }
    setOpened((now) => [...now, id]);
    const t = window.setTimeout(() => {
      unlockTimers.current = unlockTimers.current.filter((x) => x !== t);
      setOpened((now) => now.filter((x) => x !== id));
    }, 520);
    unlockTimers.current.push(t);
  };

  // In the shop they lie in a pile, which spreads to be read, sold or put in order.
  const pile = usePile(relics.length, spread || draggingId !== null);
  const flanking = useSyncExternalStore(watchFlanks, () => window.matchMedia(FLANKS).matches) && !foot;
  /** How many lie before the opponent. The rest follow on its other side. */
  const half = Math.ceil(relics.length / 2);
  const free = Math.max(0, places - slotsUsed(relics));
  if (!relics.length && !free) return null;
  return (
    <div
      ref={(el) => {
        shelf.current = el;
        pile.ref(foot ? el : null);
      }}
      className="curio-shelf"
      role="group"
      aria-label="Your Curios, in the order they trigger"
      data-many={relics.length + free > 3 || undefined}
      data-spread={(foot && pile.open) || undefined}
      style={{ '--half': half, '--n': relics.length, '--places': relics.length + free } as CSSProperties}
      onPointerDown={onPointerDown}
    >
      {shown.map((relic, i) => {
        const acting = flare?.relicId === relic.id ? flare : null;
        const isBound = boundIds.includes(relic.id);
        const chain = hooked?.id === relic.id ? hooked.left : null;
        const padlocked = Boolean(padlocks?.ids.includes(relic.id));
        const seat = (
          <Tooltip
            key={relic.id}
            triggerMode="inspect"
            preferred={foot ? 'top' : flanking ? 'bottom' : 'left'}
            beside={foot || flanking ? undefined : '.curio-shelf'}
            disabled={locked || draggingId !== null || Boolean(foot && !pile.settled)}
            summoned={Boolean(foot) && pile.asks(`curio-${relic.id}`)}
            onOpenChange={onRead && ((open) => onRead(relic.id, open))}
            content={
              <TooltipText
                title={curioTitle(relic)}
                rule={[curioRule(relic), isBound ? 'Bound: cannot be sold.' : null, relic.id === lentId ? 'On loan until she is staggered or beaten.' : null, chain === 0 ? 'Taken until the fight ends.' : chain ? `Hooked: gone after ${chain === 1 ? 'this Play' : `${chain} Plays`}.` : padlocked ? `Locked: does nothing until you pay {g:$${padlocks!.price}}.` : relic.id === hushedId ? 'Silenced for this hand.' : null, relic.id === hushTargetId ? 'Targeted to be silenced after your next Play.' : null, relic.id === heatedId ? `Heated: gives {r:×${HEATED_X} Mult} if it triggers, then is silenced for a Play.` : null].filter(Boolean).join('\n')}
              ><CurioHand id={relic.id} /><CurioNow standing={standing?.(relic)} /></TooltipText>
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
              className={`curio-seat ${draggingId === relic.id ? 'is-dragging' : ''} ${acting ? `is-acting ${acting.times ? 'is-multiplying' : ''}` : ''} ${!locked && ready.includes(relic.id) ? 'is-ready' : ''} ${isBound ? 'is-bound' : ''} ${chain === 0 ? 'is-taken' : padlocked ? 'is-locked' : relic.id === hushedId ? 'is-hushed' : ''} ${chain ? 'is-hooked' : ''} ${!locked && relic.id === hushTargetId ? 'is-hush-target' : ''} ${!locked && relic.id === heatedId ? 'is-heated' : ''} ${i === half ? 'is-across' : ''}`}
              aria-label={`${curioName(relic)}${isBound ? ', Bound' : ''}${relic.id === lentId ? ', on loan' : ''}${chain === 0 ? ', taken' : chain ? ', hooked' : padlocked ? `, padlocked, opens for $${padlocks!.price}` : relic.id === hushedId ? ', silenced' : ''}${relic.id === hushTargetId ? ', targeted for silence' : ''}${relic.id === heatedId ? ', heated' : ''}`}
              style={acting?.times ? { '--heft': Math.min(1, Math.log2(acting.times) / 2).toFixed(2) } as CSSProperties : undefined}
              data-plays={chain ?? undefined}
              aria-keyshortcuts={relics.length > 1 ? 'Shift+ArrowLeft Shift+ArrowRight Shift+ArrowUp Shift+ArrowDown' : undefined}
              // A key press has no lock to aim at, so on a locked Curio it pays.
              onClick={(e) => { if (padlocked && e.detail === 0) unlock(relic.id); }}
              onKeyDown={(e) => {
                if (!e.shiftKey || locked) return;
                const step = e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : 0;
                if (!step) return;
                e.preventDefault();
                const to = i + step;
                if (to < 0 || to >= relics.length) return;
                sfx.uiTab();
                onMove(relic.id, to);
                requestAnimationFrame(() => seats.current.get(relic.id)?.focus());
              }}
            >
              <span key={acting?.key} className="curio-seat-face"><CurioArt relic={relic} /></span>
              {chain ? <CurioEffect kind="grip" />
                : padlocked || (relic.id === hushedId && chain === null) ? <CurioEffect kind="smoke" />
                : locked ? null : relic.id === heatedId ? <CurioEffect kind="embers" /> : relic.id === hushTargetId ? <CurioEffect kind="smoke" owed /> : null}
              {relic.id === lentId && <LoanTag />}
              {(padlocked || opened.includes(relic.id)) && <CurioLock price={padlocks?.price ?? 0} open={!padlocked} onOpen={() => unlock(relic.id)} />}
              {acting && (
                <span key={`badge-${acting.key}`} className={`curio-seat-badge is-${acting.kind}`} role="status">{acting.badge}</span>
              )}
              {!acting && grown[relic.id] && (
                <Grown growth={grown[relic.id]!} wait={Object.keys(grown).indexOf(relic.id) * GROW_APART_MS} />
              )}
            </button>
          </Tooltip>
        );
        return foot ? <div key={relic.id} className="carried-spot" style={{ '--i': i } as CSSProperties}>{seat}{foot(relic)}</div> : seat;
      })}
      {Array.from({ length: free }, (_, i) => <span key={`free-${i}`} className="curio-seat is-free" aria-hidden="true" />)}
    </div>
  );
}
