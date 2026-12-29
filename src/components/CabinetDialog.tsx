import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from 'react';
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
  REAGENT_CONDITIONS,
  Profile,
  type RunRecord,
  type Unlock,
} from '../game/progress';
import { REAGENT_LIST } from '../game/reagents';
import { actName, OMENS, ROMAN, TIER_NAMES } from '../game/rules';
import { TRAIT_LIST } from '../game/traits';
import { PINS, TREATMENTS } from '../game/treatments';
import type { ChallengeId, DeckId, Relic } from '../game/types';
import { type CabinetSection as CabinetTab, FRESH_CABINET_TAB, cabinetInitialTab, tableArt, cabinetTabAssets, ensureImages, whenReady } from '../preload';
import { DialogHeader, DialogTabs } from './DialogParts';
import { CurioArt } from './CurioArt';
import { ElementSvg } from './FantasyArt';
import { OmenArt } from './OmenArt';
import { ReagentArt } from './ReagentArt';
import { RichEffectText } from './RichEffectText';
import { Settle } from './Settle';
import { Tooltip } from './Tooltip';
import { TooltipText } from './TooltipText';
import { useModalDialog } from './useModalDialog';
import './menu.css';

interface CabinetDialogProps {
  open: boolean;
  onClose: () => void;
  profile: Profile;
  activeTable: string;
  onTable: (id: string) => void;
  /** Unlocked since the player last looked. */
  fresh: Unlock[];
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
  id: string;
  art: ReactNode;
  name: string;
  rarity?: Relic['rarity'];
  /** A quiet tag beside the title (tier or Omen numeral). */
  tag?: string;
  /** How it has done across past runs. */
  about?: string;
  /** What it does, or how to find it. */
  rule: string;
  facts?: ReactNode;
  found: boolean;
  fresh?: boolean;
  /** The highest Omen it has won with, or 0 for a win without one. */
  won?: number;
}

const FreshMark = () => <span className="menu-item-fresh cabinet-fresh" role="img" aria-label="New" />;

/** Progress between runs: shelves of everything found so far, with room for what is still to find. */
export function CabinetDialog({ activeTable, onTable, open, onClose, profile, fresh, dailyUnderWay, onReplayRun }: CabinetDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const [chosenTab, setTab] = useState<CabinetTab>(() => cabinetInitialTab(fresh));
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
    pendingTabRef.current = whenReady(cabinetTabAssets(next), () => {
      pendingTabRef.current = null;
      setTab(next);
    });
  };

  const dialogProps = useModalDialog(dialogRef, open, onClose);
  const replay = (entry: RunRecord) => {
    onClose();
    onReplayRun(entry.deck, entry.omen, entry.seed!, entry.dailyDate, entry.traits, entry.challenge);
  };

  const curioCondition = (id: string) => CURIO_CONDITIONS.find((c) => c.id === id)?.condition ?? '';
  const deckCondition = (id: string) => DECK_CONDITIONS.find((c) => c.id === id)?.condition ?? '';
  const isFresh = (kind: Unlock['kind'], id: string) => fresh.some((u) => u.kind === kind && u.id === id);
  const freshTabs = new Set(fresh.map((u) => FRESH_CABINET_TAB[u.kind]));
  const met = BESTIARY_LIST.filter((e) => profile.enemies?.includes(e.id));
  const tables = TABLES.filter(t => t.earned(profile));
  const surface = tableArt(activeTable);
  const shelves: Record<Exclude<CabinetTab, 'ledger' | 'tables'>, Piece[]> = {
    curios: RELIC_POOL.map((r) => {
      const found = profile.curios.includes(r.id);
      const won = found ? profile.stats.curioBestOmen?.[r.id] : undefined;
      return {
        id: r.id, art: <CurioArt relic={r} />, name: r.name, rarity: r.rarity, found, fresh: isFresh('curio', r.id),
        rule: found ? r.description : curioCondition(r.id), won,
        about: won === undefined ? undefined : won > 0 ? `Won with Omen ${ROMAN[won]}` : 'Won with no Omen',
      };
    }),
    decks: DECKS.map((d) => {
      const found = profile.decks.includes(d.id);
      const wins = profile.stats.deckWins[d.id] ?? 0;
      const bestOmen = profile.stats.deckBestOmen?.[d.id] ?? 0;
      return {
        id: d.id, art: <span className={`deck-back is-${d.id}`} />, name: d.name, found, fresh: isFresh('deck', d.id),
        rule: found ? d.rule : deckCondition(d.id),
        about: !found ? undefined : [
          wins ? `${wins} ${wins === 1 ? 'win' : 'wins'}` : 'Not yet won', bestOmen ? `best with Omen ${ROMAN[bestOmen]}` : '',
        ].filter(Boolean).join(', '),
      };
    }),
    apothecary: REAGENT_LIST.map((r) => {
      const found = profile.reagents.includes(r.id);
      return {
        id: r.id, art: <ReagentArt id={r.id} />, name: r.name, found, fresh: isFresh('reagent', r.id),
        rule: found ? r.rule : REAGENT_CONDITIONS.find((c) => c.id === r.id)?.condition ?? '',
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
        id: String(o.level), art: <OmenArt omen={o} />, name: o.name, found, fresh: isFresh('omen', String(o.level)),
        tag: `Omen ${ROMAN[o.level]}`, rule: found ? o.rule : omenCondition(o.level),
      };
    }),
  };
  const countOf = (pieces: Piece[]) => `${pieces.filter((p) => p.found).length} of ${pieces.length}`;

  // A shelf appears once there is something of its kind to put on it.
  const tabs = ([
    ['curios', 'Curios', countOf(shelves.curios), true],
    ['decks', 'Decks', countOf(shelves.decks), true],
    ['tables', 'Tables', `${tables.length} of ${TABLES.length}`, true],
    ['apothecary', 'Apothecary', countOf(shelves.apothecary), profile.mechanics.includes('apothecary')],
    ['bestiary', 'Bestiary', `${met.length} beaten`, met.length > 0],
    ['omens', 'Omens', `Reached ${ROMAN[profile.omen]}`, profile.omen > 0],
    ['ledger', 'Ledger', `${profile.stats.runs} ${profile.stats.runs === 1 ? 'run' : 'runs'}`, hasFinishedRun(profile)],
  ] as [CabinetTab, string, string, boolean][]).filter(([, , , shown]) => shown).map(([id, label, count]) => ({ id, label, count }));
  // Resetting progress can empty the shelf that was last open.
  const tab = tabs.some((t) => t.id === chosenTab) ? chosenTab : 'curios';

  const pieces = tab === 'tables' || tab === 'ledger' ? [] : shelves[tab];

  useEffect(() => {
    if (open && bodyRef.current) {
      bodyRef.current.scrollTop = 0;
      bodyRef.current.querySelector('.is-fresh')?.scrollIntoView({ block: 'nearest' });
    }
  }, [open, tab]);

  return (
    <dialog
      ref={dialogRef}
      className="guide-dialog is-felt cabinet-dialog"
      aria-labelledby="cabinet-title"
      {...dialogProps}
    >
      <div className="cabinet" data-shelf={tab}>
        <div className="felt-layer" aria-hidden="true">
          {surface && <span className="table-surface" style={{ borderImageSource: `url("${surface}")` }} />}
        </div>
        <Settle host={dialogRef} things=".cabinet-body" />
        <DialogHeader id="cabinet-title" closeLabel="Close cabinet">Cabinet</DialogHeader>

        <DialogTabs
          prefix="cab"
          label="Cabinet sections"
          className="cabinet-tabs"
          tabs={tabs.map((t) => ({
            id: t.id,
            label: (
              <>
                <span className="cabinet-tab-name">{t.label}{freshTabs.has(t.id) && <FreshMark />}</span>
                <span className="cabinet-tab-count">{t.count}</span>
              </>
            ),
          }))}
          active={tab}
          onIntent={(next) => { void ensureImages(cabinetTabAssets(next)); }}
          onSelect={selectTab}
        />

        <div
          ref={bodyRef}
          className="cabinet-body"
          role="tabpanel"
          aria-labelledby={`cab-tab-${tab}`}
          key={tab}
        >
          {tab === 'tables' ? (
            <ul className="cabinet-grid table-grid">
              {TABLES.map(t => {
                const found = tables.includes(t);
                const selected = activeTable === t.id;
                const art = tableArt(t.id);
                return (
                  <li key={t.id} className={`cabinet-item${found ? '' : ' is-locked'}`}>
                    <button
                      type="button"
                      className="cabinet-curio"
                      disabled={!found}
                      aria-pressed={selected}
                      onClick={() => { sfx.uiClick(); onTable(t.id); }}
                    >
                      <span className="table-sample">
                        {art ? <img src={art} alt="" draggable={false} /> : <span className="felt-layer" />}
                      </span>
                      <span className="cabinet-item-name">{t.name}</span>
                      <span className="cabinet-item-note">{selected ? 'In use' : found ? 'Use table' : t.condition}</span>
                      {isFresh('table', t.id) && <FreshMark />}
                    </button>
                  </li>
                );
              })}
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
            <ul className="cabinet-grid">
              {pieces.map((p, i) => (
                <li key={p.id} className={`cabinet-item ${p.found ? '' : 'is-locked'} ${p.fresh ? 'is-fresh' : ''}`} style={{ '--i': Math.min(i, 34) } as CSSProperties}>
                  <Tooltip
                    triggerMode="inspect"
                    preferred="top"
                    content={
                      <TooltipText
                        title={p.name}
                        rarity={p.found ? p.rarity : undefined}
                        tag={!p.found ? 'Not yet found' : p.tag}
                        rule={p.rule || undefined}
                      >
                        {p.found && p.about && <p className="cabinet-tip-about">{p.about}</p>}
                        {p.facts}
                      </TooltipText>
                    }
                  >
                    <button
                      type="button"
                      className="cabinet-curio"
                      aria-label={p.found ? `${p.name}${p.fresh ? ', new' : ''}${p.won === undefined ? '' : `, ${p.about}`}` : `${p.name}, not yet found. ${p.rule}`}
                    >
                      <span className={`cabinet-curio-art ${p.found ? '' : 'is-uncollected'}`} aria-hidden="true">
                        {p.art}
                        {p.won !== undefined && <span className={`cabinet-seal ${p.won > 0 ? '' : 'is-plain'}`}>{p.won > 0 ? ROMAN[p.won] : ''}</span>}
                      </span>
                      <span className="cabinet-tile-label" aria-hidden="true">{p.name}</span>
                      {p.fresh && <FreshMark />}
                    </button>
                  </Tooltip>
                </li>
              ))}
            </ul>
          )}

          {tab === 'apothecary' && (
              <details className="cabinet-shelf cabinet-reference">
                <summary className="cabinet-shelf-title" onClick={() => sfx.uiTab()}>Treatments and Pins</summary>
                <dl className="cabinet-glossary">
                  {[...Object.values(TREATMENTS), ...Object.values(PINS)].map((item) => (
                    <div key={item.id} className="cabinet-glossary-row">
                      <dt className="cabinet-item-name">{item.name}</dt>
                      <dd className="cabinet-item-note"><RichEffectText text={item.rule} /></dd>
                    </div>
                  ))}
                </dl>
              </details>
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
        </div>
      </div>
    </dialog>
  );
}
