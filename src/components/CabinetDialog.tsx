import { type CSSProperties, type ReactNode, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { type AlbumSize, albumSize, dealPages, fitPage } from '../albumPages';
import { sfx } from '../audio';
import { closeLook } from '../cabinetArt';
import { type ChapterArt, CURIO_SETS, SECTION_ART } from '../collectionSets';
import { CHALLENGE_BY_ID } from '../game/challenges';
import { ELEMENTS, RELIC_POOL } from '../game/data';
import { DECK_BY_ID, DECKS } from '../game/decks';
import { BOSS_FAMILIES, ENEMY_POOLS } from '../game/enemies';
import { POKER_HAND_DEFS } from '../game/pokerEngine';
import { TABLES, hasFinishedRun, type Profile, type RunRecord } from '../game/progress';
import { REAGENT_LIST } from '../game/reagents';
import { actName, OMENS, ROMAN, TIER_NAMES } from '../game/rules';
import { TRAIT_LIST } from '../game/traits';
import { PINS, TREATMENTS } from '../game/treatments';
import type { CardSpec } from '../game/types';
import { type CabinetSection, SAMPLE_CARD, cardArtOf, chapterArt, ensureImages, whenReady } from '../preload';
import { Album, type AlbumPage, type AlbumSpread, hurry, turnKey } from './Album';
import { CabinetCloseup } from './CabinetCloseup';
import { curioPiece, deckPiece, omenPiece, reagentPiece, tablePiece } from './cabinetPieces';
import { CabinetPiece, type Piece } from './CabinetPiece';
import { CardFace } from './CardFace';
import { CollectionFinder, FIND_ALL, findPieces, isFinding } from './CollectionFinder';
import { DialogHeader, DialogTabs } from './DialogParts';
import { ElementSvg } from './FantasyArt';
import { elementVars } from './PlayingCard';
import { RichEffectText } from './RichEffectText';
import { Tooltip } from './Tooltip';
import { useModalDialog } from './useModalDialog';
import './menu.css';

interface CabinetDialogProps {
  open: boolean;
  onClose: () => void;
  profile: Profile;
  activeTable: string;
  onTable: (id: string) => void;
  /** A Daily Deal is under way, which replaying another would end. */
  dailyUnderWay: boolean;
  onReplayRun: (entry: RunRecord) => void;
}

const BESTIARY_LIST = [
  ...[ENEMY_POOLS.normal, ...Object.values(BOSS_FAMILIES)].flat().map((e) => ({ ...e, tier: 'normal' as const })),
  ...ENEMY_POOLS.boss.map((e) => ({ ...e, tier: 'boss' as const })),
];

const SAMPLE_ART = cardArtOf(SAMPLE_CARD);
/** Every treatment and pin is shown on the same card, so only the difference between them stands out. */
const sample = (change: Pick<CardSpec, 'treatment' | 'pin'>) => {
  const card: CardSpec = { ...SAMPLE_CARD, uid: 'cabinet-sample', ...change };
  return <span className="p-card cabinet-card" style={elementVars(card)}><CardFace card={card} preview /></span>;
};
const TREATMENT_PIECES: Piece[] = Object.values(TREATMENTS).map((t) => ({ id: t.id, name: t.name, rule: t.rule, found: true, shape: 3 / 4, src: t.id === 'chimera' ? undefined : SAMPLE_ART[0], art: sample({ treatment: t.id }) }));
const PIN_PIECES: Piece[] = Object.values(PINS).map((t) => ({ id: t.id, name: t.name, rule: t.rule, found: true, shape: 3 / 4, src: SAMPLE_ART[0], art: sample({ pin: t.id }) }));

interface Chapter {
  id: string;
  section: CabinetSection;
  name: string;
  art?: ChapterArt;
  /** It shares its painting with the chapter before it, and shows it closer. */
  close?: boolean;
  pieces: Piece[];
  written?: ReactNode;
}

/** Where the album lies open: a chapter, and the thing in it that has to be in sight. */
interface Place { section: CabinetSection; chapter: string; piece: number }

const SECTION_NAMES: Record<CabinetSection, string> = {
  curios: 'Curios', decks: 'Decks', tables: 'Tables', apothecary: 'Apothecary', bestiary: 'Bestiary', omens: 'Omens', ledger: 'Ledger',
};
const SOUGHT = 'sought';

/** Runs, bests and the last runs played. */
function LedgerPage({ profile, dailyUnderWay, replay }: { profile: Profile; dailyUnderWay: boolean; replay: (entry: RunRecord) => void }) {
  return (
    <>
      <dl className="cabinet-ledger-stats">
        <div className="cabinet-stat">
          <dt className="cabinet-stat-label">Runs</dt>
          <dd className="cabinet-stat-value">{profile.stats.runs}</dd>
        </div>
        <div className="cabinet-stat">
          <dt className="cabinet-stat-label">Wins</dt>
          <dd className="cabinet-stat-value">{profile.stats.wins}</dd>
        </div>
        {profile.stats.bestHand && (
          <div className="cabinet-stat">
            <dt className="cabinet-stat-label">Best Hand</dt>
            <dd className="cabinet-stat-value">
              {profile.stats.bestHand.damage.toLocaleString()}
              <span className="cabinet-stat-sub">
                <RichEffectText text={POKER_HAND_DEFS[profile.stats.bestHand.kind].name} />
              </span>
            </dd>
          </div>
        )}
        {(profile.stats.bestStreak ?? 0) > 0 && (
          <div className="cabinet-stat">
            <dt className="cabinet-stat-label">Best Streak</dt>
            <dd className="cabinet-stat-value">{profile.stats.bestStreak}</dd>
          </div>
        )}
        {(profile.stats.bestAct ?? 0) > 3 && (
          <div className="cabinet-stat">
            <dt className="cabinet-stat-label">Deepest Act</dt>
            <dd className="cabinet-stat-value">{actName((profile.stats.bestAct ?? 1) - 1)}</dd>
          </div>
        )}
      </dl>
      {(profile.stats.history?.length ?? 0) > 0 && (
        <>
        {dailyUnderWay && profile.stats.history!.some((e) => e.dailyDate && e.seed) && (
          <p className="setup-replace">Replaying a Daily Deal ends your unfinished one.</p>
        )}
        <ul className="cabinet-history">
          {profile.stats.history!.map((entry, idx) => (
            <li key={`${entry.seed ?? idx}-${idx}`} className="cabinet-history-row">
              <span className={`cabinet-history-result ${entry.won ? 'is-win' : 'is-loss'}`}>
                {entry.won ? (entry.act > 3 ? actName(entry.act - 1) : 'Won') : actName(Math.max(0, entry.act - 1))}
              </span>
              <span className="cabinet-item-name">{entry.challenge ? CHALLENGE_BY_ID[entry.challenge].name : DECK_BY_ID[entry.deck].name.replace(' Deck', '')}</span>
              {entry.omen > 0 && <span className="cabinet-omen-numeral">Omen {ROMAN[entry.omen]}</span>}
              {entry.dailyDate && <span className="cabinet-history-daily">Daily</span>}
              {entry.finalHand && <span className="cabinet-history-daily">{entry.won ? 'Won with' : 'Last hand'} <RichEffectText text={POKER_HAND_DEFS[entry.finalHand].name} /></span>}
              <span className="cabinet-history-meta">
                {entry.bestDamage > 0 ? `Best ${entry.bestDamage.toLocaleString()}` : ''}
                {entry.dailyDate && entry.seed && (
                  <button
                    type="button"
                    className="cabinet-history-replay"
                    onClick={() => {
                      sfx.uiClick();
                      replay(entry);
                    }}
                    aria-label="Replay this Daily Deal"
                    title={`Replay Daily Deal${dailyUnderWay ? '. Ends your unfinished one.' : ''}`}
                  >
                    <RotateCcw size={13} />
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>
        </>
      )}
    </>
  );
}

const TRAIT_PAGE = (
  <dl className="cabinet-glossary">
    {TRAIT_LIST.map((t) => (
      <div key={t.id} className="cabinet-glossary-row">
        <dt className="cabinet-item-name">
          {t.name}{' '}
          {t.tiers.length === 1 && <span className="cabinet-tier-pill">Bosses</span>}
        </dt>
        <dd className="cabinet-item-note"><RichEffectText text={t.rule()} /></dd>
      </div>
    ))}
  </dl>
);

interface PageGrid { piece: number; columns: number; gap: number; across: number }

/** Lays chapters out on the pages of a book this size. */
function bindAlbum(chapters: Chapter[], size: AlbumSize): { spreads: AlbumSpread[]; fits: Record<string, PageGrid> } {
  const { two, page, pad, foot, band, rem } = size;
  const spreads: AlbumSpread[] = [];
  const fits: Record<string, PageGrid> = {};
  const [vw, vh] = [window.innerWidth, window.innerHeight];
  const room = (over: number) => ({ width: page.width - 2 * pad, height: page.height - foot - over - 0.4 * rem });
  // A thing here is never smaller than it is in a fight.
  const least = Math.max(4 * rem, Math.min(vw * 0.092, vh * 0.147, 8.3 * rem));
  // The sets of Curios are all laid out alike. Anything else is laid out by its own shape and number.
  const kindOf = (c: Chapter) => (c.section === 'curios' ? 'curios' : c.id);
  for (const kind of new Set(chapters.map(kindOf))) {
    const own = chapters.filter((c) => kindOf(c) === kind);
    const count = kind === 'curios' ? 9 : Math.max(...own.map((c) => c.pieces.length));
    const shape = Math.max(...own.flatMap((c) => c.pieces.map((p) => p.shape)), 0) || 3 / 4;
    const gap = Math.max(0.85 * rem, Math.min(page.width * 0.04, 1.5 * rem));
    const goods = { count, shape, label: 2.4 * rem, gap, least: least * (shape > 1.5 ? 1.75 : shape > 1 ? 1.3 : 1), most: (shape > 1 ? 18 : 12.5) * rem };
    const inside = fitPage(room(pad), goods);
    const opening = band ? fitPage(room(band + 0.8 * rem), goods) : inside;
    const piece = Math.min(inside.piece, opening.piece);
    const columns = Math.max(inside.columns, opening.columns);
    // What room is left beside them goes between them.
    const across = columns > 1 ? Math.min(gap * 2, (page.width - 2 * pad - columns * piece) / (columns - 1)) : gap;
    for (const c of own) {
      fits[c.id] = { piece, columns, gap, across };
      const whole = c.pieces.length > 0 && !c.written && c.pieces.every((p) => p.found);
      const about = { section: c.section, chapter: c.id, name: c.name, art: c.art, whole };
      const opens = band > 0 && Boolean(c.art);
      const pages: (AlbumPage & { at: number })[] = !opens && c.art ? [{ kind: 'plate', close: c.close, at: 0 }] : [];
      if (c.written) pages.push({ kind: 'written', body: c.written, band: opens, at: 0 });
      else {
        const [first, rest] = [opens ? opening.columns * opening.rows : inside.columns * inside.rows, inside.columns * inside.rows];
        dealPages(c.pieces.length, first, rest).forEach(({ from, to }, i) => pages.push({ kind: 'pictures', pieces: c.pieces.slice(from, to), from, band: opens && i === 0, at: from }));
      }
      // The painting comes round again rather than leave half the book bare.
      if (two && pages.length % 2) pages.push(c.art ? { kind: 'plate', close: true, at: c.pieces.length } : { kind: 'blank', at: c.pieces.length });
      for (let i = 0; i < pages.length; i += two ? 2 : 1) {
        spreads.push({ ...about, key: `${c.id}-${i}`, from: pages[i]!.at, pages: pages.slice(i, i + (two ? 2 : 1)) });
      }
    }
  }
  return { spreads, fits };
}

const picturesOf = (spread?: AlbumSpread) => {
  if (!spread) return [];
  const art = spread.art && chapterArt(spread.art);
  return [art?.plate, art?.glow, ...spread.pages.flatMap((p) => (p.kind === 'pictures' ? p.pieces.map((piece) => piece.src) : [])),
    ...(spread.chapter === 'treatments' ? cardArtOf({ ...SAMPLE_CARD, treatment: 'chimera' }) : [])];
};

/** Everything found so far, bound into an album, with a place kept for what is still to find. */
export function CabinetDialog({ activeTable, onTable, open, onClose, profile, dailyUnderWay, onReplayRun }: CabinetDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<Place>({ section: 'curios', chapter: CURIO_SETS[0]!.id, piece: 0 });
  const [finding, setFinding] = useState(FIND_ALL);
  /** What is in hand, and whether it is on its way back to its page. */
  const [held, setHeld] = useState<{ section: CabinetSection; at: number; open: boolean } | null>(null);
  const holding = useRef<(() => void) | null>(null);
  const pending = useRef<(() => void) | null>(null);
  const turning = useRef<Animation[] | null>(null);
  const next = useRef<(() => void) | null>(null);
  const quiet = useRef(true);
  useEffect(() => () => {
    pending.current?.();
    holding.current?.();
  }, [open]);

  const dialogProps = useModalDialog(dialogRef, open, onClose);
  const replay = (entry: RunRecord) => {
    onClose();
    onReplayRun(entry);
  };

  const [size, setSize] = useState<AlbumSize>(() => albumSize(window.innerWidth, window.innerHeight, 16));
  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage || !open) return;
    const measure = () => {
      if (!stage.clientWidth) return;
      quiet.current = true;
      setSize(albumSize(stage.clientWidth, stage.clientHeight, parseFloat(getComputedStyle(document.documentElement).fontSize)));
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(stage);
    return () => watch.disconnect();
  }, [open]);

  const curios = useMemo(() => {
    const piece = new Map(RELIC_POOL.map((r) => [r.id, curioPiece(r, profile)]));
    return CURIO_SETS.map((set) => ({ ...set, pieces: set.curios.flatMap((id) => piece.get(id) ?? []) }));
  }, [profile]);
  const met = BESTIARY_LIST.filter((e) => profile.enemies?.includes(e.id));
  const seeking = isFinding(finding);
  // Resetting progress can close a part of the album, and a part opens once there is something to put in it.
  const chapter = (section: CabinetSection, name: string, pieces: Piece[], more: Partial<Chapter> = {}): Chapter => ({ id: section, section, name, art: SECTION_ART[section], pieces, ...more });
  const chapters: Chapter[] = [
    ...(seeking
      ? [chapter('curios', 'Curios', findPieces(curios.flatMap((s) => s.pieces), finding, profile.curios), { id: SOUGHT, art: undefined })]
      : curios.map((s) => chapter('curios', s.name, s.pieces, { id: s.id, art: s.id }))),
    chapter('decks', 'Decks', DECKS.map((d) => deckPiece(d.id, profile))),
    chapter('tables', 'Tables', TABLES.map((t) => ({ ...tablePiece(t, profile), use: { active: activeTable === t.id, lay: () => onTable(t.id) } }))),
    ...(profile.mechanics.includes('apothecary') ? [
      chapter('apothecary', 'Reagents', REAGENT_LIST.map((r) => reagentPiece(r.id, profile))),
      chapter('apothecary', 'Treatments', TREATMENT_PIECES, { id: 'treatments' }),
      chapter('apothecary', 'Pins', PIN_PIECES, { id: 'pins' }),
    ] : []),
    ...(met.length ? [chapter('bestiary', 'Bestiary', met.map((e) => ({
      id: e.id, src: e.art, shape: 4 / 3, art: <img className="card-illustration" src={e.art} alt="" decoding="sync" draggable={false} />, name: e.name, found: true,
      tag: TIER_NAMES[e.tier], rule: '',
      facts: (
        <p className="shop-boss-facts">
          {([['Weak to', e.weakness], ['Resists', e.resistance]] as const).map(([word, element]) => (
            <span key={word} className="shop-boss-affinity" style={{ color: ELEMENTS[element].color }}>
              <ElementSvg element={element} size={14} /> <span>{word} {ELEMENTS[element].name}</span>
            </span>
          ))}
        </p>
      ),
    })))] : []),
    ...(met.length && profile.mechanics.includes('traits') ? [chapter('bestiary', 'Enemy Traits', [], { id: 'traits', written: TRAIT_PAGE })] : []),
    ...(profile.omen > 0 ? [chapter('omens', 'Omens', OMENS.filter((o) => o.level <= profile.omen + 1).map((o) => omenPiece(o, profile)))] : []),
    ...(hasFinishedRun(profile) ? [chapter('ledger', 'Ledger', [], { written: <LedgerPage profile={profile} dailyUnderWay={dailyUnderWay} replay={replay} /> })] : []),
  ];
  const { spreads, fits } = bindAlbum(chapters, size);

  const spreadAt = ({ section, chapter: id, piece }: Place) => {
    const own = spreads.flatMap((s, i) => (s.chapter === id && s.from <= piece ? [i] : []));
    return own.pop() ?? Math.max(0, spreads.findIndex((s) => s.section === section));
  };
  const at = spreadAt(place);
  const now = spreads[at]!;

  // The pages to either side are ready before anyone turns to them.
  useEffect(() => {
    if (open) void ensureImages([at, at + 1, at - 1].flatMap((i) => picturesOf(spreads[i])));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, now.key]);

  const goTo = (to: number) => {
    const spread = spreads[to];
    if (!spread || to === at) return;
    // A page already on its way hurries over, and this one follows it.
    if (turning.current) {
      hurry(turning.current);
      next.current = () => goTo(to);
      return;
    }
    pending.current?.();
    pending.current = whenReady(picturesOf(spread), () => {
      pending.current = null;
      quiet.current = false;
      sfx.pageTurn();
      setPlace({ section: spread.section, chapter: spread.chapter, piece: spread.from });
    });
  };
  const goToChapter = (id: string) => goTo(spreads.findIndex((s) => s.chapter === id));

  const sections = [...new Set(chapters.map((c) => c.section))];
  const marks = chapters.filter((c) => c.section === now.section);
  const shares = (section: CabinetSection) => {
    const own = section === 'curios' ? curios.flatMap((s) => s.pieces) : chapters.find((c) => c.section === section)!.pieces;
    return section === 'ledger' || section === 'bestiary' ? '' : `, ${own.filter((p) => p.found).length} of ${own.length} found`;
  };

  /** Everything in one part of the album, in the order the close-up passes through it. */
  const piecesIn = (section: CabinetSection) => chapters.filter((c) => c.section === section).flatMap((c) => c.pieces.map((piece, i) => ({ piece, place: { section, chapter: c.id, piece: i } })));
  const list = held ? piecesIn(held.section) : [];
  const hold = (piece: Piece, from: AlbumSpread) => {
    const all = piecesIn(from.section);
    const index = all.findIndex((p) => p.piece.id === piece.id);
    holding.current?.();
    holding.current = whenReady(closeLook(piece.layers), () => setHeld({ section: from.section, at: index, open: true }));
  };
  const drawPieces = (pieces: Piece[], chapterId: string) => {
    // Pieces are made anew each time, and a page on its way out still has the old ones, so they go by name.
    const fit = fits[chapterId] ?? Object.values(fits)[0];
    if (!pieces.length || !fit) return <p className="album-nothing">Nothing here</p>;
    return (
      <ul className="album-grid" style={{ '--piece': `${fit.piece}px`, '--gap': `${fit.gap}px`, '--across': `${fit.across}px`, '--columns': fit.columns } as CSSProperties}>
        {pieces.map((p, i) => (
          <CabinetPiece key={p.id} piece={p} index={i} held={list[held?.at ?? -1]?.piece.id === p.id} onHold={() => hold(p, now)} />
        ))}
      </ul>
    );
  };

  return (
    <dialog
      ref={dialogRef}
      className="guide-dialog is-felt cabinet-dialog"
      aria-labelledby="cabinet-title"
      onKeyDown={(e) => { const by = turnKey(e); if (by) { e.preventDefault(); goTo(at + by); } }}
      {...dialogProps}
    >
      <div ref={stageRef} className="cabinet">
        <Glow art={now.art} />
        <Album
          spreads={spreads}
          at={at}
          size={size}
          quiet={quiet}
          turningRef={turning}
          onTurned={() => { const then = next.current; next.current = null; then?.(); }}
          onTurn={(by) => goTo(at + by)}
          drawPieces={drawPieces}
        >
          <DialogHeader id="cabinet-title" closeLabel="Close collection">Collection</DialogHeader>
          <DialogTabs
            prefix="cab"
            label="Parts of the collection"
            className="album-tabs"
            tabs={sections.map((id) => ({
              id,
              label: (
                <>
                  <img src={chapterArt(SECTION_ART[id]).tab} alt="" decoding="sync" draggable={false} />
                  <span className="album-tab-name">{SECTION_NAMES[id]}<span className="sr-only">{shares(id)}</span></span>
                </>
              ),
            }))}
            active={now.section}
            onIntent={(id) => { void ensureImages(picturesOf(spreads.find((s) => s.section === id))); }}
            onSelect={(id) => goTo(spreads.findIndex((s) => s.section === id))}
          />
          {now.section === 'curios' && <CollectionFinder finding={finding} onFind={(f) => { quiet.current = true; setFinding(f); setPlace((was) => (isFinding(f) === seeking ? was : { section: 'curios', chapter: isFinding(f) ? SOUGHT : CURIO_SETS[0]!.id, piece: 0 })); }} />}
          {marks.length > 1 && (
            <nav className="album-marks" aria-label={SECTION_NAMES[now.section]}>
              {marks.map((c) => (
                <Tooltip key={c.id} variant="compact" preferred={size.two ? 'left' : 'top'} omitAriaDescription content={c.name}>
                  <button type="button" className={`album-mark ${c.id === now.chapter ? 'is-open' : ''}`} aria-label={c.name} aria-current={c.id === now.chapter || undefined}
                    onPointerEnter={() => { void ensureImages(picturesOf(spreads.find((s) => s.chapter === c.id))); }} onClick={() => goToChapter(c.id)}>
                    {c.section === 'curios' && c.art ? <img src={chapterArt(c.art).tab} alt="" decoding="sync" draggable={false} /> : <span>{c.name}</span>}
                  </button>
                </Tooltip>
              ))}
            </nav>
          )}
        </Album>
      </div>
      <CabinetCloseup
        open={Boolean(held?.open)}
        list={list.map((p) => p.piece)}
        at={held?.at ?? 0}
        shelf={held?.section ?? ''}
        placeOf={(id) => stageRef.current?.querySelector<HTMLElement>(`.album-now [data-piece="${id}"] .cabinet-curio-art`)}
        onAt={(to) => {
          setHeld((h) => h && { ...h, at: to });
          // The book behind stays open at whatever is in hand.
          quiet.current = true;
          setPlace(list[to]!.place);
        }}
        onClose={() => setHeld((h) => h && { ...h, open: false })}
        onBack={() => setHeld((h) => (h?.open ? h : null))}
      />
    </dialog>
  );
}

/** The light a chapter's painting throws on the room. A new one comes up over the last. */
function Glow({ art }: { art?: ChapterArt }) {
  const [lit, setLit] = useState([{ key: 0, art }]);
  const top = lit[lit.length - 1]!;
  if (top.art !== art) setLit([...lit.slice(-2), { key: top.key + 1, art }]);
  return (
    <div className="album-glow" aria-hidden="true">
      {lit.map((l) => (l.art ? <img key={l.key} className={l.key ? 'is-new' : ''} src={chapterArt(l.art).glow} alt="" decoding="sync" draggable={false} /> : <span key={l.key} className="is-new" />))}
    </div>
  );
}
