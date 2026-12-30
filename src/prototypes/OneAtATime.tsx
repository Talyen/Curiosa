import { type PointerEvent, type WheelEvent, useLayoutEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { HeldArt, HeldWords } from '../components/CabinetCloseup';
import { ARRIVE, GLIDE, prefersReducedMotion } from '../motion';
import { type BrowserProps, type LabPiece, lookOf } from './CollectionLab';

const OUT_MS = 460;
const BACK_MS = 380;
const SWIPE_PX = 44;
/** Between the ends of a long row and the sides of the screen. */
const EDGE = 16;

interface Shown { key: number; piece: LabPiece }

/** One Curio out in front. The rest of its set waits in a row, and each steps out of the row and back to its place in it. */
export function OneAtATime({ list, at, onAt, indexing }: BrowserProps) {
  const now = list[at]!;
  const set = list.filter((p) => p.set === now.set);
  const place = set.indexOf(now);
  /** Everything off its place in the row. The last is the one in front. */
  const [out, setOut] = useState<Shown[]>([{ key: 0, piece: now }]);
  const front = out[out.length - 1]!;
  if (front.piece.id !== now.id) setOut([...out.slice(-4), { key: front.key + 1, piece: now }]);

  const stage = useRef<HTMLDivElement>(null);
  const rail = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const first = useRef(true);
  const shift = useRef(0);
  const drag = useRef<{ id: number; x: number; y: number; by: number; sideways: boolean } | null>(null);

  // A row too long for the screen keeps the one in front near its middle.
  useLayoutEffect(() => {
    const [box, row] = [rail.current!, track.current!];
    const settle = () => {
      const slot = row.children[place] as HTMLElement | undefined;
      if (!slot) return;
      const over = row.scrollWidth - box.clientWidth;
      shift.current = over <= 1 ? -over / 2 : -Math.max(-EDGE, Math.min(over + EDGE, slot.offsetLeft + slot.offsetWidth / 2 - box.clientWidth / 2));
      row.style.transform = `translateX(${shift.current}px)`;
    };
    settle();
    const watch = new ResizeObserver(settle);
    watch.observe(box);
    return () => watch.disconnect();
  }, [place, now.set]);

  /** Where a Curio waits in the row once the row has settled, as a pose for the picture in front. */
  const inRow = (id: string, art: HTMLElement) => {
    const slot = track.current?.querySelector<HTMLElement>(`[data-id="${id}"]`);
    const box = rail.current!.getBoundingClientRect();
    const home = art.parentElement!.getBoundingClientRect();
    if (!slot || !art.offsetWidth) return null;
    const x = box.left + shift.current + slot.offsetLeft - home.left - art.offsetLeft;
    const y = box.top + slot.offsetTop - home.top - art.offsetTop;
    return { transform: `translate(${x}px, ${y}px) scale(${slot.offsetWidth / art.offsetWidth})` };
  };

  useLayoutEffect(() => {
    if (first.current) { first.current = false; return; }
    const arts = [...stage.current!.querySelectorAll<HTMLElement>('.closeup-art')];
    const coming = arts[arts.length - 1]!;
    const still = prefersReducedMotion();
    const from = still ? null : inRow(front.piece.id, coming);
    if (indexing || !from) {
      coming.animate([{ opacity: 0, transform: still ? 'none' : 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 200, easing: ARRIVE });
    } else {
      coming.animate([from, { transform: 'none' }], { duration: OUT_MS, easing: ARRIVE });
      coming.querySelector('.closeup-card')?.animate([{ transform: 'none' }, {}], { duration: OUT_MS, easing: ARRIVE });
    }
    // Whatever was in front goes home from wherever it had got to.
    const going = arts[arts.length - 2];
    const key = out[out.length - 2]?.key;
    if (!going) return;
    const pose = getComputedStyle(going);
    const start = { transform: pose.transform, translate: pose.translate, opacity: pose.opacity };
    going.getAnimations().forEach((a) => a.cancel());
    going.style.translate = '';
    const home = still || indexing ? null : inRow(out[out.length - 2]!.piece.id, going);
    const back = going.animate([start, home ? { ...home, translate: '0px' } : { ...start, opacity: 0 }], { duration: home ? BACK_MS : 160, easing: GLIDE, fill: 'forwards' });
    if (home) {
      going.querySelector('.curio-rise')?.animate([{ transform: 'scale(1)' }], { duration: BACK_MS * 0.6, easing: GLIDE, fill: 'forwards' });
      going.querySelector('.closeup-card')?.animate([{ transform: 'none' }], { duration: BACK_MS, easing: GLIDE, fill: 'forwards' });
    }
    back.onfinish = () => setOut((was) => was.filter((s) => s.key !== key || s === was[was.length - 1]));
    // Only another one coming out sets this going.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [front.key]);

  const artInFront = () => [...stage.current!.querySelectorAll<HTMLElement>('.closeup-art')].pop();
  const handleDown = (e: PointerEvent) => { if (e.button === 0) drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, by: 0, sideways: false }; };
  const handleMove = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const [x, y] = [e.clientX - d.x, e.clientY - d.y];
    if (!d.sideways) {
      if (Math.abs(x) < 8 || Math.abs(x) < Math.abs(y)) return;
      d.sideways = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    d.by = list[at - Math.sign(x)] ? x : x / 4;
    artInFront()!.style.translate = `${d.by}px`;
  };
  const handleUp = () => {
    const d = drag.current;
    drag.current = null;
    if (!d?.sideways) return;
    if (Math.abs(d.by) > SWIPE_PX) return onAt(at - Math.sign(d.by));
    const art = artInFront()!;
    art.style.translate = '';
    if (!prefersReducedMotion()) art.animate([{ translate: `${d.by}px` }, { translate: '0px' }], { duration: 220, easing: ARRIVE });
  };
  const wheel = useRef({ by: 0, until: 0 });
  const handleWheel = (e: WheelEvent) => {
    const w = wheel.current;
    const time = performance.now();
    if (time < w.until) return;
    w.by += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (Math.abs(w.by) < 40) return;
    onAt(at + Math.sign(w.by));
    wheel.current = { by: 0, until: time + 240 };
  };

  const away = new Set(out.map((s) => s.piece.id));
  return (
    <>
      <div className="lab-stage" ref={stage} onPointerDown={handleDown} onPointerMove={handleMove} onPointerUp={handleUp} onPointerCancel={handleUp} onWheel={handleWheel}>
        <div className="lab-front">
          {out.map((s) => <div key={s.key} className="lab-held" style={lookOf(s.piece)}><HeldArt piece={s.piece} /></div>)}
        </div>
        <HeldWords key={now.id} piece={now} />
      </div>
      <div className="lab-rail">
        <button type="button" className="closeup-pass is-back" aria-label="Previous" disabled={at === 0} onClick={() => onAt(at - 1)}><ChevronLeft size={26} /></button>
        <div className="lab-row" ref={rail} onWheel={handleWheel}>
          <div className="lab-track" ref={track} key={now.set}>
            {set.map((p) => (
              <button key={p.id} type="button" data-id={p.id} className={`lab-slot ${away.has(p.id) ? 'is-away' : ''} ${p.found ? '' : 'is-locked'}`} aria-label={p.found ? p.name : `${p.name}, not yet found`} aria-current={p === now || undefined} onClick={() => onAt(list.indexOf(p))}>
                <span className="cabinet-under"><img src={p.src} alt="" decoding="sync" draggable={false} /></span>
              </button>
            ))}
          </div>
        </div>
        <button type="button" className="closeup-pass is-on" aria-label="Next" disabled={at === list.length - 1} onClick={() => onAt(at + 1)}><ChevronRight size={26} /></button>
      </div>
    </>
  );
}
