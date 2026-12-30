import { type CSSProperties, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { sfx } from '../audio';
import { CHALLENGE_BY_ID } from '../game/challenges';
import { ELEMENTS, RELIC_POOL } from '../game/data';
import { DECK_BY_ID, DECKS } from '../game/decks';
import { BOSS_FAMILIES, ENEMY_POOLS } from '../game/enemies';
import { POKER_HAND_DEFS } from '../game/pokerEngine';
import {
  TABLES,
  CURIO_CONDITIONS,
  DECK_CONDITIONS,
  hasFinishedRun,
  omenCondition,
  coveredIn,
  isCovered,
  REAGENT_CONDITIONS,
  type Covered,
  type Profile,
  type RunRecord,
} from '../game/progress';
import { REAGENT_LIST } from '../game/reagents';
import { actName, OMENS, ROMAN, TIER_NAMES } from '../game/rules';
import { TRAIT_LIST } from '../game/traits';
import { PINS, TREATMENTS } from '../game/treatments';
import { ARRIVE, GLIDE, prefersReducedMotion } from '../motion';
import type { CardSpec } from '../game/types';
import { type CabinetSection as CabinetTab, SAMPLE_CARD, SHELF_OF, cabinetInitialTab, tableArt, cabinetTabAssets, ensureImages, whenReady } from '../preload';
import { closeLook, curioLayers } from '../cabinetArt';
import { fitPieces } from '../pieceFit';
import { CabinetCloseup } from './CabinetCloseup';
import { CabinetPiece, isOpened, type Piece } from './CabinetPiece';
import { CardFace } from './CardFace';
import { DialogHeader, DialogTabs } from './DialogParts';
import { CurioArt } from './CurioArt';
import { CurioRooms } from './CurioRooms';
import { ElementSvg } from './FantasyArt';
import { OmenArt } from './OmenArt';
import { elementVars } from './PlayingCard';
import { ReagentArt } from './ReagentArt';
import { RichEffectText } from './RichEffectText';
import { useModalDialog } from './useModalDialog';
import { WaxMark } from './WaxMark';
import './menu.css';
import './cabinet-room.css';

interface CabinetDialogProps {
  open: boolean;
  onClose: () => void;
  profile: Profile;
  activeTable: string;
  onTable: (id: string) => void;
  /** The player has taken the cover off something. */
  onUncover: (kind: Covered['kind'], id: string) => void;
  /** A Daily Deal is under way, which replaying another would end. */
  dailyUnderWay: boolean;
  onReplayRun: (entry: RunRecord) => void;
}

const BESTIARY_LIST = [
  ...[ENEMY_POOLS.normal, ...Object.values(BOSS_FAMILIES)].flat().map((e) => ({ ...e, tier: 'normal' as const })),
  ...ENEMY_POOLS.boss.map((e) => ({ ...e, tier: 'boss' as const })),
];

/** Every treatment and pin is shown on the same card, so only the difference between them stands out. */
const sample = (change: Pick<CardSpec, 'treatment' | 'pin'>) => {
  const card: CardSpec = { ...SAMPLE_CARD, uid: 'cabinet-sample', ...change };
  return <span className="p-card cabinet-card" style={elementVars(card)}><CardFace card={card} preview /></span>;
};
const TREATMENT_PIECES: Piece[] = Object.values(TREATMENTS).map((t) => ({ id: t.id, name: t.name, rule: t.rule, found: true, shape: 3 / 4, art: sample({ treatment: t.id }) }));
const PIN_PIECES: Piece[] = Object.values(PINS).map((t) => ({ id: t.id, name: t.name, rule: t.rule, found: true, shape: 3 / 4, art: sample({ pin: t.id }) }));

const LEAVE_MS = 130;
const ENTER_MS = 300;
/** How far a shelf comes in from the side its tab is on. */
const ENTER_BY = 44;

/** Progress between runs: shelves of everything found so far, with room for what is still to find. */
export function CabinetDialog({ activeTable, onTable, open, onClose, profile, onUncover, dailyUnderWay, onReplayRun }: CabinetDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const covered = coveredIn(profile);
  /** The tab that was pressed. Its shelf follows as soon as its pictures are ready. */
  const [chosenTab, setChosenTab] = useState<CabinetTab>(() => cabinetInitialTab(covered));
  const [shownTab, setShownTab] = useState(chosenTab);
  /** Shelves still on their way out. */
  const [leaving, setLeaving] = useState<CabinetTab[]>([]);
  /** The shelf the Cabinet opened on, which fills piece by piece. */
  const [filling, setFilling] = useState<CabinetTab | null>(chosenTab);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      const start = covered.length ? cabinetInitialTab(covered) : chosenTab;
      setChosenTab(start);
      setShownTab(start);
      setFilling(start);
      setLeaving([]);
    }
  }
  /** What is in hand, and whether it is on its way back to the table. */
  const [held, setHeld] = useState<{ shelf: CabinetTab; at: number; open: boolean; side: number } | null>(null);
  /** The Curio whose painting is the room: the last one held, or the one the pointer rests on. */
  const [look, setLook] = useState(() => RELIC_POOL.find((r) => profile.curios.includes(r.id) && !isCovered(profile, 'curio', r.id))?.id ?? RELIC_POOL[0]!.id);
  const resting = useRef(0);
  const holding = useRef<(() => void) | null>(null);
  useEffect(() => () => window.clearTimeout(resting.current), []);
  const lookAt = (p: Piece) => (looking: boolean) => {
    window.clearTimeout(resting.current);
    // Long enough that crossing the shelf doesn't set the whole room turning.
    if (looking && isOpened(p)) resting.current = window.setTimeout(() => setLook(p.id), 220);
  };
  const pendingTabRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (!open) return;
    return () => {
      pendingTabRef.current?.();
      pendingTabRef.current = null;
    };
  }, [open]);

  const selectTab = (next: CabinetTab) => {
    pendingTabRef.current?.();
    setChosenTab(next);
    pendingTabRef.current = whenReady(cabinetTabAssets(next), () => {
      pendingTabRef.current = null;
      setShownTab(next);
    });
  };

  const dialogProps = useModalDialog(dialogRef, open, onClose);
  const replay = (entry: RunRecord) => {
    onClose();
    onReplayRun(entry);
  };

  const curioCondition = (id: string) => CURIO_CONDITIONS.find((c) => c.id === id)?.condition ?? '';
  const deckCondition = (id: string) => DECK_CONDITIONS.find((c) => c.id === id)?.condition ?? '';
  const coveredTabs = new Set(covered.map((u) => SHELF_OF[u.kind]));
  const met = BESTIARY_LIST.filter((e) => profile.enemies?.includes(e.id));
  const tables = TABLES.filter(t => t.earned(profile));
  const shelves: Record<Exclude<CabinetTab, 'ledger'>, Piece[]> = {
    curios: RELIC_POOL.map((r) => {
      const found = profile.curios.includes(r.id);
      const won = found ? profile.stats.curioBestOmen?.[r.id] : undefined;
      return {
        kind: 'curio', id: r.id, layers: curioLayers(r.id), shape: 1, art: <CurioArt relic={r} />, name: r.name, rarity: r.rarity, found, covered: isCovered(profile, 'curio', r.id),
        rule: r.description, condition: curioCondition(r.id), won,
        about: won === undefined ? undefined : won > 0 ? `Won with Omen ${ROMAN[won]}` : 'Won with no Omen',
      };
    }),
    decks: DECKS.map((d) => {
      const found = profile.decks.includes(d.id);
      const wins = profile.stats.deckWins[d.id] ?? 0;
      const bestOmen = profile.stats.deckBestOmen?.[d.id] ?? 0;
      return {
        kind: 'deck', id: d.id, shape: 3 / 4, art: <span className={`deck-back is-${d.id}`} />, name: d.name, found, covered: isCovered(profile, 'deck', d.id),
        rule: d.rule, condition: deckCondition(d.id),
        about: !found ? undefined : [
          wins ? `${wins} ${wins === 1 ? 'win' : 'wins'}` : 'Not yet won', bestOmen ? `best with Omen ${ROMAN[bestOmen]}` : '',
        ].filter(Boolean).join(', '),
      };
    }),
    tables: TABLES.map((t) => {
      const art = tableArt(t.id);
      return {
        kind: 'table', id: t.id, shape: 16 / 9, name: t.name, found: tables.includes(t), covered: isCovered(profile, 'table', t.id),
        art: <span className="table-sample">{art ? <img src={art} alt="" decoding="sync" draggable={false} /> : <span className="felt-layer" />}</span>,
        rule: '', condition: t.condition, use: { active: activeTable === t.id, lay: () => onTable(t.id) },
      };
    }),
    apothecary: REAGENT_LIST.map((r) => {
      const found = profile.reagents.includes(r.id);
      return {
        kind: 'reagent', id: r.id, shape: 1, art: <ReagentArt id={r.id} />, name: r.name, found, covered: isCovered(profile, 'reagent', r.id),
        rule: r.rule, condition: REAGENT_CONDITIONS.find((c) => c.id === r.id)?.condition ?? '',
      };
    }),
    bestiary: met.map((e) => ({
      id: e.id, shape: 4 / 3, art: <img className="card-illustration" src={e.art} alt="" decoding="sync" draggable={false} />, name: e.name, found: true,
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
    })),
    omens: OMENS.filter((o) => o.level <= profile.omen + 1).map((o) => {
      const found = o.level <= profile.omen;
      return {
        kind: 'omen', id: String(o.level), shape: 3 / 4, art: <OmenArt omen={o} />, name: o.name, found, covered: isCovered(profile, 'omen', String(o.level)),
        tag: `Omen ${ROMAN[o.level]}`, rule: o.rule, condition: omenCondition(o.level),
      };
    }),
  };
  const countOf = (pieces: Piece[]) => `${pieces.filter(isOpened).length} of ${pieces.length}`;

  // A shelf appears once there is something of its kind to put on it.
  const tabs = ([
    ['curios', 'Curios', countOf(shelves.curios), true],
    ['decks', 'Decks', countOf(shelves.decks), true],
    ['tables', 'Tables', countOf(shelves.tables), true],
    ['apothecary', 'Apothecary', countOf(shelves.apothecary), profile.mechanics.includes('apothecary')],
    ['bestiary', 'Bestiary', `${met.length} beaten`, met.length > 0],
    ['omens', 'Omens', `Reached ${ROMAN[profile.omen]}`, profile.omen > 0],
    ['ledger', 'Ledger', `${profile.stats.runs} ${profile.stats.runs === 1 ? 'run' : 'runs'}`, hasFinishedRun(profile)],
  ] as [CabinetTab, string, string, boolean][]).filter(([, , , shown]) => shown).map(([id, label, count]) => ({ id, label, count }));
  // Resetting progress can empty the shelf that was last open.
  const onShelf = (id: CabinetTab) => tabs.some((t) => t.id === id);
  const tab = onShelf(shownTab) ? shownTab : 'curios';

  // The last shelf stays where it is and gives way beneath the next one, which comes in from the side of its tab.
  const lastTab = useRef(tab);
  const [before, setBefore] = useState(tab);
  if (before !== tab) {
    setBefore(tab);
    setLeaving((those) => [...those.filter((id) => id !== tab && id !== before), before]);
  }
  useLayoutEffect(() => {
    const from = lastTab.current;
    lastTab.current = tab;
    if (from === tab || !open) return;
    const panel = (id: CabinetTab) => stageRef.current?.querySelector<HTMLElement>(`#cab-panel-${id}`);
    const done = (id: CabinetTab) => {
      setLeaving((those) => those.filter((other) => other !== id));
      setFilling((other) => (other === id ? null : other));
    };
    const [entering, going] = [panel(tab), panel(from)];
    if (prefersReducedMotion()) return done(from);
    const order = tabs.map((t) => t.id);
    const side = Math.sign(order.indexOf(tab) - order.indexOf(from)) || 1;
    // Pressed again halfway, each carries on from where it is.
    const now = (el: HTMLElement) => {
      const { opacity, translate } = getComputedStyle(el);
      const moving = el.getAnimations().length > 0;
      el.getAnimations().forEach((a) => a.cancel());
      return { moving, opacity, translate: translate === 'none' ? '0px' : translate };
    };
    if (going) {
      const { opacity, translate } = now(going);
      const leave = going.animate([{ opacity, translate }, { opacity: 0, translate: `${side * -ENTER_BY / 2}px` }], { duration: LEAVE_MS, easing: GLIDE, fill: 'forwards' });
      leave.onfinish = () => done(from);
    }
    if (entering) {
      const at = now(entering);
      entering.animate(
        [at.moving ? { opacity: at.opacity, translate: at.translate } : { opacity: 0, translate: `${side * ENTER_BY}px` }, { opacity: 1, translate: '0px' }],
        { duration: ENTER_MS, delay: at.moving ? 0 : LEAVE_MS / 2, easing: ARRIVE, fill: 'backwards' }
      );
    }
    // Only a change of shelf sets these going.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  useEffect(() => {
    if (open) stageRef.current?.querySelector(`#cab-panel-${tab} .is-covered`)?.scrollIntoView({ block: 'nearest' });
  }, [open, tab]);

  // As large as the room allows, whatever its shape.
  const [room, setRoom] = useState({ width: 0, height: 0, rem: 16 });
  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage || !open) return;
    const measure = () => {
      const body = stage.querySelector('.cabinet-body');
      if (!body || !stage.clientWidth) return;
      const pad = getComputedStyle(body);
      const next = {
        width: body.clientWidth - parseFloat(pad.paddingLeft) - parseFloat(pad.paddingRight),
        height: stage.clientHeight - parseFloat(pad.paddingTop) - parseFloat(pad.paddingBottom),
        rem: parseFloat(getComputedStyle(document.documentElement).fontSize),
      };
      setRoom((was) => (was.width === next.width && was.height === next.height && was.rem === next.rem ? was : next));
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(stage);
    return () => watch.disconnect();
  }, [open]);

  /** The Curio in hand. What isn't opened yet keeps its place dark. */
  const inHand = held?.open && held.shelf === 'curios' ? shelves.curios[held.at] : undefined;
  if (inHand && isOpened(inHand) && look !== inHand.id) setLook(inHand.id);
  const place = { id: look, dark: Boolean(inHand && !isOpened(inHand)) };

  /** Everything on one shelf, in the order the close-up passes through it. */
  const piecesOn = (id: CabinetTab) => (id === 'ledger' ? [] : id === 'apothecary' ? [...shelves.apothecary, ...TREATMENT_PIECES, ...PIN_PIECES] : shelves[id]);
  const fitOf = (id: CabinetTab) => {
    const { width, height, rem } = room;
    const phone = width < 40 * rem;
    const low = height < 22 * rem;
    const groups = id === 'apothecary'
      ? [shelves.apothecary, TREATMENT_PIECES, PIN_PIECES].map((list, i) => ({ count: list.length, shape: list[0]!.shape, head: i ? 4.2 * rem : 0 }))
      : [{ count: piecesOn(id).length, shape: piecesOn(id)[0]?.shape ?? 1 }];
    if (id === 'curios') {
      const [gap, rowGap] = [(phone ? 0.5 : 1.1) * rem, (phone ? 0.5 : 0.9) * rem];
      return { gap, rowGap, ...fitPieces(groups, { width, height, gap, rowGap, label: 0, least: (phone ? 3.2 : low ? 3.6 : 5) * rem, most: 11 * rem }) };
    }
    const wide = groups[0]!.shape > 1;
    const gap = (phone ? 0.6 : 0.95) * rem;
    return { gap, rowGap: rem, ...fitPieces(groups, {
      width, height, gap, rowGap: rem, label: 2.6 * rem,
      least: (wide ? (phone ? 7 : low ? 8 : 11) : phone ? 4.6 : low ? 5.4 : id === 'apothecary' ? 5.7 : 6.5) * rem, most: (wide ? 24 : 15) * rem,
    }) };
  };

  const shelfOf = (id: CabinetTab, list: Piece[], from = 0) => (
    <ul className="cabinet-grid">
      {list.map((p, i) => (
        <CabinetPiece
          key={p.id}
          piece={p}
          index={from + i}
          held={held?.shelf === id && held.at === from + i}
          onLook={p.layers && lookAt(p)}
          onHold={() => {
            window.clearTimeout(resting.current);
            holding.current?.();
            holding.current = whenReady(closeLook(p.layers), () => setHeld({ shelf: id, at: from + i, open: true, side: 1 }));
          }}
        />
      ))}
    </ul>
  );

  const contentsOf = (tab: CabinetTab) => (
    <>
      {tab === 'ledger' ? (
        <section className="cabinet-shelf" aria-labelledby="shelf-ledger">
          <h2 className="sr-only" id="shelf-ledger">Ledger</h2>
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
        </section>
      ) : (
        shelfOf(tab, shelves[tab])
      )}

      {tab === 'apothecary' && (
        <>
          <section className="cabinet-shelf" aria-labelledby="shelf-treatments">
            <h2 className="cabinet-shelf-title" id="shelf-treatments">Treatments</h2>
            {shelfOf(tab, TREATMENT_PIECES, shelves.apothecary.length)}
          </section>
          <section className="cabinet-shelf" aria-labelledby="shelf-pins">
            <h2 className="cabinet-shelf-title" id="shelf-pins">Pins</h2>
            {shelfOf(tab, PIN_PIECES, shelves.apothecary.length + TREATMENT_PIECES.length)}
          </section>
        </>
      )}
      {tab === 'bestiary' && (
        <>
          {profile.mechanics.includes('traits') && (
            <details className="cabinet-shelf cabinet-reference">
              <summary className="cabinet-shelf-title" onClick={() => sfx.uiTab()}>Enemy Traits</summary>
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
            </details>
          )}
        </>
      )}
    </>
  );

  return (
    <dialog
      ref={dialogRef}
      className="guide-dialog is-felt cabinet-dialog"
      aria-labelledby="cabinet-title"
      {...dialogProps}
    >
      <div className={`cabinet ${inHand ? 'is-away' : ''}`} style={{ '--deep': curioLayers(place.id)?.deep } as CSSProperties}>
        <CurioRooms id={place.id} dark={place.dark} side={held?.open ? held.side : 0} />
        <DialogHeader id="cabinet-title" closeLabel="Close cabinet">Cabinet</DialogHeader>

        <DialogTabs
          prefix="cab"
          label="Cabinet sections"
          className="cabinet-tabs"
          tabs={tabs.map((t) => ({
            id: t.id,
            label: (
              <>
                <span className="cabinet-tab-name">{t.label}{coveredTabs.has(t.id) && <WaxMark />}</span>
                <span className="cabinet-tab-count">{t.count}</span>
              </>
            ),
          }))}
          active={onShelf(chosenTab) ? chosenTab : tab}
          onIntent={(next) => { void ensureImages(cabinetTabAssets(next)); }}
          onSelect={selectTab}
        />

        <div ref={stageRef} className="cabinet-stage">
          {tabs.map((t) => t.id).filter((id) => id === tab || leaving.includes(id)).map((id) => {
            const fit = id === 'ledger' ? null : fitOf(id);
            return (
            <div
              key={id}
              id={`cab-panel-${id}`}
              className="cabinet-body"
              role="tabpanel"
              aria-labelledby={`cab-tab-${id}`}
              data-shelf={id}
              data-filling={filling === id || undefined}
              data-fits={fit?.fits || undefined}
              style={fit ? { '--columns': fit.columns, '--piece': `${fit.piece}px`, '--piece-gap': `${fit.gap}px`, '--row-gap': `${fit.rowGap}px` } as CSSProperties : undefined}
              inert={id !== tab}
            >
              {contentsOf(id)}
            </div>
            );
          })}
        </div>
      </div>
      <CabinetCloseup
        open={Boolean(held?.open)}
        list={held ? piecesOn(held.shelf) : []}
        at={held?.at ?? 0}
        shelf={held?.shelf ?? ''}
        placeOf={(id) => stageRef.current?.querySelector<HTMLElement>(`#cab-panel-${held?.shelf} [data-piece="${id}"] :is(.cabinet-object, .cabinet-curio-art)`)}
        onAt={(at) => {
          setHeld((h) => h && { ...h, at, side: Math.sign(at - h.at) });
        }}
        onClose={() => setHeld((h) => h && { ...h, open: false })}
        onBack={() => setHeld((h) => (h?.open ? h : null))}
        onUncover={onUncover}
      />
    </dialog>
  );
}
