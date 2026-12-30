import { type CSSProperties, type KeyboardEvent, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { sfx } from '../audio';
import { closeLook } from '../cabinetArt';
import type { Finding } from '../components/CollectionFinder';
import { ARRIVE, prefersReducedMotion } from '../motion';
import { ensureImages } from '../preload';
import type { LabPiece, LabSet, Progress } from './CollectionLab';

const SHOW = [['all', 'All'], ['found', 'Found'], ['missing', 'Missing']] as const;
const ORDER = [['set', 'Collection'], ['name', 'Name'], ['newest', 'Newest']] as const;
const SLIDE_MS = 340;
const scrollShelves = (box: HTMLElement, to: number) => { box.scrollTop = to; };
const slide = (el: Element, by: number) => {
  if (Math.abs(by) > 1 && !prefersReducedMotion()) el.animate([{ transform: `translateY(${by}px)` }, { transform: 'none' }], { duration: SLIDE_MS, easing: ARRIVE });
};

function Tabs<T extends string>({ label, options, value, onPick }: { label: string; options: readonly (readonly [T, string])[]; value: string; onPick: (to: T) => void }) {
  return (
    <div className="coll-tabs" role="group" aria-label={label}>
      {options.map(([id, name]) => <button key={id} type="button" aria-pressed={id === value} onClick={() => { sfx.uiClick(); onPick(id); }}>{name}</button>)}
    </div>
  );
}

interface GridProps { pieces: LabPiece[]; held: LabPiece; leaving?: boolean; onTake: (p: LabPiece) => void; onGone?: () => void }

/** What a collection holds. However much that is, it is one run of pictures under its name. */
function Grid({ pieces, held, leaving, onTake, onGone }: GridProps) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // What shows first is ready to be picked up. The rest are read as they are pointed at.
    if (!leaving) void ensureImages(pieces.slice(0, 15).flatMap((p) => closeLook(p.layers).slice(0, 2)));
  }, [pieces, leaving]);
  /** Left and right go through them in order. Up and down are left to the table's own keys. */
  const handleKey = (e: KeyboardEvent, i: number) => {
    const by = ({ ArrowRight: 1, ArrowLeft: -1 } as Record<string, number>)[e.key];
    if (!by) return;
    e.preventDefault();
    document.documentElement.dataset.keyboard = 'true';
    (box.current?.children[i + by] as HTMLElement | undefined)?.focus({ preventScroll: true });
  };
  return (
    <div className={`coll-grid ${leaving ? 'is-leaving' : ''}`} inert={leaving} aria-hidden={leaving} onAnimationEnd={(e) => { if (leaving && e.target === e.currentTarget) onGone?.(); }}>
      <div ref={box} className="coll-tiles">
        {pieces.map((p, i) => (
          <button key={p.id} type="button" data-id={p.id} className={`coll-tile ${p === held && !leaving ? 'is-away' : ''} ${p.found ? '' : 'is-locked'}`} style={{ '--i': Math.min(i, 24) } as CSSProperties}
            aria-label={p.found ? p.name : `${p.name}, not yet found`} aria-current={p === held || undefined}
            onPointerEnter={() => { void ensureImages(closeLook(p.layers).slice(0, 2)); }}
            onClick={() => onTake(p)} onFocus={() => { if (document.documentElement.dataset.keyboard) onTake(p); }} onKeyDown={(e) => handleKey(e, i)}>
            <span className="cabinet-under"><img src={p.src} alt="" loading={i > 40 ? 'lazy' : undefined} decoding="async" draggable={false} /></span>
          </button>
        ))}
      </div>
    </div>
  );
}

interface ShelvesProps {
  sets: LabSet[]; held: LabPiece; progress: Progress;
  finding: Finding | null; found: LabPiece[] | null;
  onFind: (to: Finding | null) => void;
  onTake: (p: LabPiece) => void;
}

/** Every collection under its own banner. One at a time is open, and the rest make room for it. */
export function Shelves({ sets, held, progress, finding, found, onFind, onTake }: ShelvesProps) {
  const [open, setOpen] = useState<string | null>(held.set);
  const [leaving, setLeaving] = useState<string | null>(null);
  const [cols, setCols] = useState(5);
  const list = useRef<HTMLDivElement>(null);
  /** Where every name stood when the shelves were last asked to move, and the one that was touched. */
  const stood = useRef<{ tops: Map<string, number>; pivot: string } | null>(null);
  const names = () => [...list.current!.querySelectorAll<HTMLElement>('.coll-name')];

  useLayoutEffect(() => {
    const box = list.current!;
    const measure = () => {
      const width = box.querySelector('.coll-measure')!.clientWidth;
      setCols(Math.max(3, Math.floor((width + 10) / (Math.max(70, Math.min(148, width / 5.6)) + 10))));
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(box);
    return () => watch.disconnect();
  }, []);

  const move = (to: string | null, pivot: string) => {
    stood.current = { pivot, tops: new Map(names().map((el) => [el.dataset.name!, el.getBoundingClientRect().top])) };
    if (open && open !== to) setLeaving(open);
    setOpen(to);
  };
  /** Brings the one in hand's place into view, and has what is on screen travel there. */
  const reveal = () => {
    const box = list.current!;
    const tile = box.querySelector<HTMLElement>(`.coll-grid:not(.is-leaving) [data-id="${held.id}"]`);
    const shelf = tile?.closest<HTMLElement>('.coll-set');
    if (!tile) return;
    const clear = shelf?.querySelector<HTMLElement>('.coll-name')?.offsetHeight ?? 0;
    const at = tile.getBoundingClientRect().top - box.getBoundingClientRect().top;
    const by = at < clear + 8 ? at - clear - 12 : Math.max(0, at + tile.offsetHeight + 28 - box.clientHeight);
    if (Math.abs(by) < 1) return;
    const was = box.scrollTop;
    scrollShelves(box, was + by);
    const went = box.scrollTop - was;
    const moved = shelf ? [tile.parentElement!, ...[...box.querySelectorAll('.coll-set')].filter((el) => el.compareDocumentPosition(shelf) & Node.DOCUMENT_POSITION_PRECEDING)] : [tile.parentElement!];
    moved.forEach((el) => slide(el, went));
  };
  useLayoutEffect(() => {
    const was = stood.current;
    const box = list.current!;
    stood.current = null;
    if (!was) return;
    const all = [...box.querySelectorAll<HTMLElement>('.coll-set')];
    all.forEach((el) => el.getAnimations().forEach((a) => a.cancel()));
    const top = box.getBoundingClientRect().top;
    const it = all.find((el) => el.dataset.set === was.pivot);
    if (it) {
      // The name stays under the finger, unless what it opens would run off the end.
      const stay = (was.tops.get(was.pivot) ?? top) - top;
      const at = Math.max(0, open ? Math.min(stay, box.clientHeight - it.offsetHeight) : stay);
      // No name is left cut in half along the top.
      const line = all.find((el) => el.offsetTop >= it.offsetTop - at - 1) ?? it;
      scrollShelves(box, line === all[0] ? 0 : line.offsetTop);
    }
    for (const el of names()) slide(el.closest('.coll-set')!, was.tops.get(el.dataset.name!)! - el.getBoundingClientRect().top);
  }, [open]);

  // Going on past the end of a collection opens the next one.
  const heldWas = useRef(held);
  useLayoutEffect(() => {
    if (held === heldWas.current) return;
    heldWas.current = held;
    if (!finding && held.set !== open) move(held.set, held.set); else reveal();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [held]);

  // Done looking, the shelves are where the one in hand came from.
  const looking = Boolean(finding);
  const toHeld = useRef(false);
  const wasLooking = useRef(looking);
  useLayoutEffect(() => {
    if (wasLooking.current === looking) return;
    wasLooking.current = looking;
    scrollShelves(list.current!, 0);
    if (looking) return;
    setOpen(held.set);
    stood.current = null;
    toHeld.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [looking]);
  useLayoutEffect(() => {
    if (!toHeld.current || open !== held.set) return;
    toHeld.current = false;
    const box = list.current!;
    const it = box.querySelector<HTMLElement>(`[data-set="${open}"]`);
    if (it) scrollShelves(box, it.offsetTop + it.offsetHeight > box.clientHeight ? it.offsetTop : 0);
    reveal();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [looking, open, held]);

  /** Upright, what was found covers the one in hand, so choosing one shows it. */
  const takeFound = (p: LabPiece) => {
    onTake(p);
    if (innerWidth < innerHeight && !document.documentElement.dataset.keyboard) onFind(null);
  };

  return (
    <div className="coll-side">
      {finding && (
        <div className="coll-choices">
          <Tabs label="Show" options={SHOW} value={finding.show} onPick={(show) => onFind({ ...finding, show })} />
          <Tabs label="Order" options={ORDER} value={finding.order} onPick={(order) => onFind({ ...finding, order })} />
        </div>
      )}
      <div className="coll-shelves" ref={list} style={{ '--cols': cols } as CSSProperties} onScroll={(e) => {
        const box = e.currentTarget;
        // Its pictures are passing under the name.
        box.dataset.stuck = String(box.scrollTop > (box.querySelector<HTMLElement>('.coll-set.is-open')?.offsetTop ?? Infinity) + 4);
        // At the end of the list a name can be left half out at the top. It fades there.
        box.dataset.cut = String([...box.querySelectorAll<HTMLElement>('.coll-set:not(.is-open)')].some((el) => el.offsetTop < box.scrollTop - 2 && el.offsetTop + el.offsetHeight > box.scrollTop + 2));
      }}>
        <i className="coll-measure" aria-hidden="true" />
        {finding && found ? (found.length ? <Grid pieces={found} held={held} onTake={takeFound} /> : <p className="coll-none">Nothing here</p>) : sets.map((s) => {
          const isOpen = s.id === open;
          const got = s.pieces.filter((p) => p.found).length;
          return (
            <section key={s.id} data-set={s.id} className={`coll-set ${isOpen ? 'is-open' : ''}`} style={{ '--got': got / s.pieces.length } as CSSProperties}>
              <h2 className="coll-head">
                <button type="button" className="coll-name" data-name={s.id} aria-expanded={isOpen} aria-label={`${s.name}, ${got} of ${s.pieces.length} found`} onClick={() => { sfx.sheet(!isOpen, false); move(isOpen ? null : s.id, s.id); }}>
                  {/* Its picture has as much of its color back as has been found. */}
                  <span className="coll-banner" aria-hidden="true">
                    <img src={s.art} alt="" className={progress === 'color' ? 'is-gray' : ''} draggable={false} />
                    {progress === 'color' && <span className="coll-color"><img src={s.art} alt="" draggable={false} /></span>}
                  </span>
                  <span className="coll-word">{s.name}</span>
                  {progress === 'number' && <span className="coll-count" aria-hidden="true">{got === s.pieces.length ? 'All' : <>{got}<small>{s.pieces.length}</small></>}</span>}
                </button>
              </h2>
              {isOpen && <Grid pieces={s.pieces} held={held} onTake={onTake} />}
              {leaving === s.id && !isOpen && <Grid pieces={s.pieces.slice(0, 15)} held={held} onTake={onTake} leaving onGone={() => setLeaving(null)} />}
            </section>
          );
        })}
      </div>
    </div>
  );
}
