import { type CSSProperties, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { sfx } from '../audio';
import { closeLook } from '../cabinetArt';
import { CHALLENGES } from '../game/challenges';
import { type CollectionArt, CURIO_SETS, type Place, PLACES } from '../collectionSets';
import { FIND_ALL, type Finding, findPieces } from '../findPieces';
import { ELEMENTS, RELIC_POOL } from '../game/data';
import { DECKS } from '../game/decks';
import { BOSS_FAMILIES, BOSSES } from '../game/enemies';
import { hasChallenges, hasFinishedRun, type Profile, TABLES } from '../game/progress';
import { REAGENT_LIST } from '../game/reagents';
import { OMENS, TIER_NAMES } from '../game/rules';
import { PINS, TREATMENTS } from '../game/treatments';
import type { RunState } from '../game/run';
import type { CardSpec, ChallengeId } from '../game/types';
import { cardArtOf, ensureImages, placeArt, SAMPLE_CARD, whenReady } from '../preload';
import { type Piece } from './CabinetPiece';
import { curioPiece, deckPiece, omenPiece, reagentPiece, tablePiece } from './cabinetPieces';
import { CardFace } from './CardFace';
import { CollectionHeld } from './CollectionHeld';
import { LedgerPage, TraitsPage } from './CollectionLedger';
import { CollectionShelves } from './CollectionShelves';
import { CurioRooms } from './CurioRooms';
import { ElementSvg } from './FantasyArt';
import { elementVars } from './PlayingCard';
import { stripEffectMarkup } from './RichEffectText';
import { endsRun } from './runPlace';
import { useModalDialog } from './useModalDialog';
import { WayOut } from './WayOut';
import './collection.css';

/** A piece in its collection. Its id is its own across all of them. */
export interface Kept extends Piece { set: string; place?: Place; says: string; since?: number }
export interface Collection {
  id: string;
  name: string;
  art: CollectionArt;
  pieces: Kept[];
  /** How much of it has been found, where there is a whole to have found. */
  counted?: boolean;
  /** It is something to read, and holds no pieces. */
  written?: boolean;
}

const BESTIARY = [
  ...Object.values(BOSS_FAMILIES).flat().map((e) => ({ ...e, tier: 'normal' as const })),
  ...BOSSES.map((e) => ({ ...e, tier: 'boss' as const })),
];

/** Every treatment and pin is shown on the same card, so only the difference between them stands out. */
const sample = (t: { id: string; name: string; rule: string }, change: Pick<CardSpec, 'treatment' | 'pin'>): Piece => {
  const card: CardSpec = { ...SAMPLE_CARD, uid: 'collection-sample', ...change };
  return { id: t.id, name: t.name, rule: t.rule, found: true, shape: 3 / 4, art: <span className="p-card cabinet-card" style={elementVars(card)}><CardFace card={card} preview /></span> };
};
const TREATMENT_PIECES = Object.values(TREATMENTS).map((t) => sample(t, { treatment: t.id }));
const PIN_PIECES = Object.values(PINS).map((t) => sample(t, { pin: t.id }));
const SAMPLE_ART = [...cardArtOf(SAMPLE_CARD), ...cardArtOf({ ...SAMPLE_CARD, treatment: 'chimera' })];

const enemyPiece = (e: (typeof BESTIARY)[number]): Piece => ({
  id: e.id, src: e.art, shape: 4 / 3, art: <img src={e.art} alt="" decoding="async" draggable={false} />, name: e.name, found: true, tag: TIER_NAMES[e.tier], rule: '',
  facts: (
    <p className="shop-boss-facts">
      {([['Weak to', e.weakness], ['Resists', e.resistance]] as const).map(([word, element]) => (
        <span key={word} className="shop-boss-affinity" style={{ color: ELEMENTS[element].color }}>
          <ElementSvg element={element} size={14} /> <span>{word} {ELEMENTS[element].name}</span>
        </span>
      ))}
    </p>
  ),
});

/** Everything there is a place for so far. A kind the player hasn't met yet isn't mentioned. */
function collectionsOf(profile: Profile): Collection[] {
  const set = (id: CollectionArt, name: string, pieces: Piece[], { place, order, counted = true, says }: { place?: Place; order?: readonly string[]; counted?: boolean; says?: (p: Piece) => string } = {}): Collection => ({
    id, name, art: id, counted,
    pieces: pieces.map((p) => {
      const at = order ? order.indexOf(p.id) : -1;
      return {
        ...p, id: `${id}/${p.id}`, set: id, place, since: at < 0 ? undefined : order!.length - at,
        says: [p.name, name, p.found && p.tag, stripEffectMarkup((p.found ? p.rule : p.condition) ?? ''), says?.(p)].filter(Boolean).join(' '),
      };
    }),
  });
  const written = (id: CollectionArt, name: string): Collection => ({ id, name, art: id, pieces: [], written: true });
  const curio = new Map(RELIC_POOL.map((r) => [r.id, curioPiece(r, profile)]));
  const met = BESTIARY.filter((e) => profile.enemies?.includes(e.id));
  const foe = new Map(met.map((e) => [e.id, `weak to ${ELEMENTS[e.weakness].name} resists ${ELEMENTS[e.resistance].name}`]));
  return [
    ...CURIO_SETS.map((s) => set(s.id, s.name, s.curios.flatMap((id) => { const p = curio.get(id); return p ? [p] : []; }), { order: profile.curios })),
    set('decks', 'Decks', DECKS.map((d) => deckPiece(d.id, profile)), { place: 'decks', order: profile.decks }),
    set('tables', 'Tables', TABLES.map((t) => tablePiece(t, profile)), { place: 'tables' }),
    ...(profile.mechanics.includes('apothecary') ? [
      set('apothecary', 'Reagents', REAGENT_LIST.map((r) => reagentPiece(r.id, profile)), { place: 'apothecary', order: profile.reagents }),
      set('treatments', 'Treatments', TREATMENT_PIECES, { place: 'apothecary', counted: false }),
      set('pins', 'Pins', PIN_PIECES, { place: 'apothecary', counted: false }),
    ] : []),
    // Saying how many there are to meet would give away what is ahead.
    ...(met.length ? [set('bestiary', 'Bestiary', met.map(enemyPiece), { place: 'bestiary', order: profile.enemies, counted: false, says: (p) => foe.get(p.id) ?? '' })] : []),
    ...(BOSSES.some((b) => profile.enemies.includes(b.id)) ? [written('traits', 'Boss Traits')] : []),
    ...(profile.omen > 0 ? [set('omens', 'Omens', OMENS.filter((o) => o.level <= profile.omen + 1).map((o) => omenPiece(o, profile)), { place: 'omens', order: OMENS.map((o) => String(o.level)).slice(0, profile.omen) })] : []),
    ...(hasFinishedRun(profile) ? [written('ledger', 'Ledger')] : []),
  ];
}

/** The painting behind a piece in hand. */
const roomOf = (p: Kept) => p.layers?.room ?? (p.place && placeArt(p.place));
/** All that has to be drawn for a piece to come out. */
export const drawnFor = (p: Kept) => [p.src, ...closeLook(p.layers).slice(0, 2), ...(p.set === 'treatments' || p.set === 'pins' ? SAMPLE_ART : [])];

interface CollectionDialogProps {
  open: boolean;
  onClose: () => void;
  profile: Profile;
  activeTable: string;
  onTable: (id: string) => void;
  /** The run under way, which a challenge would end. */
  replaces: RunState | null;
  onChallenge: (id: ChallengeId) => void;
}

/** Everything found so far, with a place kept for what is still to find. Collections down one side, and one piece in hand on the other. */
export function CollectionDialog({ open, onClose, profile, activeTable, onTable, replaces, onChallenge }: CollectionDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const dialogProps = useModalDialog(dialogRef, open, onClose);
  const sets = useMemo(() => collectionsOf(profile), [profile]);
  const list = useMemo(() => sets.flatMap((s) => s.pieces), [sets]);
  const [heldId, setHeldId] = useState(() => (list.find((p) => p.found) ?? list[0]!).id);
  const [side, setSide] = useState(1);
  const [finding, setFinding] = useState<Finding | null>(null);
  // It opens again at whatever was last in hand, and never in the middle of a search.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setFinding(null);
  }
  // Resetting progress can close a collection with the piece in hand still in it.
  const held = list.find((p) => p.id === heldId) ?? list[0]!;

  /** The last one asked for comes out once its painting can be drawn. */
  const wanted = useRef(heldId);
  const waiting = useRef<(() => void) | undefined>(undefined);
  const indexOf = (id: string) => list.findIndex((p) => p.id === id);
  const take = (piece: Kept) => {
    if (piece.id === held.id && piece.id === wanted.current) return;
    setSide(Math.sign(indexOf(piece.id) - indexOf(wanted.current)) || 1);
    wanted.current = piece.id;
    waiting.current?.();
    waiting.current = whenReady(drawnFor(piece), () => { sfx.goods(true); setHeldId(piece.id); });
  };
  const step = (by: number) => {
    const next = list[indexOf(wanted.current) + by];
    if (next) take(next);
    // Going back to the one still in hand moves nothing, so it has to settle where it was.
    return Boolean(next) && next !== held;
  };
  // One that was still on its way as the screen closed never came, so the next step is counted from what is in hand.
  useEffect(() => {
    wanted.current = held.id;
    dialogRef.current?.querySelectorAll<HTMLElement>('.closeup-art').forEach((art) => { art.style.translate = ''; });
    return () => waiting.current?.();
    // Only as the screen opens and closes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const at = list.indexOf(held);
    void ensureImages([held, list[at + 1], list[at - 1]].flatMap((p) => (p ? [...drawnFor(p), roomOf(p)] : [])));
  }, [open, held, list]);

  const found = useMemo(() => finding && findPieces(list, finding), [finding, list]);
  // Beside the results, what is in hand is one of them. Upright they cover it, so it stays as it was.
  const firstFound = found && !found.some((p) => p.id === held.id) ? found[0] : undefined;
  const bringFound = useEffectEvent(() => { if (firstFound && innerWidth >= innerHeight) take(firstFound); });
  useEffect(() => {
    if (!firstFound) return;
    const settled = window.setTimeout(() => bringFound(), 260);
    return () => window.clearTimeout(settled);
  }, [firstFound]);
  const input = useRef<HTMLInputElement>(null);
  const search = useRef<HTMLButtonElement>(null);
  const looking = Boolean(finding);
  useEffect(() => { if (looking) input.current?.focus({ preventScroll: true }); }, [looking]);
  /** Going back leaves looking first, and the screen after that. */
  const stopLooking = () => {
    setFinding(null);
    search.current?.focus();
  };

  /** The Ledger opens on the deck of its newest run, and the traits on the last boss met. */
  const told = (id: string) => {
    const ids = id === 'ledger' ? profile.stats.history?.map((run) => `decks/${run.deck}`)
      : [...(profile.enemies ?? [])].reverse().filter((e) => BOSSES.some((b) => b.id === e)).map((e) => `bestiary/${e}`);
    const at = (ids ?? []).find((of) => list.some((p) => p.id === of && p.found));
    return list.find((p) => p.id === at);
  };

  const tableId = held.set === 'tables' ? held.id.slice('tables/'.length) : null;
  // A challenge is met on what it opens, until it has, and nowhere else.
  const challenge = !held.found && hasChallenges(profile) ? CHALLENGES.find((c) => c.opens === held.id.split('/')[1]) : undefined;
  const inHand = tableId ? { ...held, use: { active: tableId === activeTable, lay: () => onTable(tableId) } }
    : challenge ? { ...held, challenge: {
      ...challenge, ends: replaces ? endsRun(replaces) : undefined, begin: () => { onClose(); onChallenge(challenge.id); },
    } } : held;

  return (
    <dialog
      ref={dialogRef}
      className="guide-dialog is-felt coll-dialog"
      aria-labelledby={looking ? undefined : 'collection-title'}
      aria-label={looking ? 'Collection' : undefined}
      onKeyDown={(e) => { if (e.key === 'Escape' && finding) { e.preventDefault(); stopLooking(); } }}
      // A controller and a phone's own way back arrive here instead of as a key.
      onCancel={(e) => { if (finding && e.target === e.currentTarget) { e.preventDefault(); stopLooking(); } }}
      {...dialogProps}
    >
      <div
        className={`coll ${finding ? 'is-finding' : ''} ${found?.length === 0 ? 'is-bare' : ''}`}
        style={lookOf(held)}
        onPointerMove={(e) => {
          if (e.pointerType !== 'mouse') return;
          const stage = e.currentTarget.querySelector<HTMLElement>('.coll-stage');
          if (!stage) return;
          stage.style.setProperty('--lean-x', (e.clientX / innerWidth - 0.5).toFixed(3));
          stage.style.setProperty('--lean-y', (e.clientY / innerHeight - 0.5).toFixed(3));
        }}
      >
        <CurioRooms room={roomOf(held)} dark={!held.found} side={side} />
        <i className="coll-shade" aria-hidden="true" />
        <header className="coll-top">
          {finding ? (
            <input ref={input} className="coll-words" type="text" value={finding.words} placeholder="Name or effect" aria-label="Name or effect" autoComplete="off" spellCheck={false} maxLength={40}
              onChange={(e) => setFinding({ ...finding, words: e.target.value })} />
          ) : <h1 id="collection-title">Collection</h1>}
          <button ref={search} type="button" className="coll-tool coll-search" aria-label="Search" aria-pressed={looking} onClick={() => { sfx.uiClick(); setFinding(finding ? null : FIND_ALL); }}><Search size={24} /></button>
        </header>
        <WayOut to="home" className="coll-home" onClick={() => dialogRef.current?.close()} />
        <CollectionShelves
          sets={sets} held={held} finding={finding} found={found} activeTable={`tables/${activeTable}`} onFind={setFinding} onTake={take} about={told}
          read={(id) => (id === 'traits' ? <TraitsPage /> : <LedgerPage profile={profile} />)}
        />
        <CollectionHeld held={inHand} onStep={step} />
      </div>
    </dialog>
  );
}

/** What the big name and the colors around a piece are worked out from. */
export const lookOf = (p: Kept) => {
  const color = p.layers ?? (p.place && { ...PLACES[p.place], pale: undefined });
  return {
    '--shape': p.shape,
    // Without a color of its own, a piece must not borrow the one that is out.
    '--deep': (p.found && color?.deep) || 'initial',
    '--bright': (p.found && color?.bright) || 'initial',
    '--pale': (p.found && color?.pale) || 'initial',
    '--longest': Math.max(...p.name.split(/[ -]/).map((w) => w.length)),
    '--letters': p.name.length,
    // A short name of three words still fits on two lines.
    '--words': p.name.length < 16 ? Math.min(2, p.name.split(' ').length) : p.name.split(' ').length,
  } as CSSProperties;
};
