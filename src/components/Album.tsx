import { type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode, type RefObject, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { AlbumSize } from '../albumPages';
import { CHAPTER_LOOK, type ChapterArt } from '../collectionSets';
import { prefersReducedMotion } from '../motion';
import { chapterArt } from '../preload';
import type { CabinetSection } from '../preload';
import type { Piece } from './CabinetPiece';
import './album.css';

export type AlbumPage =
  | { kind: 'plate'; close?: boolean }
  | { kind: 'pictures'; pieces: Piece[]; from: number; band: boolean }
  | { kind: 'written'; body: ReactNode; band: boolean }
  | { kind: 'blank' };

/** What lies open at one time: one page on a narrow screen, two on a wide one. */
export interface AlbumSpread {
  key: string;
  section: CabinetSection;
  chapter: string;
  name: string;
  /** Pages of what was looked for have no painting. */
  art?: ChapterArt;
  /** Everything in the chapter is found. */
  whole: boolean;
  from: number;
  pages: AlbumPage[];
}

const TURN_MS = 720;
const RIFFLE_MS = 520;
const RIFFLE_APART = 75;
/** A press during a turn hurries it along. */
const HURRY = 3.5;
const TURN_EASE = 'cubic-bezier(0.42, 0.02, 0.28, 1)';
const SWIPE_PX = 44;

const paper = (art?: ChapterArt) => ({
  '--page': art ? CHAPTER_LOOK[art].page : '#2f2b38',
  '--ink': art ? CHAPTER_LOOK[art].ink : '#e9e2f4',
}) as CSSProperties;

interface AlbumProps {
  spreads: AlbumSpread[];
  at: number;
  size: AlbumSize;
  /** A new place in the book is opened without turning to it. */
  quiet: RefObject<boolean>;
  /** The turn under way, which the next one waits for. */
  turningRef: RefObject<Animation[] | null>;
  onTurned: () => void;
  onTurn: (by: number) => void;
  drawPieces: (pieces: Piece[], chapter: string) => ReactNode;
  /** The tabs, bookmarks and tools fixed to the book. */
  children: ReactNode;
}

export function hurry(turn: Animation[]) {
  turn.forEach((a) => a.updatePlaybackRate(HURRY));
}

export function Album({ spreads, at, size, quiet, turningRef, onTurned, onTurn, drawPieces, children }: AlbumProps) {
  const now = spreads[at]!;
  const last = useRef({ spread: now, at });
  const [open, setOpen] = useState(now.key);
  const [turn, setTurn] = useState<{ id: number; from: AlbumSpread; way: 1 | -1; leaves: number } | null>(null);
  if (open !== now.key) {
    setOpen(now.key);
    const from = last.current;
    const apart = Math.abs(at - from.at);
    setTurn(quiet.current || prefersReducedMotion() || from.spread.pages.length !== now.pages.length ? null
      : { id: (turn?.id ?? 0) + 1, from: from.spread, way: at >= from.at ? 1 : -1, leaves: Math.min(3, Math.max(1, apart)) });
  }
  useEffect(() => { last.current = { spread: now, at }; });

  const leavesRef = useRef<HTMLDivElement>(null);
  const turned = useRef(onTurned);
  turned.current = onTurned;
  useLayoutEffect(() => {
    const box = leavesRef.current;
    if (!turn || !box) return;
    const { way, leaves } = turn;
    const [time, wait] = leaves > 1 ? [RIFFLE_MS, RIFFLE_APART] : [TURN_MS, 0];
    const all: Animation[] = [];
    // On its own, a page leaves the book by its left edge and comes back the same way.
    const [start, end] = size.two ? [0, -180 * way] : way > 0 ? [0, -180] : [-180, 0];
    box.querySelectorAll<HTMLElement>('.album-leaf').forEach((leaf, i) => {
      const deep = (size.two || way > 0 ? -i : i - leaves + 1) * 0.3;
      const pose = (angle: number, lift = 0) => ({ transform: `rotateY(${angle}deg) translateZ(${deep}px) skewY(${lift}deg)` });
      const timing = { duration: time, delay: i * wait, easing: TURN_EASE, fill: 'both' } as const;
      const gone = (shown: number) => (size.two ? {} : { opacity: shown });
      const half = (start + end) / 2;
      all.push(leaf.animate([
        { ...pose(start), ...gone(way > 0 ? 1 : 0) }, { ...pose(half, way * (size.two ? -1.6 : -1)), ...gone(1), offset: 0.5 }, { ...pose(end), ...gone(way > 0 ? 0 : 1) },
      ], timing));
      const [front, back] = leaf.querySelectorAll<HTMLElement>('.leaf-shade');
      front?.animate([{ opacity: start === 0 ? 0 : 1 }, { opacity: 1, offset: 0.5 }, { opacity: end === 0 ? 0 : 1 }], timing);
      back?.animate([{ opacity: 1 }, { opacity: 1, offset: 0.5 }, { opacity: 0 }], timing);
    });
    const whole = time + (leaves - 1) * wait;
    box.parentElement!.querySelectorAll<HTMLElement>('.album-cast').forEach((cast) => {
      const under = cast.classList.contains(way > 0 ? 'is-right' : 'is-left');
      cast.animate([{ opacity: under ? 0.9 : 0 }, { opacity: 0.55, offset: 0.5 }, { opacity: under ? 0 : 0.9 }], { duration: whole, easing: TURN_EASE, fill: 'both' });
    });
    turningRef.current = box.parentElement!.getAnimations({ subtree: true });
    all[all.length - 1]!.onfinish = () => {
      turningRef.current = null;
      setTurn(null);
      turned.current();
    };
    return () => { turningRef.current = null; };
    // Only a new turn sets this going.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turn]);

  const draw = (spread: AlbumSpread | undefined, side: number) => (
    <Page spread={spread} page={spread?.pages[side]} side={side} number={spread ? spreads.findIndex((s) => s.key === spread.key) * spread.pages.length + side + 1 : 0} drawPieces={drawPieces} />
  );

  const drag = useRef<{ id: number; x: number; y: number } | null>(null);
  const swiped = useRef(false);
  const handleDown = (e: PointerEvent) => {
    swiped.current = false;
    drag.current = e.button === 0 ? { id: e.pointerId, x: e.clientX, y: e.clientY } : null;
  };
  const handleMove = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const [x, y] = [e.clientX - d.x, e.clientY - d.y];
    if (Math.abs(x) < SWIPE_PX || Math.abs(x) < 1.4 * Math.abs(y)) return;
    drag.current = null;
    swiped.current = true;
    onTurn(-Math.sign(x));
  };

  const { two, page, pad, foot, band } = size;
  const last_ = now.pages.length - 1;
  return (
    <div
      className="album"
      data-two={two || undefined}
      style={{ '--page-w': `${page.width}px`, '--page-h': `${page.height}px`, '--pad': `${pad}px`, '--foot': `${foot}px`, '--band': `${band}px`, ...paper(now.art) } as CSSProperties}
      onPointerDown={handleDown}
      onPointerMove={handleMove}
      onPointerUp={() => { drag.current = null; }}
      onPointerCancel={() => { drag.current = null; }}
      onClickCapture={(e) => { if (swiped.current) { e.preventDefault(); e.stopPropagation(); swiped.current = false; } }}
    >
      <div className="album-cover" aria-hidden="true" />
      {/* The pages already turned and those still to come. */}
      <div className="album-block" aria-hidden="true" style={{ '--read': spreads.length > 1 ? at / (spreads.length - 1) : 0 } as CSSProperties}><i /><i /></div>
      {children}
      <div className="album-now" role="tabpanel" id="cab-panel" aria-labelledby={`cab-tab-${now.section}`} data-section={now.section}>
        {now.pages.map((_, side) => <div key={`${now.key} ${side}`} className={`album-side ${side ? 'is-right' : 'is-left'}`}>{draw(now, side)}</div>)}
      </div>
      {turn && (
        <div key={turn.id} className="album-turn" aria-hidden="true" inert>
          {two && <div className={`album-side ${turn.way > 0 ? 'is-left' : 'is-right'}`}>{draw(turn.from, turn.way > 0 ? 0 : last_)}</div>}
          {!two && turn.way < 0 && <div className="album-side is-left">{draw(turn.from, 0)}</div>}
          <i className="album-cast is-left" />
          {two && <i className="album-cast is-right" />}
          <div ref={leavesRef} className={`album-leaves ${two && turn.way > 0 ? 'is-right' : 'is-left'}`}>
            {Array.from({ length: turn.leaves }, (_, i) => {
              const first = i === 0;
              const final = i === turn.leaves - 1;
              const front = two ? first ? [turn.from, turn.way > 0 ? 1 : 0] as const : undefined
                : turn.way > 0 ? first ? [turn.from, 0] as const : undefined : final ? [now, 0] as const : undefined;
              const back = two && final ? [now, turn.way > 0 ? 0 : 1] as const : undefined;
              return (
                <div key={i} className="album-leaf" style={two && turn.way < 0 ? { transformOrigin: '100% 50%' } : undefined}>
                  <div className="leaf-face">{front ? draw(...front) : <Page side={turn.way > 0 && two ? 1 : 0} />}<i className="leaf-shade" /></div>
                  <div className="leaf-face is-back">{back ? draw(...back) : <Page side={turn.way > 0 ? 0 : 1} />}<i className="leaf-shade" /></div>
                </div>
              );
            })}
          </div>
        </div>
      )}
      <button type="button" className="album-turner is-back" aria-label="Previous page" disabled={at === 0} onClick={() => onTurn(-1)}><ChevronLeft size={24} /></button>
      <button type="button" className="album-turner is-on" aria-label="Next page" disabled={at === spreads.length - 1} onClick={() => onTurn(1)}><ChevronRight size={24} /></button>
    </div>
  );
}

/** Arrow keys turn pages, except where they already move through something else. */
export function turnKey(e: KeyboardEvent): number {
  if ((e.target as Element).closest('[role=tablist], input, .cabinet-closeup, .album-finder')) return 0;
  return ({ ArrowRight: 1, PageDown: 1, ArrowLeft: -1, PageUp: -1 } as Record<string, number>)[e.key] ?? 0;
}

interface PageProps {
  spread?: AlbumSpread;
  page?: AlbumPage;
  side: number;
  number?: number;
  drawPieces?: AlbumProps['drawPieces'];
}

function Title({ spread }: { spread: AlbumSpread }) {
  return <h2 className={`album-title ${spread.whole ? 'is-whole' : ''}`}>{spread.name}</h2>;
}

function Painting({ art, close }: { art?: ChapterArt; close?: boolean }) {
  return art ? <img className={`album-painting ${close ? 'is-close' : ''}`} src={chapterArt(art).plate} alt="" decoding="sync" draggable={false} /> : null;
}

function Page({ spread, page = { kind: 'blank' }, side, number, drawPieces }: PageProps) {
  const banded = (page.kind === 'pictures' || page.kind === 'written') && page.band;
  return (
    <div className={`album-page is-${page.kind} ${side ? 'is-right' : ''} ${banded ? 'is-banded' : ''} ${spread && !spread.art ? 'is-sought' : ''}`} style={spread && paper(spread.art)} data-shelf={spread?.section}>
      {spread && page.kind === 'plate' && (
        <>
          <Painting art={spread.art} close={page.close} />
          {!page.close && <Title spread={spread} />}
        </>
      )}
      {spread && banded && <div className="album-band"><Painting art={spread.art} /><Title spread={spread} /></div>}
      {spread && page.kind === 'pictures' && drawPieces?.(page.pieces, spread.chapter)}
      {page.kind === 'written' && <div className="album-written">{page.body}</div>}
      {spread && page.kind !== 'plate' && (
        <p className="album-foot">
          <span className="album-number">{number}</span>
          {!banded && <span className="album-running">{spread.name}</span>}
        </p>
      )}
      <i className="album-grain" aria-hidden="true" />
    </div>
  );
}
