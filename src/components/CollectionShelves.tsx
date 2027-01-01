import { type CSSProperties, type KeyboardEvent, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { sfx } from '../audio';
import type { Finding } from '../findPieces';
import { ARRIVE, prefersReducedMotion, released } from '../motion';
import { bannerArt, ensureImages, whenReady } from '../preload';
import { type Collection, drawnFor, type Kept } from './CollectionDialog';

const SHOW = [['all', 'All'], ['found', 'Found'], ['missing', 'Missing']] as const;
const ORDER = [['set', 'Collection'], ['name', 'Name'], ['newest', 'Newest']] as const;
const SLIDE_MS = 340;
const scrollShelves = (box: HTMLElement, to: number) => { box.scrollTop = to; };
const slide = (el: Element, by: number) => {
  if (Math.abs(by) > 1 && !prefersReducedMotion()) released(el.animate([{ transform: `translateY(${by}px)` }, { transform: 'none' }], { duration: SLIDE_MS, easing: ARRIVE }));
};

function Tabs<T extends string>({ label, options, value, onPick }: { label: string; options: readonly (readonly [T, string])[]; value: string; onPick: (to: T) => void }) {
  return (
    <div className="coll-tabs" role="group" aria-label={label}>
      {options.map(([id, name]) => <button key={id} type="button" aria-pressed={id === value} onClick={() => { sfx.uiClick(); onPick(id); }}>{name}</button>)}
    </div>
  );
}

/** What a collection shows as it opens. */
const firstOf = (s: Collection) => s.pieces.slice(0, 24).flatMap((p) => (p.small ? [p.small] : p.layers ? [p.src] : drawnFor(p)));

interface GridProps { pieces: Kept[]; held: Kept; cols: number; activeTable: string; leaving?: boolean; inSteps?: boolean; onTake: (p: Kept) => void; onGone?: () => void }

/** What a collection holds. However much that is, it is one run of pictures under its name. */
function Grid({ pieces, held, cols, activeTable, leaving, inSteps, onTake, onGone }: GridProps) {
  const box = useRef<HTMLDivElement>(null);
  // Everything there is takes longer than a frame to lay. A screenful comes first, and what lies below it over the next few.
  // A row and the gap under it are never less than 100px, so this is never short of a screen.
  const screenful = cols * Math.ceil(innerHeight / 100);
  const [laid, setLaid] = useState(inSteps ? screenful : Infinity);
  useEffect(() => {
    if (laid >= pieces.length) return;
    const next = requestAnimationFrame(() => setLaid(laid + screenful));
    return () => cancelAnimationFrame(next);
  }, [laid, pieces.length, screenful]);
  useEffect(() => {
    // What shows first is ready to be picked up. The rest are read as they are pointed at.
    if (!leaving) void ensureImages(pieces.slice(0, 15).flatMap(drawnFor));
  }, [pieces, leaving]);
  /** Left and right go through them in order. Up and down are left to the table's own keys. */
  const handleKey = (e: KeyboardEvent, i: number) => {
    const by = ({ ArrowRight: 1, ArrowLeft: -1 } as Record<string, number>)[e.key];
    if (!by) return;
    e.preventDefault();
    document.documentElement.dataset.keyboard = 'true';
    (box.current?.children[i + by] as HTMLElement | undefined)?.focus({ preventScroll: true });
  };
  // A collection of wide pictures lays them out larger. Looking through all of them, every picture is one size.
  const shape = pieces.length > 0 && pieces.every((p) => p.shape === pieces[0]!.shape) ? pieces[0]!.shape : 3 / 4;
  const across = shape > 1 ? Math.max(2, Math.round((cols * 0.8) / shape)) : cols;
  return (
    <div className={`coll-grid ${leaving ? 'is-leaving' : ''}`} inert={leaving} aria-hidden={leaving} onAnimationEnd={(e) => { if (leaving && e.target === e.currentTarget) onGone?.(); }}>
      <div ref={box} className="coll-tiles" style={{ '--cols': across, '--shape': shape } as CSSProperties}>
        {pieces.slice(0, laid).map((p, i) => (
          <button key={p.id} type="button" data-id={p.id} className={`coll-tile ${p.id === held.id && !leaving ? 'is-away' : ''} ${p.found ? '' : 'is-locked'}`} style={{ '--i': Math.min(i, 24) } as CSSProperties}
            aria-label={p.found ? `${p.name}${p.id === activeTable ? ', in use' : ''}` : `${p.name}, not yet found`} aria-current={p.id === held.id || undefined} data-active={p.id === activeTable || undefined}
            onPointerEnter={() => { void ensureImages(drawnFor(p)); }}
            onClick={() => onTake(p)} onFocus={() => { if (document.documentElement.dataset.keyboard) onTake(p); }} onKeyDown={(e) => handleKey(e, i)}>
            <span className="cabinet-under">{p.layers || p.small ? <img src={p.small ?? p.src} alt="" loading={i > 40 ? 'lazy' : undefined} decoding="async" draggable={false} /> : p.art}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

interface CollectionShelvesProps {
  sets: Collection[]; held: Kept;
  finding: Finding | null; found: Kept[] | null;
  /** The table being played on, by its piece. */
  activeTable: string;
  /** What is written under a collection that holds no pieces. */
  read: (id: string) => ReactNode;
  /** What is written has nothing to pick up, so what it tells of comes out with it. */
  about: (id: string) => Kept | undefined;
  onFind: (to: Finding | null) => void;
  onTake: (p: Kept) => void;
}

/** Every collection under its own banner. One at a time is open, and the rest make room for it. */
export function CollectionShelves({ sets, held, finding, found, activeTable, read, about, onFind, onTake }: CollectionShelvesProps) {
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

  /** A name that is pressed opens once what lies under it can be drawn. A later press takes over from an earlier one. */
  const opening = useRef<(() => void) | undefined>(undefined);
  useEffect(() => () => opening.current?.(), []);
  // Meanwhile the rest are read one after another, so a press seldom has to wait.
  useEffect(() => {
    let gone = false;
    void (async () => { for (const s of sets) if (!gone) await ensureImages(firstOf(s)); })();
    return () => { gone = true; };
  }, [sets]);
  const press = (s: Collection) => {
    const to = s.id === open ? null : s.id;
    sfx.sheet(Boolean(to), false);
    opening.current?.();
    opening.current = whenReady(to ? firstOf(s) : [], () => move(to, s.id));
  };
  /** The page that brought the one in hand out. It stays open under it. */
  const page = useRef<{ id: string; brought: string } | null>(null);
  const move = (to: string | null, pivot: string) => {
    const into = sets.find((s) => s.id === to);
    if (into?.written) {
      const brings = about(into.id);
      if (brings && brings.id !== held.id) {
        page.current = { id: into.id, brought: brings.id };
        onTake(brings);
      }
    } else if (into && held.set !== into.id) {
      // What is in hand is always from the collection that is open: the table in use, or the first thing found.
      const brings = into.pieces.find((p) => p.id === activeTable) ?? into.pieces.find((p) => p.found) ?? into.pieces[0];
      if (brings) onTake(brings);
    }
    stood.current = { pivot, tops: new Map(names().map((el) => [el.dataset.name!, el.getBoundingClientRect().top])) };
    setLeaving(open && open !== to ? open : null);
    setOpen(to);
  };
  /** Brings the one in hand's place into view, and has what is on screen travel there. */
  const reveal = () => {
    const box = list.current!;
    const tile = box.querySelector<HTMLElement>(`.coll-grid:not(.is-leaving) [data-id="${held.id}"]`);
    const shelf = tile?.closest<HTMLElement>('.coll-set');
    if (!tile) return;
    const clear = shelf?.querySelector<HTMLElement>('.coll-name')?.offsetHeight ?? 0;
    // Where it will lie, and not where a shelf still on its way has it.
    let at = -box.scrollTop;
    for (let el: HTMLElement | null = tile; el && el !== box; el = el.offsetParent as HTMLElement | null) at += el.offsetTop;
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
  const heldWas = useRef(held.id);
  useLayoutEffect(() => {
    if (held.id === heldWas.current) return;
    heldWas.current = held.id;
    const brought = page.current;
    page.current = null;
    if (!finding && open && brought?.id === open && brought.brought === held.id) return;
    if (!finding && held.set !== open) move(held.set, held.set); else reveal();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [held.id]);

  // Done looking, the shelves are where the one in hand came from.
  const looking = Boolean(finding);
  const toHeld = useRef(false);
  const wasLooking = useRef(looking);
  useLayoutEffect(() => {
    if (wasLooking.current === looking) return;
    wasLooking.current = looking;
    scrollShelves(list.current!, 0);
    // A shelf caught closing never got to say it was gone.
    setLeaving(null);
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
  }, [looking, open, held.id]);

  /** Upright, what was found covers the one in hand, so choosing one shows it. */
  const takeFound = (p: Kept) => {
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
      <div className="coll-shelves" ref={list} onScroll={(e) => {
        const box = e.currentTarget;
        // Its pictures are passing under the name.
        const stuck = String(box.scrollTop > (box.querySelector<HTMLElement>('.coll-set.is-open')?.offsetTop ?? Infinity) + 4);
        if (box.dataset.stuck !== stuck) box.dataset.stuck = stuck;
        // At the end of the list a name can be left half out at the top. It fades there.
        const cut = String([...box.querySelectorAll<HTMLElement>('.coll-set:not(.is-open)')].some((el) => el.offsetTop < box.scrollTop - 2 && el.offsetTop + el.offsetHeight > box.scrollTop + 2));
        if (box.dataset.cut !== cut) box.dataset.cut = cut;
      }}>
        <i className="coll-measure" aria-hidden="true" />
        {finding && found ? (found.length ? <Grid inSteps pieces={found} held={held} cols={cols} activeTable={activeTable} onTake={takeFound} /> : <p className="coll-none">Nothing here</p>) : sets.map((s) => {
          const isOpen = s.id === open;
          const got = s.pieces.filter((p) => p.found).length;
          return (
            <section key={s.id} data-set={s.id} className={`coll-set ${isOpen ? 'is-open' : ''}`} style={{ '--got': s.counted ? got / s.pieces.length : 1 } as CSSProperties}>
              <h2 className="coll-head">
                <button type="button" className="coll-name" data-name={s.id} aria-expanded={isOpen} aria-label={s.counted ? `${s.name}, ${got} of ${s.pieces.length} found` : s.name}
                  onPointerMove={(e) => { if (e.pointerType === 'mouse') e.currentTarget.style.setProperty('--at', (e.nativeEvent.offsetX / e.currentTarget.offsetWidth - 0.5).toFixed(2)); }} onPointerEnter={() => { void ensureImages(firstOf(s)); }} onClick={() => press(s)}>
                  {/* Its picture has as much of its color back as has been found. */}
                  <span className="coll-banner" aria-hidden="true">
                    <img src={bannerArt(s.art)} alt="" className="is-gray" draggable={false} />
                    <span className="coll-color"><img src={bannerArt(s.art)} alt="" draggable={false} /></span>
                  </span>
                  <span className="coll-word">{s.name}</span>
                </button>
              </h2>
              {isOpen && s.written && <div className="coll-page">{read(s.id)}</div>}
              {isOpen && !s.written && <Grid pieces={s.pieces} held={held} cols={cols} activeTable={activeTable} onTake={onTake} />}
              {leaving === s.id && !isOpen && !s.written && <Grid pieces={s.pieces.slice(0, 15)} held={held} cols={cols} activeTable={activeTable} onTake={onTake} leaving onGone={() => setLeaving(null)} />}
            </section>
          );
        })}
      </div>
    </div>
  );
}
