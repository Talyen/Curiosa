import { type CSSProperties, type KeyboardEvent, type PointerEvent, type RefObject, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { sfx } from '../audio';
import { closeLook } from '../cabinetArt';
import type { Covered } from '../game/progress';
import { ARRIVE, GLIDE, prefersReducedMotion } from '../motion';
import { ensureImages } from '../preload';
import { useUnveil } from './CabinetCover';
import { isOpened, type Piece, PieceArt, pieceState, PieceWords } from './CabinetPiece';
import { useModalDialog } from './useModalDialog';
import './cabinet-closeup.css';

/** Up off the table, and back down. The way back is as long as `--closeup-away` in cabinet-closeup.css. */
const LIFT_MS = 340;
const RETURN_MS = 240;
const PASS_OUT_MS = 110;
const PASS_IN_MS = 260;
const PASS_BY = 70;
/** A thumb that has moved this far means the next one. */
const SWIPE_PX = 44;

interface HeldProps {
  piece: Piece;
  artRef: RefObject<HTMLDivElement | null>;
  /** It was pressed on the table to open it, so its cover comes off once it is here. */
  opens: boolean;
  onUncover: (kind: Covered['kind'], id: string) => void;
}

/** The thing itself and what it says. The words keep its effect back until the cover is off. */
function Held({ piece, artRef, opens, onUncover }: HeldProps) {
  const kind = piece.kind ?? 'curio';
  const { phase, press } = useUnveil(kind, Boolean(piece.covered), () => onUncover(kind, piece.id));
  const lifting = phase === 'lifting';
  const pressRef = useRef(press);
  pressRef.current = press;
  useEffect(() => {
    if (!opens) return;
    const timer = window.setTimeout(() => pressRef.current(), prefersReducedMotion() ? 0 : LIFT_MS + 60);
    return () => window.clearTimeout(timer);
  }, [opens]);
  // The cover was what was pressed, and it is gone, so the keys go to the close-up itself.
  useEffect(() => {
    if (phase !== 'rest') artRef.current?.closest('dialog')?.focus();
  }, [phase, artRef]);
  const sealed = !isOpened(piece) || lifting;
  const layers = piece.layers;
  return (
    <>
      <div ref={artRef} className={`closeup-art ${pieceState(piece)} ${lifting ? 'is-unveiling' : ''}`} style={{ '--i': 0, '--rise': layers?.rise, '--foot': layers && `${layers.foot[0]! * 100}% ${layers.foot[1]! * 100}%` } as CSSProperties}>
        {layers ? (
          <>
            {piece.covered && <button type="button" className="closeup-cover curio-open" aria-label={`Open ${piece.name}`} onClick={() => press()} />}
            <span className="curio-card" aria-hidden="true">
              <span className="curio-scene"><img src={layers.bg} alt="" decoding="sync" draggable={false} /><i /></span>
              <span className="curio-window">
                <span className="curio-rise">
                  <img src={layers.fig} alt="" decoding="sync" draggable={false} />
                  {(sealed || phase !== 'rest') && <img className="curio-shade" src={layers.fig} alt="" decoding="sync" draggable={false} />}
                </span>
              </span>
            </span>
          </>
        ) : piece.covered
          ? <button type="button" className="closeup-cover" aria-label={`Open ${piece.name}`} onClick={() => press()}><PieceArt piece={piece} /></button>
          : <PieceArt piece={piece} lifting={lifting} />}
      </div>
      <div className="closeup-words" aria-live="polite">
        <div key={sealed ? 'sealed' : 'open'} className={sealed ? 'is-sealed' : phase === 'shown' ? 'is-told' : ''}><PieceWords piece={{ ...piece, use: undefined }} sealed={sealed} /></div>
        {!sealed && piece.use && (piece.use.active
          ? <p className="closeup-use closeup-in-use">In use</p>
          : <button type="button" className="arcade-btn is-next closeup-use" onClick={(e) => { sfx.uiClick(); e.currentTarget.closest('dialog')?.focus(); piece.use!.lay(); }}>Use table</button>
        )}
      </div>
    </>
  );
}

interface CabinetCloseupProps {
  open: boolean;
  list: Piece[];
  at: number;
  shelf: string;
  /** Where the thing lies on the table, for it to rise from and go back to. */
  placeOf: (id: string) => HTMLElement | null | undefined;
  onAt: (at: number) => void;
  /** It has been let go of, and starts back. */
  onClose: () => void;
  /** It lies on the table again. */
  onBack: () => void;
  onUncover: (kind: Covered['kind'], id: string) => void;
}

/** One thing picked up off the table and held close. The rest are a swipe or an arrow away. */
export function CabinetCloseup({ open, list, at, shelf, placeOf, onAt, onClose, onBack, onUncover }: CabinetCloseupProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const artRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const [pickedUp, setPickedUp] = useState<string | null>(null);
  const passing = useRef<Animation | null>(null);
  const drag = useRef<{ id: number; x: number; y: number; by: number; sideways: boolean } | null>(null);
  const swiped = useRef(false);
  const piece = list[at];

  const overPlace = () => {
    const art = artRef.current;
    const place = piece && placeOf(piece.id);
    if (!art || !place) return null;
    place.scrollIntoView({ block: 'nearest' });
    const [from, to] = [place.getBoundingClientRect(), art.getBoundingClientRect()];
    if (!from.width || !to.width) return null;
    const box = piece.layers?.box;
    if (box) {
      // The thing lands exactly on itself, wherever it stands in its painting.
      const [x, y, w, h] = box as [number, number, number, number];
      const shape = (w * 3) / (h * 4);
      const wide = Math.min(from.width, from.height * shape);
      const scale = wide / (w * to.width);
      return { transform: `translate(${from.left + (from.width - wide) / 2 - to.left - x * to.width * scale}px, ${from.bottom - wide / shape - to.top - y * to.height * scale}px) scale(${scale})` };
    }
    return { transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width})` };
  };

  const dialogProps = useModalDialog(dialogRef, open, () => {
    const down = prefersReducedMotion() ? null : overPlace();
    onClose();
    if (!down) return onBack();
    // Its place closes behind it first.
    artRef.current!.querySelector('.curio-scene')?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: RETURN_MS * 0.5, easing: 'linear', fill: 'forwards' });
    artRef.current!.querySelector('.curio-rise')?.animate([{ transform: 'scale(1)' }], { duration: RETURN_MS, easing: GLIDE, fill: 'forwards' });
    const back = artRef.current!.animate([{ transform: 'none' }, down], { duration: RETURN_MS, easing: GLIDE, fill: 'forwards' });
    back.onfinish = () => { onBack(); back.cancel(); };
  });

  // The ones to either side are ready before anyone reaches them.
  useEffect(() => {
    if (open) void ensureImages([at, at + 1, at - 1].flatMap((i) => closeLook(list[i]?.layers)));
  }, [open, at, list]);

  // After the dialog is shown, and before it is first painted.
  useEffect(() => {
    if (!open) return;
    dialogRef.current?.focus();
    setPickedUp(piece?.id ?? null);
    const from = prefersReducedMotion() ? null : overPlace();
    artRef.current?.getAnimations().forEach((a) => a.cancel());
    if (from) {
      artRef.current?.animate([from, { transform: 'none' }], { duration: LIFT_MS, easing: ARRIVE });
      if (piece?.layers && isOpened(piece)) artRef.current?.querySelector('.curio-scene')?.animate([{ opacity: 0, transform: 'scale(0.86)' }, { opacity: 0, transform: 'scale(0.86)', offset: 0.35 }, { opacity: 1, transform: 'none' }], { duration: LIFT_MS + 160, easing: ARRIVE });
    }
    // Only being picked up sets this going, and not a pass from one to the next.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const pass = (by: number, from = 0) => {
    const next = at + by;
    const body = bodyRef.current;
    if (!list[next] || passing.current || !body) return false;
    sfx.goods(true);
    const swap = () => {
      setPickedUp(null);
      onAt(next);
    };
    if (prefersReducedMotion()) return swap(), true;
    const side = Math.sign(by);
    const out = body.animate(
      [{ translate: `${from}px`, opacity: 1 }, { translate: `${from - side * PASS_BY}px`, opacity: 0 }],
      { duration: PASS_OUT_MS, easing: GLIDE, fill: 'forwards' }
    );
    passing.current = out;
    out.onfinish = () => {
      swap();
      body.style.translate = '';
      body.animate([{ translate: `${side * PASS_BY}px`, opacity: 0 }, { translate: '0px', opacity: 1 }], { duration: PASS_IN_MS, easing: ARRIVE });
      out.cancel();
      passing.current = null;
    };
    return true;
  };

  const handleKey = (e: KeyboardEvent) => {
    const by = ({ ArrowRight: 1, ArrowLeft: -1 } as Record<string, number>)[e.key];
    if (!by) return;
    e.preventDefault();
    pass(by);
  };

  const handleDown = (e: PointerEvent) => {
    swiped.current = false;
    if (e.button === 0 && !passing.current) drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, by: 0, sideways: false };
  };
  const handleMove = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId || !bodyRef.current) return;
    const [x, y] = [e.clientX - d.x, e.clientY - d.y];
    if (!d.sideways) {
      if (Math.abs(x) < 8 || Math.abs(x) < Math.abs(y)) return;
      d.sideways = swiped.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    // It pulls against the hand where there is nothing more on that side.
    d.by = list[at - Math.sign(x)] ? x : x / 4;
    bodyRef.current.style.translate = `${d.by}px`;
  };
  const handleUp = () => {
    const d = drag.current;
    drag.current = null;
    const body = bodyRef.current;
    if (!d?.sideways || !body) return;
    if (Math.abs(d.by) > SWIPE_PX && pass(-Math.sign(d.by), d.by)) return;
    body.style.translate = '';
    if (!prefersReducedMotion()) body.animate([{ translate: `${d.by}px` }, { translate: '0px' }], { duration: 200, easing: ARRIVE });
  };

  return (
    <dialog ref={dialogRef} tabIndex={-1} className={`cabinet-closeup is-felt ${piece?.layers ? 'is-curio' : ''}`} aria-label={piece?.name} data-shelf={shelf} onKeyDown={handleKey} {...dialogProps}>
      {piece && <div
        className="closeup-room"
        style={{ '--shape': piece.layers ? 3 / 4 : piece.shape, '--deep': piece.layers?.deep, '--bright': piece.layers?.bright, '--pale': piece.layers?.pale, '--longest': Math.max(...piece.name.split(/[ -]/).map((w) => w.length)), '--words': piece.name.split(' ').length } as CSSProperties}
        onPointerDown={handleDown}
        onPointerMove={handleMove}
        onPointerUp={handleUp}
        onPointerCancel={handleUp}
        // Anywhere that isn't the thing or a control puts it back.
        onClick={(e) => { if (!swiped.current && !(e.target as Element).closest('button, .closeup-art, .closeup-words')) dialogRef.current?.close(); }}
      >
        <div ref={bodyRef} className="closeup-body">
          <Held key={piece.id} piece={piece} artRef={artRef} opens={open && pickedUp === piece.id && Boolean(piece.covered)} onUncover={onUncover} />
        </div>
        <button type="button" className="closeup-pass is-back" aria-label="Previous" disabled={!list[at - 1]} onClick={() => pass(-1)}><ChevronLeft size={30} /></button>
        <button type="button" className="closeup-pass is-on" aria-label="Next" disabled={!list[at + 1]} onClick={() => pass(1)}><ChevronRight size={30} /></button>
        <button type="button" className="icon-close-btn closeup-close" aria-label="Put back" onClick={() => dialogRef.current?.close()}><X size={22} /></button>
      </div>}
    </dialog>
  );
}
