import { type PointerEvent, useLayoutEffect, useRef, useState } from 'react';
import { HeldArt, HeldWords } from '../components/CabinetCloseup';
import { ARRIVE, GLIDE, prefersReducedMotion } from '../motion';
import { type LabPiece, lookOf } from './CollectionLab';

const OUT_MS = 480;
const BACK_MS = 380;
const SWIPE_PX = 44;

/** Where a piece lies on the shelves once they have settled, or its collection's name when that is shut. */
function placeOf(piece: LabPiece) {
  const box = document.querySelector<HTMLElement>('.coll-shelves');
  if (!box?.offsetWidth) return null;
  const tile = box.querySelector<HTMLElement>(`.coll-grid:not(.is-leaving) [data-id="${piece.id}"]`);
  const el = tile ?? box.querySelector<HTMLElement>(`[data-set="${piece.set}"] .coll-name`);
  if (!el) return null;
  let [x, y] = [0, 0];
  for (let at: HTMLElement | null = el; at && at !== box; at = at.offsetParent as HTMLElement | null) { x += at.offsetLeft; y += at.offsetTop; }
  const view = box.getBoundingClientRect();
  const top = y - box.scrollTop;
  // Out of sight there is nowhere to go to.
  if (top + el.offsetHeight * 0.5 < (tile ? 40 : 0) || top + el.offsetHeight * 0.5 > view.height) return null;
  return { left: view.left + x + (tile ? 0 : el.offsetWidth * 0.72), top: view.top + top, width: tile ? el.offsetWidth : el.offsetHeight * 0.75, shut: !tile };
}

interface HeldProps { held: LabPiece; onStep: (by: number) => boolean }

/** The one in hand, and what it says. Each comes off its shelf and goes back to it. */
export function Held({ held, onStep }: HeldProps) {
  /** Everything off the shelves. The last is the one in hand. */
  const [out, setOut] = useState([{ key: 0, piece: held }]);
  const front = out[out.length - 1]!;
  if (front.piece !== held) setOut([...out.slice(-4), { key: front.key + 1, piece: held }]);
  const stage = useRef<HTMLDivElement>(null);
  const first = useRef(true);
  const drag = useRef<{ id: number; x: number; y: number; by: number; sideways: boolean } | null>(null);

  const poseAt = (piece: LabPiece, art: HTMLElement) => {
    const place = placeOf(piece);
    if (!place || !art.offsetWidth) return null;
    const shelf = stage.current!.getBoundingClientRect();
    const table = stage.current!.firstElementChild as HTMLElement;
    const home = { left: shelf.left + table.offsetLeft, top: shelf.top + table.offsetTop };
    return {
      transform: `translate(${place.left - home.left - art.offsetLeft}px, ${place.top - home.top - art.offsetTop}px) scale(${place.width / art.offsetWidth})`,
      opacity: place.shut ? 0 : 1,
    };
  };

  useLayoutEffect(() => {
    if (first.current) { first.current = false; return; }
    const arts = [...stage.current!.querySelectorAll<HTMLElement>('.closeup-art')];
    const coming = arts[arts.length - 1]!;
    const still = prefersReducedMotion();
    const from = still ? null : poseAt(held, coming);
    if (from) {
      coming.animate([from, { transform: 'none', opacity: 1 }], { duration: OUT_MS, easing: ARRIVE });
      coming.querySelector('.closeup-card')?.animate([{ transform: 'none' }, {}], { duration: OUT_MS, easing: ARRIVE });
    } else {
      coming.animate([{ opacity: 0, transform: still ? 'none' : 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: ARRIVE });
    }
    // Whatever was in hand goes home from wherever it had got to.
    const last = out[out.length - 2];
    const going = arts[arts.length - 2];
    if (!going || !last) return;
    const pose = getComputedStyle(going);
    const start = { transform: pose.transform, translate: pose.translate, opacity: pose.opacity };
    going.getAnimations().forEach((a) => a.cancel());
    going.style.translate = '';
    const home = still ? null : poseAt(last.piece, going);
    const back = going.animate([start, home ? { ...home, translate: '0px' } : { ...start, opacity: 0 }], { duration: home ? BACK_MS : 160, easing: GLIDE, fill: 'forwards' });
    if (home) {
      going.querySelector('.curio-rise')?.animate([{ transform: 'scale(1)' }], { duration: BACK_MS * 0.6, easing: GLIDE, fill: 'forwards' });
      going.querySelector('.closeup-card')?.animate([{ transform: 'none' }], { duration: BACK_MS, easing: GLIDE, fill: 'forwards' });
    }
    back.onfinish = () => setOut((was) => was.filter((s) => s.key !== last.key || s === was[was.length - 1]));
    // Only another one coming out sets this going.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [front.key]);

  const inHand = () => [...stage.current!.querySelectorAll<HTMLElement>('.closeup-art')].pop()!;
  const handleMove = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const [x, y] = [e.clientX - d.x, e.clientY - d.y];
    if (!d.sideways) {
      if (Math.abs(x) < 8 || Math.abs(x) < Math.abs(y)) return;
      d.sideways = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    d.by = x;
    inHand().style.translate = `${x}px`;
  };
  const handleUp = () => {
    const d = drag.current;
    drag.current = null;
    if (!d?.sideways) return;
    if (Math.abs(d.by) > SWIPE_PX && onStep(-Math.sign(d.by))) return;
    const art = inHand();
    art.style.translate = '';
    if (!prefersReducedMotion()) art.animate([{ translate: `${d.by}px` }, { translate: '0px' }], { duration: 220, easing: ARRIVE });
  };
  return (
    <div className="coll-stage" ref={stage} onPointerDown={(e) => { if (e.button === 0) drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, by: 0, sideways: false }; }} onPointerMove={handleMove} onPointerUp={handleUp} onPointerCancel={handleUp}>
      <div className="coll-front">
        {out.map((s) => <div key={s.key} className="coll-held" style={lookOf(s.piece)}><HeldArt piece={s.piece} /></div>)}
      </div>
      <HeldWords key={held.id} piece={held} />
    </div>
  );
}
