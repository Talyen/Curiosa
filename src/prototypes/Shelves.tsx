import { type CSSProperties, type KeyboardEvent, type PointerEvent, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { sfx } from '../audio';
import { closeLook } from '../cabinetArt';
import type { Finding } from '../components/CollectionFinder';
import { ARRIVE, prefersReducedMotion } from '../motion';
import { ensureImages } from '../preload';
import type { LabPiece, LabSet } from './CollectionLab';

const SHOW = [['all', 'All'], ['found', 'Found'], ['missing', 'Missing']] as const;
const ORDER = [['set', 'Collection'], ['name', 'Name'], ['rarity', 'Rarity'], ['newest', 'Newest']] as const;
const SLIDE_MS = 340;
const SWIPE_PX = 44;

const scrollShelves = (box: HTMLElement, to: number) => { box.scrollTop = to; };

function Tabs<T extends string>({ label, options, value, onPick }: { label: string; options: readonly (readonly [T, string])[]; value: string; onPick: (to: T) => void }) {
  return (
    <div className="coll-tabs" role="group" aria-label={label}>
      {options.map(([id, name]) => <button key={id} type="button" aria-pressed={id === value} onClick={() => { sfx.uiClick(); onPick(id); }}>{name}</button>)}
    </div>
  );
}

interface GridProps { pieces: LabPiece[]; page: number; per: number; rows: number; side: number; held: LabPiece; leaving?: boolean; onTake: (p: LabPiece) => void; onPage: (page: number) => void; onGone?: () => void }

/** What a collection holds, a page at a time once it is too much to show at once. */
function Grid({ pieces, page, per, rows, side, held, leaving, onTake, onPage, onGone }: GridProps) {
  const pages = Math.ceil(pieces.length / per);
  const shown = pieces.slice(page * per, (page + 1) * per);
  const box = useRef<HTMLDivElement>(null);
  const focusNext = useRef('');
  const swipe = useRef<{ x: number; y: number; done: boolean } | null>(null);
  useEffect(() => {
    if (!leaving) void ensureImages(shown.flatMap((p) => [p.src, ...closeLook(p.layers).slice(0, 2)]));
    if (focusNext.current) box.current?.querySelector<HTMLElement>(`[data-id="${focusNext.current}"]`)?.focus({ preventScroll: true });
    focusNext.current = '';
    // Only another page brings new pictures.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, per, pieces]);
  /** Left and right go through them in order and on to the next page. Up and down are left to the table's own keys. */
  const handleKey = (e: KeyboardEvent, i: number) => {
    const by = ({ ArrowRight: 1, ArrowLeft: -1 } as Record<string, number>)[e.key];
    const next = by && pieces[i + by];
    if (!by) return;
    e.preventDefault();
    if (!next) return;
    document.documentElement.dataset.keyboard = 'true';
    const to = Math.floor((i + by) / per);
    if (to === page) return box.current?.querySelector<HTMLElement>(`[data-id="${next.id}"]`)?.focus({ preventScroll: true });
    focusNext.current = next.id;
    onPage(to);
  };
  const handleUp = (e: PointerEvent) => {
    const s = swipe.current;
    if (!s) return;
    const [x, y] = [e.clientX - s.x, e.clientY - s.y];
    const to = page - Math.sign(x);
    s.done = Math.abs(x) > SWIPE_PX && Math.abs(x) > Math.abs(y);
    if (s.done && to >= 0 && to < pages) onPage(to);
  };
  return (
    <div className={`coll-grid ${leaving ? 'is-leaving' : ''}`} inert={leaving} aria-hidden={leaving} onAnimationEnd={(e) => { if (leaving && e.target === e.currentTarget) onGone?.(); }}>
      <div ref={box} key={page} className="coll-tiles" style={{ '--rows': pages > 1 ? rows : Math.ceil(shown.length / (per / rows)), '--side': side } as CSSProperties}
        onPointerDown={(e) => { swipe.current = { x: e.clientX, y: e.clientY, done: false }; }} onPointerUp={handleUp} onPointerCancel={() => { swipe.current = null; }}
        onClickCapture={(e) => { if (swipe.current?.done) { e.preventDefault(); e.stopPropagation(); } }}>
        {shown.map((p, i) => (
          <button key={p.id} type="button" data-id={p.id} className={`coll-tile ${p === held && !leaving ? 'is-away' : ''} ${p.found ? '' : 'is-locked'}`} style={{ '--i': i } as CSSProperties}
            aria-label={p.found ? p.name : `${p.name}, not yet found`} aria-current={p === held || undefined}
            onClick={() => onTake(p)} onFocus={() => { if (document.documentElement.dataset.keyboard) onTake(p); }} onKeyDown={(e) => handleKey(e, page * per + i)}>
            <span className="cabinet-under"><img src={p.src} alt="" decoding="async" draggable={false} /></span>
          </button>
        ))}
      </div>
      {pages > 1 && (
        <div className="coll-pages">
          <button type="button" aria-label="Previous page" disabled={page === 0} onClick={() => onPage(page - 1)}><ChevronLeft size={24} /></button>
          <span aria-live="polite">{page + 1} of {pages}</span>
          <button type="button" aria-label="Next page" disabled={page === pages - 1} onClick={() => onPage(page + 1)}><ChevronRight size={24} /></button>
        </div>
      )}
    </div>
  );
}

interface ShelvesProps {
  sets: LabSet[]; held: LabPiece; many: boolean;
  finding: Finding | null; found: LabPiece[] | null;
  onFind: (to: Finding | null) => void;
  onTake: (p: LabPiece) => void;
}

/** Every collection by name. One at a time is open, and the rest make room for it. */
export function Shelves({ sets, held, many, finding, found, onFind, onTake }: ShelvesProps) {
  const [open, setOpen] = useState<string | null>(held.set);
  const [leaving, setLeaving] = useState<{ id: string; page: number } | null>(null);
  const [page, setPage] = useState(0);
  const [foundPage, setFoundPage] = useState(0);
  const [side, setSide] = useState(0);
  const [size, setSize] = useState({ cols: 5, tile: 100, high: 600, head: 56, narrow: false });
  const list = useRef<HTMLDivElement>(null);
  /** Where every name stood when the shelves were last asked to move. */
  const stood = useRef<Map<string, number> | null>(null);

  useLayoutEffect(() => {
    const box = list.current!;
    const measure = () => {
      const width = box.querySelector('.coll-measure')!.clientWidth;
      const least = Math.max(70, Math.min(148, width / 5.6));
      const cols = Math.max(3, Math.floor((width + 10) / (least + 10)));
      setSize({ cols, tile: (width - (cols - 1) * 10) / cols, high: box.clientHeight, head: box.querySelector<HTMLElement>('.coll-name')?.offsetHeight ?? 56, narrow: innerWidth < innerHeight });
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(box);
    return () => watch.disconnect();
  }, []);
  const row = size.tile / 0.75 + 10;
  /** As many rows as show whole beneath the name. A collection that goes on for pages leaves room for its neighbors. */
  const rowsFor = (count: number, room: number, share: number) => {
    const need = Math.ceil(count / size.cols);
    const whole = Math.max(1, Math.floor((Math.min(room, size.high * share) - 48) / row));
    // A row or two more is a nudge of the list, and not worth pages.
    return need <= Math.max(3, whole + 1) ? need : whole;
  };
  const rowsIn = (set: LabSet) => Math.max(1, rowsFor(set.pieces.length, size.high - size.head - 24, size.narrow ? 1 : 0.66));

  const move = (to: string | null, toPage: number) => {
    const box = list.current!;
    stood.current = new Map([...box.querySelectorAll<HTMLElement>('[data-set]')].map((el) => [el.dataset.set!, el.getBoundingClientRect().top]));
    if (open && open !== to) setLeaving({ id: open, page });
    setSide(0);
    setOpen(to);
    setPage(toPage);
  };
  useLayoutEffect(() => {
    const was = stood.current;
    const box = list.current!;
    stood.current = null;
    if (!was) return;
    const all = [...box.querySelectorAll<HTMLElement>('[data-set]')];
    all.forEach((el) => el.getAnimations().forEach((a) => a.cancel()));
    const top = box.getBoundingClientRect().top;
    const it = all.find((el) => el.dataset.set === open);
    if (it) {
      // The name stays under the finger, unless what it opens would run off the end.
      const at = Math.max(0, Math.min((was.get(open!) ?? top) - top, box.clientHeight - it.offsetHeight));
      // No name is left cut in half along the top.
      const line = all.find((el) => el.offsetTop >= it.offsetTop - at - 1) ?? it;
      scrollShelves(box, line === all[0] ? 0 : line.offsetTop);
    }
    if (prefersReducedMotion()) return;
    for (const el of all) {
      const by = was.get(el.dataset.set!)! - el.getBoundingClientRect().top;
      if (Math.abs(by) > 1) el.animate([{ transform: `translateY(${by}px)` }, { transform: 'none' }], { duration: SLIDE_MS, easing: ARRIVE });
    }
  }, [open]);

  // Going on past the end of a page or a collection brings the next one up.
  const heldWas = useRef(held);
  const heldPage = (() => {
    const set = sets.find((s) => s.id === held.set)!;
    return Math.floor(set.pieces.indexOf(held) / (rowsIn(set) * size.cols));
  })();
  useLayoutEffect(() => {
    if (held === heldWas.current) return;
    heldWas.current = held;
    if (finding) return;
    if (held.set !== open) move(held.set, heldPage);
    else if (heldPage !== page) { setSide(Math.sign(heldPage - page)); setPage(heldPage); }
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
    if (open !== held.set || page !== heldPage) { setOpen(held.set); setPage(heldPage); }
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
  }, [looking, open, held]);

  const [lookedFor, setLookedFor] = useState(finding);
  if (lookedFor !== finding) { setLookedFor(finding); setFoundPage(0); setSide(0); }
  const turn = (to: number, from: number, set: (n: number) => void) => { sfx.uiClick(); setSide(Math.sign(to - from)); set(to); };
  /** Upright, what was found covers the one in hand, so choosing one shows it. */
  const takeFound = (p: LabPiece) => {
    onTake(p);
    if (size.narrow && !document.documentElement.dataset.keyboard) onFind(null);
  };
  const foundRows = found ? rowsFor(found.length, size.high - 100, 1) : 1;

  return (
    <div className="coll-shelves" ref={list} onScroll={(e) => { e.currentTarget.dataset.scrolled = String(e.currentTarget.scrollTop > 2); }} style={{ '--cols': size.cols, '--tile-row': `${row}px` } as CSSProperties}>
      <i className="coll-measure" aria-hidden="true" />
      {finding && found ? (
        <>
          <div className="coll-choices">
            <Tabs label="Show" options={SHOW} value={finding.show} onPick={(show) => onFind({ ...finding, show })} />
            <Tabs label="Order" options={ORDER} value={finding.order} onPick={(order) => onFind({ ...finding, order })} />
          </div>
          {found.length ? <Grid pieces={found} page={Math.min(foundPage, Math.ceil(found.length / (foundRows * size.cols)) - 1)} per={foundRows * size.cols} rows={foundRows} side={side} held={held} onTake={takeFound} onPage={(to) => turn(to, foundPage, setFoundPage)} />
            : <p className="coll-none">Nothing here</p>}
        </>
      ) : sets.map((s) => {
        const isOpen = s.id === open;
        const rows = rowsIn(s);
        const got = s.pieces.filter((p) => p.found).length;
        const grid = { pieces: s.pieces, per: rows * size.cols, rows, side, held, onTake };
        return (
          <section key={s.id} data-set={s.id} className={`coll-set ${isOpen ? 'is-open' : ''}`}>
            <h2>
              <button type="button" className="coll-name" aria-expanded={isOpen} aria-label={`${s.name}, ${got} of ${s.pieces.length} found`} onClick={() => { sfx.sheet(!isOpen, false); move(isOpen ? null : s.id, !isOpen && held.set === s.id ? heldPage : 0); }}>
                <span className="coll-word">{s.name}<span className="coll-lit" aria-hidden="true">{s.name}</span></span>
                {/* The collection from its edge: one card for each, in its own color once it is found. */}
                <span className="coll-spines" aria-hidden="true" style={{ '--n': s.pieces.length } as CSSProperties}>
                  {s.pieces.map((p) => <i key={p.id} className={p.found ? 'is-found' : ''} style={p.found ? { '--spine': p.layers?.bright } as CSSProperties : undefined} />)}
                </span>
              </button>
            </h2>
            {isOpen && <Grid {...grid} page={Math.min(page, Math.ceil(s.pieces.length / grid.per) - 1)} onPage={(to) => turn(to, page, setPage)} />}
            {leaving?.id === s.id && !isOpen && <Grid {...grid} page={Math.min(leaving.page, Math.ceil(s.pieces.length / grid.per) - 1)} leaving onPage={() => {}} onGone={() => setLeaving(null)} />}
          </section>
        );
      })}
      {!finding && <a className="coll-try" href={many ? '?collection' : '?collection=many'}>{many ? 'Try today\u2019s seven' : 'Try 36 collections'}</a>}
    </div>
  );
}
