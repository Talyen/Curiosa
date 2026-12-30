import { type CSSProperties, useEffect, useMemo, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { sfx } from '../audio';
import { closeLook } from '../cabinetArt';
import { CURIO_SETS } from '../collectionSets';
import { FIND_ALL, type Finding, findPieces } from '../components/CollectionFinder';
import type { Piece } from '../components/CabinetPiece';
import { curioPiece } from '../components/cabinetPieces';
import { CurioRooms } from '../components/CurioRooms';
import { RELIC_POOL } from '../game/data';
import { ensureImages, whenReady } from '../preload';
import { loadProfile } from '../storage';
import { Held } from './Held';
import { Shelves } from './Shelves';
import './collection.css';

export interface LabPiece extends Piece { set: string }
export interface LabSet { id: string; name: string; pieces: LabPiece[] }

/** What the big name and the colors around a Curio are worked out from. */
export const lookOf = (p: Piece) => ({
  '--shape': p.shape,
  // Without a color of its own, a piece must not borrow the one that is out.
  '--deep': (p.found && p.layers?.deep) || 'initial',
  '--bright': (p.found && p.layers?.bright) || 'initial',
  '--pale': (p.found && p.layers?.pale) || 'initial',
  '--longest': Math.max(...p.name.split(/[ -]/).map((w) => w.length)),
  '--letters': p.name.length,
  // A short name of three words still fits on two lines.
  '--words': p.name.length < 16 ? Math.min(2, p.name.split(' ').length) : p.name.split(' ').length,
} as CSSProperties);

/** Stand-ins, to see how the screen holds up once there is far more to collect. */
const LATER = ['Salt and Tide', 'The Night Market', 'Bones of the Hill', 'Paper Kingdoms', 'Hollow Saints', 'The Orchard', 'Clock and Candle', 'Songs for the Drowned', 'Under Glass', 'The Menagerie', 'Winter Quarters', 'Letters Home', 'The Long Table', 'Moth and Lantern', 'Rust and Rain', 'Small Gods', 'The Observatory', 'Thread and Needle', 'Wolves at the Door', 'The Apothecary', 'Painted Ships', 'Stone Soup', 'The Understudies', 'Honey and Smoke', 'Unfinished Business', 'The Lost Suit', 'A Good Hand', 'Kitchen Magic', 'The Last Act'];
function later(sets: LabSet[]): LabSet[] {
  const every = sets.flatMap((s) => s.pieces);
  const copy = (id: string, from: number, count: number) => Array.from({ length: count }, (_, i) => ({ ...every[(from + i) % every.length]!, id: `${id}-${i}`, set: id }));
  return [
    { ...sets[0]!, pieces: [...sets[0]!.pieces, ...copy(sets[0]!.id, 9, 43)] },
    ...sets.slice(1),
    ...LATER.map((name, i) => ({ id: `later-${i}`, name, pieces: copy(`later-${i}`, i * 11, 6 + (i * 7) % 19) })),
  ];
}

/** Development only (/?collection, or /?collection=many): collections down one side, and what is held on the other. */
export function CollectionLab() {
  const asked = useMemo(() => new URLSearchParams(location.search), []);
  const many = asked.get('collection') === 'many';
  const [profile] = useState(loadProfile);
  const sets = useMemo<LabSet[]>(() => {
    const known = new Map(RELIC_POOL.map((r) => [r.id, r]));
    const real = CURIO_SETS.map((s) => ({
      id: s.id as string, name: s.name,
      pieces: s.curios.flatMap((id) => { const relic = known.get(id); return relic ? [{ ...curioPiece(relic, profile), set: s.id }] : []; }),
    }));
    return many ? later(real) : real;
  }, [profile, many]);
  const list = useMemo(() => sets.flatMap((s) => s.pieces), [sets]);
  const [held, setHeld] = useState(() => list.find((p) => p.id === asked.get('at')) ?? list[0]!);
  const [side, setSide] = useState(1);
  const [finding, setFinding] = useState<Finding | null>(null);

  /** The last one asked for comes out once its painting can be drawn. */
  const wanted = useRef(held);
  const waiting = useRef<(() => void) | undefined>(undefined);
  const take = (piece: LabPiece) => {
    if (piece === wanted.current) return;
    setSide(Math.sign(list.indexOf(piece) - list.indexOf(wanted.current)));
    wanted.current = piece;
    waiting.current?.();
    waiting.current = whenReady([piece.src, ...closeLook(piece.layers).slice(0, 2)], () => { sfx.goods(true); setHeld(piece); });
  };
  useEffect(() => () => waiting.current?.(), []);
  useEffect(() => {
    const at = list.indexOf(held);
    void ensureImages([list[at + 1], list[at - 1]].flatMap((p) => (p ? [p.src, ...closeLook(p.layers)] : [])));
  }, [held, list]);

  const found = useMemo(() => {
    if (!finding) return null;
    const words = finding.words.trim().toLowerCase();
    const named = new Set(findPieces(list, finding, profile.curios).map((p) => p.id));
    const inside = new Set(sets.filter((s) => words && s.name.toLowerCase().includes(words)).map((s) => s.id));
    return findPieces(list, { ...finding, words: '' }, profile.curios).filter((p) => named.has(p.id) || inside.has((p as LabPiece).set)) as LabPiece[];
  }, [finding, list, sets, profile]);

  const input = useRef<HTMLInputElement>(null);
  const search = useRef<HTMLButtonElement>(null);
  const look = () => {
    sfx.uiClick();
    setFinding(finding ? null : FIND_ALL);
  };
  useEffect(() => { if (finding) input.current?.focus({ preventScroll: true }); }, [Boolean(finding)]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      e.preventDefault();
      if (!finding) return location.assign('/');
      setFinding(null);
      search.current?.focus();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [finding]);

  return (
    <main className={`coll ${finding ? 'is-finding' : ''}`} style={lookOf(held)}>
      <CurioRooms room={held.layers?.room} dark={!held.found} side={side} />
      <i className="coll-shade" aria-hidden="true" />
      <header className="coll-top">
        {finding ? (
          <input ref={input} className="coll-words" type="text" value={finding.words} placeholder="Name or effect" aria-label="Name or effect" autoComplete="off" spellCheck={false} maxLength={40}
            onChange={(e) => setFinding({ ...finding, words: e.target.value })} />
        ) : <h1>Collection</h1>}
        <button ref={search} type="button" className="coll-tool" aria-label={finding ? 'Stop looking' : 'Find a Curio'} onClick={look}>{finding ? <X size={24} /> : <Search size={24} />}</button>
      </header>
      <button type="button" className="coll-back" onClick={() => location.assign('/')}>Back</button>
      <Shelves sets={sets} held={held} finding={finding} found={found} onFind={setFinding} onTake={take} many={many} />
      <Held held={held} onStep={(by) => { const next = list[list.indexOf(wanted.current) + by]; if (next) take(next); return Boolean(next); }} />
    </main>
  );
}
