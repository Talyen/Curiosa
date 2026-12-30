import { type CSSProperties, type KeyboardEvent, type PointerEvent, type RefObject, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { sfx } from '../audio';
import { closeLook } from '../cabinetArt';
import { ARRIVE, GLIDE, prefersReducedMotion, released } from '../motion';
import { ensureImages } from '../preload';
import { type Piece, PieceArt, pieceRule, pieceTag } from './CabinetPiece';
import { CurioRooms } from './CurioRooms';
import { RichEffectText } from './RichEffectText';
import { RuleText } from './TooltipText';
import { useModalDialog } from './useModalDialog';
import './cabinet-closeup.css';
import './cabinet-room.css';

/** Up off the page, and back down. The way back is as long as `--closeup-away` in cabinet-closeup.css. */
const LIFT_MS = 340;
const RETURN_MS = 240;
const PASS_OUT_MS = 110;
const PASS_IN_MS = 260;
const PASS_BY = 70;
/** A thumb that has moved this far means the next one. */
const SWIPE_PX = 44;

/** Puts one part back as it was painted, from wherever it had got to. */
function straighten(el: Element | null, duration: number) {
  if (!el) return;
  const { transform } = getComputedStyle(el);
  el.getAnimations().forEach((a) => a.cancel());
  el.animate([{ transform }, { transform: 'none' }], { duration, easing: GLIDE, fill: 'forwards' });
}

/** For the way home, the figure steps back into its place and its card stops leaning. */
export function settle(art: HTMLElement, duration: number, card = duration) {
  for (const el of art.querySelectorAll('.curio-rise, .curio-rise > img, .curio-scene > img')) straighten(el, duration);
  straighten(art.querySelector('.closeup-card'), card);
}

/** The thing itself, on its card. A Curio's painting is in layers, so once it is found it can step out. */
export function HeldArt({ piece, artRef }: { piece: Piece; artRef?: RefObject<HTMLDivElement | null> }) {
  const layers = piece.layers;
  return (
    <div
      ref={artRef}
      className={`closeup-art ${piece.found ? '' : 'is-locked'} ${layers?.way ? `is-${layers.way}` : ''}`}
      style={{ '--rise': piece.found ? layers?.rise : 1, '--hang': layers?.hang && `${layers.hang[0]! * 100}% ${layers.hang[1]! * 100}%`, '--foot': layers && `${layers.foot[0]! * 100}% ${layers.foot[1]! * 100}%` } as CSSProperties}
    >
      <span className="closeup-lean"><span className="closeup-card" aria-hidden="true">
        {layers ? (
          <>
            <span className="curio-scene"><img src={layers.bg} alt="" decoding="sync" draggable={false} /><i /></span>
            <span className="curio-window"><span className="curio-rise"><img src={layers.fig} alt="" decoding="sync" draggable={false} /></span></span>
          </>
        ) : <PieceArt piece={{ ...piece, won: undefined }} />}
      </span></span>
    </div>
  );
}

/** Its name, then everything else there is to say on one plaque. */
export function HeldWords({ piece }: { piece: Piece }) {
  const tag = pieceTag(piece);
  return (
    <div className={`closeup-words ${piece.found ? '' : 'is-locked'}`} aria-live="polite">
      <h2 className="closeup-name"><RichEffectText text={piece.name} /></h2>
      <div className="closeup-plaque">
        {tag && <span className="cabinet-tier-pill">{tag}</span>}
        <RuleText rule={pieceRule(piece)} />
        {piece.about && <p className="cabinet-tip-about">{piece.about}</p>}
        {piece.found && piece.facts}
        {piece.challenge && (
          <div className="closeup-challenge">
            <p className="closeup-terms"><RichEffectText text={piece.challenge.rule} /></p>
            <button type="button" className="arcade-btn is-next closeup-use" onClick={() => { sfx.uiClick(); piece.challenge!.begin(); }}>Begin {piece.challenge.name}</button>
            {piece.challenge.ends && <p className="cabinet-tip-about">{piece.challenge.ends}</p>}
          </div>
        )}
        {piece.found && piece.use && (piece.use.active
          ? <p className="closeup-use closeup-in-use">In use</p>
          : <button type="button" className="arcade-btn is-next closeup-use" onClick={(e) => { sfx.uiClick(); e.currentTarget.closest('dialog')?.focus(); piece.use!.lay(); }}>Use table</button>
        )}
      </div>
    </div>
  );
}

interface CabinetCloseupProps {
  open: boolean;
  list: Piece[];
  at: number;
  /** Where the thing lies on its page, for it to rise from and go back to. */
  placeOf: (id: string) => HTMLElement | null | undefined;
  onAt: (at: number) => void;
  /** It has been let go of, and starts back. */
  onClose: () => void;
  /** It lies on its page again. */
  onBack: () => void;
}

/** One thing picked up off its page and held close. The rest are a swipe or an arrow away. */
export function CabinetCloseup({ open, list, at, placeOf, onAt, onClose, onBack }: CabinetCloseupProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const artRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  /** Which way the last one went, for its room to follow. */
  const [side, setSide] = useState(1);
  /** Each time something is picked up, it is already in its own room. */
  const [times, setTimes] = useState(0);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setTimes(times + 1);
  }
  const passing = useRef<Animation | null>(null);
  const drag = useRef<{ id: number; x: number; y: number; by: number; sideways: boolean } | null>(null);
  const piece = list[at];

  const overPlace = () => {
    const art = artRef.current;
    const place = piece && placeOf(piece.id);
    if (!art || !place) return null;
    place.scrollIntoView({ block: 'nearest' });
    const [from, to] = [place.getBoundingClientRect(), art.getBoundingClientRect()];
    if (!from.width || !to.width) return null;
    // Its place may show only the middle of the picture, so it lands with the middle on the middle.
    const scale = Math.max(from.width / to.width, from.height / to.height);
    const [x, y] = [from.left + (from.width - to.width * scale) / 2 - to.left, from.top + (from.height - to.height * scale) / 2 - to.top];
    return { transform: `translate(${x}px, ${y}px) scale(${scale})` };
  };

  const dialogProps = useModalDialog(dialogRef, open, () => {
    const down = prefersReducedMotion() ? null : overPlace();
    onClose();
    if (!down) return onBack();
    // It steps back into its card and straightens as it goes, so it lands as the picture it was.
    settle(artRef.current!, RETURN_MS);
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
    const from = prefersReducedMotion() ? null : overPlace();
    artRef.current?.getAnimations().forEach((a) => a.cancel());
    if (from) {
      released(artRef.current?.animate([from, { transform: 'none' }], { duration: LIFT_MS, easing: ARRIVE }));
      released(artRef.current?.querySelector('.closeup-card')?.animate([{ transform: 'none' }, {}], { duration: LIFT_MS, easing: ARRIVE }));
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
      setSide(Math.sign(by));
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
      released(body.animate([{ translate: `${side * PASS_BY}px`, opacity: 0 }, { translate: '0px', opacity: 1 }], { duration: PASS_IN_MS, easing: ARRIVE }));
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
    if (e.button === 0 && !passing.current) drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, by: 0, sideways: false };
  };
  const handleMove = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId || !bodyRef.current) return;
    const [x, y] = [e.clientX - d.x, e.clientY - d.y];
    if (!d.sideways) {
      if (Math.abs(x) < 8 || Math.abs(x) < Math.abs(y)) return;
      d.sideways = true;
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
    if (!prefersReducedMotion()) released(body.animate([{ translate: `${d.by}px` }, { translate: '0px' }], { duration: 200, easing: ARRIVE }));
  };

  return (
    <dialog ref={dialogRef} tabIndex={-1} className="cabinet-closeup is-felt" aria-label={piece?.name} onKeyDown={handleKey} {...dialogProps}>
      <CurioRooms key={times} room={piece?.layers?.room} dark={!piece?.found} side={side} />
      {piece && <div
        className="closeup-room"
        style={{ '--shape': piece.shape, '--deep': piece.layers?.deep, '--bright': piece.layers?.bright, '--pale': piece.layers?.pale, '--longest': Math.max(...piece.name.split(/[ -]/).map((w) => w.length)), '--words': piece.name.split(' ').length } as CSSProperties}
        onPointerDown={handleDown}
        onPointerMove={handleMove}
        onPointerUp={handleUp}
        onPointerCancel={handleUp}
      >
        <div ref={bodyRef} className="closeup-body">
          <HeldArt key={piece.id} piece={piece} artRef={artRef} />
          <HeldWords key={`${piece.id}-words`} piece={piece} />
        </div>
        <button type="button" className="closeup-pass is-back" aria-label="Previous" disabled={!list[at - 1]} onClick={() => pass(-1)}><ChevronLeft size={30} /></button>
        <button type="button" className="closeup-pass is-on" aria-label="Next" disabled={!list[at + 1]} onClick={() => pass(1)}><ChevronRight size={30} /></button>
        <button type="button" className="icon-close-btn closeup-close" aria-label="Put back" onClick={() => dialogRef.current?.close()}><X size={22} /></button>
      </div>}
    </dialog>
  );
}
