import { type CSSProperties, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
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
import type { CardSpec, ChallengeId, DeckId, Relic } from '../game/types';
import { type CabinetSection as CabinetTab, SAMPLE_CARD, SHELF_OF, cabinetInitialTab, tableArt, cabinetTabAssets, ensureImages, whenReady } from '../preload';
import { CabinetCover, useUnveil } from './CabinetCover';
import { CardFace } from './CardFace';
import { DialogHeader, DialogTabs } from './DialogParts';
import { TableSurface } from './FeltCloth';
import { CurioArt } from './CurioArt';
import { ElementSvg } from './FantasyArt';
import { OmenArt } from './OmenArt';
import { elementVars } from './PlayingCard';
import { ReagentArt } from './ReagentArt';
import { RichEffectText } from './RichEffectText';
import { Tooltip } from './Tooltip';
import { TooltipText } from './TooltipText';
import { useModalDialog } from './useModalDialog';
import { WaxMark } from './WaxMark';
import './menu.css';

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
  onReplayRun: (deck: DeckId, omen: number, seed: string, dailyDate?: string, traits?: boolean, challenge?: ChallengeId) => void;
}

const BESTIARY_LIST = [
  ...[ENEMY_POOLS.normal, ...Object.values(BOSS_FAMILIES)].flat().map((e) => ({ ...e, tier: 'normal' as const })),
  ...ENEMY_POOLS.boss.map((e) => ({ ...e, tier: 'boss' as const })),
];

/** One thing on a shelf, and what is shown in its tooltip on hover or tap. */
interface Piece {
  /** What it is kept under until it is found and opened. A treatment or pin is never covered. */
  kind?: Covered['kind'];
  id: string;
  art: ReactNode;
  name: string;
  rarity?: Relic['rarity'];
  /** A quiet tag beside the title (tier or Omen numeral). */
  tag?: string;
  /** How it has done across past runs. */
  about?: string;
  /** What it does. */
  rule: string;
  /** What finds it. */
  condition?: string;
  facts?: ReactNode;
  found: boolean;
  /** Found, but not opened yet. */
  covered?: boolean;
  /** The highest Omen it has won with, or 0 for a win without one. */
  won?: number;
}

const isOpened = (p: Piece) => p.found && !p.covered;

/** One thing on its shelf. Until its cover is off, it tells only what earns it, and keeps its effect to itself. */
function CabinetPiece({ piece: p, index, onUncover }: { piece: Piece; index: number; onUncover: (kind: Covered['kind'], id: string) => void }) {
  const kind = p.kind ?? 'curio';
  const { phase, press } = useUnveil(kind, Boolean(p.covered), () => onUncover(kind, p.id));
  const lifting = phase === 'lifting';
  const opened = isOpened(p);
  return (
    <li
      className={`cabinet-item ${p.found ? '' : 'is-locked'} ${p.covered ? 'is-covered' : ''} ${lifting ? 'is-unveiling' : ''}`}
      style={{ '--i': Math.min(index, 34) } as CSSProperties}
    >
      <Tooltip
        triggerMode="inspect"
        preferred="top"
        disabled={lifting}
        summoned={phase === 'shown'}
        content={
          <TooltipText
            title={p.name}
            rarity={opened ? p.rarity : undefined}
            tag={opened ? p.tag : p.covered ? 'Ready to open' : 'Not yet found'}
            rule={(opened ? p.rule : p.condition) || undefined}
          >
            {opened && p.about && <p className="cabinet-tip-about">{p.about}</p>}
            {p.facts}
          </TooltipText>
        }
      >
        <button
          type="button"
          className="cabinet-curio"
          aria-label={opened ? `${p.name}${p.won === undefined ? '' : `, ${p.about}`}` : `${p.name}, ${p.covered ? 'ready to open' : 'not yet found'}. ${p.condition}`}
          onClick={(e) => { if (press()) e.preventDefault(); }}
        >
          <span className="cabinet-curio-art" aria-hidden="true">
            {lifting && <span className="cabinet-glow" />}
            {opened && <span className="cabinet-under">{p.art}</span>}
            {(!opened || lifting) && <CabinetCover kind={kind} lifting={lifting} />}
            {opened && p.won !== undefined && <span className={`cabinet-seal ${p.won > 0 ? '' : 'is-plain'}`}>{p.won > 0 ? ROMAN[p.won] : ''}</span>}
          </span>
          <span className="cabinet-tile-label" aria-hidden="true">{p.name}</span>
          {p.covered && <WaxMark />}
        </button>
      </Tooltip>
    </li>
  );
}

/** A table says what it is beneath it, and a press lays it once its cover is off. */
function CabinetTable({ table, index, found, covered, selected, onUncover, onUse }: {
  table: (typeof TABLES)[number];
  index: number;
  found: boolean;
  covered: boolean;
  selected: boolean;
  onUncover: () => void;
  onUse: () => void;
}) {
  const { phase, press } = useUnveil('table', covered, onUncover);
  const lifting = phase === 'lifting';
  const opened = found && !covered;
  const art = tableArt(table.id);
  return (
    <li
      className={`cabinet-item ${found ? '' : 'is-locked'} ${covered ? 'is-covered' : ''} ${lifting ? 'is-unveiling' : ''}`}
      style={{ '--i': Math.min(index, 34) } as CSSProperties}
    >
      <button
        type="button"
        className="cabinet-curio"
        disabled={!found}
        aria-pressed={opened ? selected : undefined}
        onClick={() => {
          if (press()) return;
          sfx.uiClick();
          onUse();
        }}
      >
        <span className="table-sample">
          {lifting && <span className="cabinet-glow" />}
          {opened && <span className="cabinet-under">{art ? <img src={art} alt="" decoding="sync" draggable={false} /> : <span className="felt-layer" />}</span>}
          {(!opened || lifting) && <CabinetCover kind="table" lifting={lifting} />}
        </span>
        <span className="cabinet-item-name">{table.name}</span>
        <span className="cabinet-item-note">{selected ? 'In use' : opened ? 'Use table' : covered ? 'Ready to open' : table.condition}</span>
        {covered && <WaxMark />}
      </button>
    </li>
  );
}

/** Every treatment and pin is shown on the same card, so only the difference between them stands out. */
const sample = (change: Pick<CardSpec, 'treatment' | 'pin'>) => {
  const card: CardSpec = { ...SAMPLE_CARD, uid: 'cabinet-sample', ...change };
  return <span className="p-card cabinet-card" style={elementVars(card)}><CardFace card={card} preview /></span>;
};
const TREATMENT_PIECES: Piece[] = Object.values(TREATMENTS).map((t) => ({ id: t.id, name: t.name, rule: t.rule, found: true, art: sample({ treatment: t.id }) }));
const PIN_PIECES: Piece[] = Object.values(PINS).map((t) => ({ id: t.id, name: t.name, rule: t.rule, found: true, art: sample({ pin: t.id }) }));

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
    onReplayRun(entry.deck, entry.omen, entry.seed!, entry.dailyDate, entry.traits, entry.challenge);
  };

  const curioCondition = (id: string) => CURIO_CONDITIONS.find((c) => c.id === id)?.condition ?? '';
  const deckCondition = (id: string) => DECK_CONDITIONS.find((c) => c.id === id)?.condition ?? '';
  const coveredTabs = new Set(covered.map((u) => SHELF_OF[u.kind]));
  const met = BESTIARY_LIST.filter((e) => profile.enemies?.includes(e.id));
  const tables = TABLES.filter(t => t.earned(profile));
  const shelves: Record<Exclude<CabinetTab, 'ledger' | 'tables'>, Piece[]> = {
    curios: RELIC_POOL.map((r) => {
      const found = profile.curios.includes(r.id);
      const won = found ? profile.stats.curioBestOmen?.[r.id] : undefined;
      return {
        kind: 'curio', id: r.id, art: <CurioArt relic={r} />, name: r.name, rarity: r.rarity, found, covered: isCovered(profile, 'curio', r.id),
        rule: r.description, condition: curioCondition(r.id), won,
        about: won === undefined ? undefined : won > 0 ? `Won with Omen ${ROMAN[won]}` : 'Won with no Omen',
      };
    }),
    decks: DECKS.map((d) => {
      const found = profile.decks.includes(d.id);
      const wins = profile.stats.deckWins[d.id] ?? 0;
      const bestOmen = profile.stats.deckBestOmen?.[d.id] ?? 0;
      return {
        kind: 'deck', id: d.id, art: <span className={`deck-back is-${d.id}`} />, name: d.name, found, covered: isCovered(profile, 'deck', d.id),
        rule: d.rule, condition: deckCondition(d.id),
        about: !found ? undefined : [
          wins ? `${wins} ${wins === 1 ? 'win' : 'wins'}` : 'Not yet won', bestOmen ? `best with Omen ${ROMAN[bestOmen]}` : '',
        ].filter(Boolean).join(', '),
      };
    }),
    apothecary: REAGENT_LIST.map((r) => {
      const found = profile.reagents.includes(r.id);
      return {
        kind: 'reagent', id: r.id, art: <ReagentArt id={r.id} />, name: r.name, found, covered: isCovered(profile, 'reagent', r.id),
        rule: r.rule, condition: REAGENT_CONDITIONS.find((c) => c.id === r.id)?.condition ?? '',
      };
    }),
    bestiary: met.map((e) => ({
      id: e.id, art: <img className="card-illustration" src={e.art} alt="" decoding="sync" draggable={false} />, name: e.name, found: true,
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
        kind: 'omen', id: String(o.level), art: <OmenArt omen={o} />, name: o.name, found, covered: isCovered(profile, 'omen', String(o.level)),
        tag: `Omen ${ROMAN[o.level]}`, rule: o.rule, condition: omenCondition(o.level),
      };
    }),
  };
  const countOf = (pieces: Piece[]) => `${pieces.filter(isOpened).length} of ${pieces.length}`;

  // A shelf appears once there is something of its kind to put on it.
  const tabs = ([
    ['curios', 'Curios', countOf(shelves.curios), true],
    ['decks', 'Decks', countOf(shelves.decks), true],
    ['tables', 'Tables', `${tables.filter((t) => !isCovered(profile, 'table', t.id)).length} of ${TABLES.length}`, true],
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

  const shelfOf = (list: Piece[]) => (
    <ul className="cabinet-grid">
      {list.map((p, i) => <CabinetPiece key={p.id} piece={p} index={i} onUncover={onUncover} />)}
    </ul>
  );

  const contentsOf = (tab: CabinetTab) => (
    <>
      {tab === 'tables' ? (
        <ul className="cabinet-grid table-grid">
          {TABLES.map((t, i) => (
            <CabinetTable
              key={t.id}
              table={t}
              index={i}
              found={tables.includes(t)}
              covered={isCovered(profile, 'table', t.id)}
              selected={activeTable === t.id}
              onUncover={() => onUncover('table', t.id)}
              onUse={() => onTable(t.id)}
            />
          ))}
        </ul>
      ) : tab === 'ledger' ? (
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
        shelfOf(shelves[tab])
      )}

      {tab === 'apothecary' && (
        <>
          <section className="cabinet-shelf" aria-labelledby="shelf-treatments">
            <h2 className="cabinet-shelf-title" id="shelf-treatments">Treatments</h2>
            {shelfOf(TREATMENT_PIECES)}
          </section>
          <section className="cabinet-shelf" aria-labelledby="shelf-pins">
            <h2 className="cabinet-shelf-title" id="shelf-pins">Pins</h2>
            {shelfOf(PIN_PIECES)}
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
      <div className="cabinet">
        <div className="felt-layer" aria-hidden="true">
          <TableSurface id={activeTable} />
        </div>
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
          {tabs.map((t) => t.id).filter((id) => id === tab || leaving.includes(id)).map((id) => (
            <div
              key={id}
              id={`cab-panel-${id}`}
              className="cabinet-body"
              role="tabpanel"
              aria-labelledby={`cab-tab-${id}`}
              data-shelf={id}
              data-filling={filling === id || undefined}
              inert={id !== tab}
            >
              {contentsOf(id)}
            </div>
          ))}
        </div>
      </div>
    </dialog>
  );
}
