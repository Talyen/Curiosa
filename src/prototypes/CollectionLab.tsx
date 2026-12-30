import { type CSSProperties, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { sfx } from '../audio';
import { closeLook } from '../cabinetArt';
import { CURIO_SETS } from '../collectionSets';
import type { Piece } from '../components/CabinetPiece';
import { curioPiece } from '../components/cabinetPieces';
import { RELIC_POOL } from '../game/data';
import { ensureImages } from '../preload';
import { loadProfile } from '../storage';
import { CardBox } from './CardBox';
import { NameIndex } from './NameIndex';
import { OneAtATime } from './OneAtATime';
import './lab.css';

export interface LabPiece extends Piece { set: string; setName: string; opens: boolean }

export interface BrowserProps {
  list: LabPiece[];
  at: number;
  onAt: (at: number) => void;
  /** The names lie over the words, so what is shown only changes in place. */
  indexing: boolean;
}

/** What the big name and the colors around a Curio are worked out from. */
export const lookOf = (p: Piece) => ({
  '--shape': p.shape,
  // Without a color of its own, a piece must not borrow the one that is out.
  '--deep': (p.found && p.layers?.deep) || 'initial',
  '--bright': (p.found && p.layers?.bright) || 'initial',
  '--pale': (p.found && p.layers?.pale) || 'initial',
  '--longest': Math.max(...p.name.split(/[ -]/).map((w) => w.length)),
  // A short name of three words still fits on two lines.
  '--words': p.name.length < 16 ? Math.min(2, p.name.split(' ').length) : p.name.split(' ').length,
} as CSSProperties);

/** The room takes a dark, quiet color from whatever is out. Each new one fades over the last. */
function Room({ piece }: { piece: Piece }) {
  const deep = (piece.found && piece.layers?.deep) || '#4a4852';
  const [coats, setCoats] = useState([{ key: 0, deep }]);
  const top = coats[coats.length - 1]!;
  if (top.deep !== deep) setCoats([...coats.slice(-3), { key: top.key + 1, deep }]);
  return <div className="lab-room" aria-hidden="true">{coats.map((c) => <i key={c.key} style={{ '--deep': c.deep } as CSSProperties} />)}</div>;
}

type Way = 'one' | 'box';
const WAYS: Record<Way, string> = { one: 'One at a time', box: 'Box of cards' };

/** Development only (/?collection=one or /?collection=box): two ways to look through the Curios. */
export function CollectionLab() {
  const [profile] = useState(loadProfile);
  const [way, setWay] = useState<Way>(() => (new URLSearchParams(location.search).get('collection') === 'box' ? 'box' : 'one'));
  const [indexing, setIndexing] = useState(false);
  const list = useMemo<LabPiece[]>(() => {
    const known = new Map(RELIC_POOL.map((r) => [r.id, r]));
    return CURIO_SETS.flatMap((set) => set.curios.flatMap((id, i) => {
      const relic = known.get(id);
      return relic ? [{ ...curioPiece(relic, profile), set: set.id, setName: set.name, opens: i === 0 }] : [];
    }));
  }, [profile]);
  const [at, setAt] = useState(() => Math.max(0, list.findIndex((p) => p.id === new URLSearchParams(location.search).get('at'))));
  const now = list[at]!;

  // A whole set is ready at once, since that is what gets leafed through.
  useEffect(() => {
    const near = list.filter((p, i) => p.set === now.set || Math.abs(i - at) < 3);
    void ensureImages(near.flatMap((p) => [p.src, ...closeLook(p.layers).slice(0, 2)]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list, now.set]);

  const go = useCallback((to: number) => setAt((was) => {
    const next = Math.max(0, Math.min(list.length - 1, to));
    if (next !== was) sfx.goods(true);
    return next;
  }), [list.length]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return setIndexing(false);
      if (e.target instanceof HTMLInputElement) return;
      const by = ({ ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 } as Record<string, number>)[e.key];
      if (!by) return;
      // The arrows turn to the next one here, so they don't also move the focus.
      e.preventDefault();
      e.stopImmediatePropagation();
      go(at + by);
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [at, go]);

  const strip = useRef<HTMLElement>(null);
  useEffect(() => {
    const row = strip.current;
    const on = row?.querySelector<HTMLElement>('[aria-current]');
    if (row && on) row.scrollTo({ left: on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2, behavior: 'smooth' });
  }, [now.set]);

  const View = way === 'one' ? OneAtATime : CardBox;
  const other: Way = way === 'one' ? 'box' : 'one';
  return (
    <main className={`lab is-${way}`} style={lookOf(now)} data-indexing={indexing || undefined}>
      <Room piece={now} />
      <h1 className="sr-only">Collection</h1>
      <header className="lab-top">
        <button type="button" className="lab-way" onClick={() => { sfx.uiClick(); setWay(other); history.replaceState(null, '', `?collection=${other}`); }}>Try {WAYS[other]}</button>
        <nav ref={strip} className="lab-sets" aria-label="Sets">
          {CURIO_SETS.map((s) => (
            <button key={s.id} type="button" aria-current={s.id === now.set || undefined} onClick={() => { setIndexing(false); go(list.findIndex((p) => p.set === s.id)); }}>{s.name}</button>
          ))}
        </nav>
        <div className="lab-tools">
          <button type="button" className="icon-close-btn" aria-label="Find a Curio" aria-expanded={indexing} onClick={() => { sfx.uiClick(); setIndexing(!indexing); }}><Search size={20} /></button>
          <button type="button" className="icon-close-btn" aria-label="Close" onClick={() => location.assign('/')}><X size={22} /></button>
        </div>
      </header>
      <View list={list} at={at} onAt={go} indexing={indexing} />
      {indexing && <NameIndex list={list} at={at} foundInOrder={profile.curios} onAt={go} onDone={() => setIndexing(false)} />}
    </main>
  );
}
