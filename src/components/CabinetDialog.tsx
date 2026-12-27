import { type CSSProperties, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { arriveOver } from '../flight';
import { RotateCcw } from 'lucide-react';
import { sfx } from '../audio';
import { CHALLENGE_BY_ID } from '../game/challenges';
import { ELEMENTS, RELIC_POOL } from '../game/data';
import { DECK_BY_ID, DECKS } from '../game/decks';
import { ENEMY_POOLS } from '../game/enemies';
import { POKER_HAND_DEFS } from '../game/pokerEngine';
import {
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
import { cabinetAllAssets, cabinetTabAssets, ensureImages, whenReady } from '../preload';
import { DialogHeader, DialogTabs } from './DialogParts';
import { CurioArt } from './CurioArt';
import { ElementSvg } from './FantasyArt';
import { MenuConfirm } from './MenuList';
import { OmenArt } from './OmenArt';
import { ReagentArt } from './ReagentArt';
import { RichEffectText } from './RichEffectText';
import { useModalDialog } from './useModalDialog';
import './menu.css';

type CabinetTab = 'ledger' | 'decks' | 'curios' | 'apothecary' | 'bestiary' | 'omens';

interface CabinetDialogProps {
  open: boolean;
  onClose: () => void;
  profile: Profile;
  /** Unlocked since the player last looked. */
  fresh: Unlock[];
  /** Chooses a Curio to try for, or puts it back. */
  onToggleGoal: (id: string) => void;
  /** A run is in progress, which a replay would replace. */
  hasSavedRun: boolean;
  onReplayRun: (deck: DeckId, omen: number, seed: string, dailyDate?: string, traits?: boolean, challenge?: ChallengeId) => void;
}

const BESTIARY_LIST = [
  ...ENEMY_POOLS.normal.map((e) => ({ ...e, tier: 'normal' as const })),
  ...ENEMY_POOLS.elite.map((e) => ({ ...e, tier: 'elite' as const })),
  ...ENEMY_POOLS.boss.map((e) => ({ ...e, tier: 'boss' as const })),
];

/** The shelf each kind of unlock is put on. */
const FRESH_TAB: Partial<Record<Unlock['kind'], CabinetTab>> = {
  curio: 'curios', deck: 'decks', reagent: 'apothecary', omen: 'omens',
};

/** One thing on a shelf, and what is said about it when it is picked out. */
interface Piece {
  id: string;
  art: ReactNode;
  /** Hidden until it is found. */
  name: string;
  rarity?: Relic['rarity'];
  /** A word on what kind of thing it is, or how it has done. */
  about?: string;
  /** What it does, or how to find it. */
  rule: string;
  facts?: ReactNode;
  found: boolean;
  fresh?: boolean;
  /** The highest Omen it has won with, or 0 for a win without one. */
  won?: number;
  /** A Curio the player can choose to try for. */
  seekable?: boolean;
}

const FreshMark = () => <span className="menu-item-fresh cabinet-fresh" role="img" aria-label="New" />;

/** Progress between runs: shelves of everything found so far, with room for what is still to find. */
export function CabinetDialog({ open, onClose, profile, fresh, onToggleGoal, hasSavedRun, onReplayRun }: CabinetDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const [chosenTab, setTab] = useState<CabinetTab>(() => fresh.map(u => FRESH_TAB[u.kind]).find(Boolean) ?? 'curios');
  const pendingTabRef = useRef<(() => void) | null>(null);

  // Once Cabinet opens, warm the remaining tabs in the background so switching feels instant.
  useEffect(() => {
    if (!open) return;
    void ensureImages(cabinetAllAssets(), 0);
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

  /** The past run whose replay would replace the one in progress, until the player says so. */
  const [replacing, setReplacing] = useState<number | null>(null);

  const dialogProps = useModalDialog(dialogRef, open, onClose, () => setReplacing(null));
  const replay = (entry: RunRecord) => {
    onClose();
    onReplayRun(entry.deck, entry.omen, entry.seed!, entry.dailyDate, entry.traits, entry.challenge);
  };

  const curioCondition = (id: string) => CURIO_CONDITIONS.find((c) => c.id === id)?.condition ?? '';
  const deckCondition = (id: string) => DECK_CONDITIONS.find((c) => c.id === id)?.condition ?? '';
  const isFresh = (kind: Unlock['kind'], id: string) => fresh.some((u) => u.kind === kind && u.id === id);
  const freshTabs = new Set(fresh.map((u) => FRESH_TAB[u.kind]));
  // A goal means little before the player has seen a run through.
  const canChoose = hasFinishedRun(profile);
  const met = BESTIARY_LIST.filter((e) => profile.enemies?.includes(e.id));
  const shelves: Record<Exclude<CabinetTab, 'ledger'>, Piece[]> = {
    curios: RELIC_POOL.map((r) => {
      const found = profile.curios.includes(r.id);
      const won = found ? profile.stats.curioBestOmen?.[r.id] : undefined;
      return {
        id: r.id, art: <CurioArt relic={r} />, name: r.name, rarity: r.rarity, found, fresh: isFresh('curio', r.id),
        rule: found ? r.description : curioCondition(r.id), seekable: !found && canChoose, won,
        about: won === undefined ? undefined : won > 0 ? `Won with Omen ${ROMAN[won]}` : 'Won with no Omen',
      };
    }),
    decks: DECKS.map((d) => {
      const found = profile.decks.includes(d.id);
      const wins = profile.stats.deckWins[d.id] ?? 0;
      const bestOmen = profile.stats.deckBestOmen?.[d.id] ?? 0;
      return {
        id: d.id, art: <span className={`deck-back ${found ? `is-${d.id}` : ''}`} />, name: d.name, found, fresh: isFresh('deck', d.id),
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
      about: TIER_NAMES[e.tier], rule: '',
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
        id: String(o.level), art: found ? <OmenArt omen={o} /> : <span className="omen-art is-unseen" />, name: o.name, found, fresh: isFresh('omen', String(o.level)),
        about: `Omen ${ROMAN[o.level]}`, rule: found ? o.rule : omenCondition(o.level),
      };
    }),
  };
  const countOf = (pieces: Piece[]) => `${pieces.filter((p) => p.found).length} of ${pieces.length}`;

  // A shelf appears once there is something of its kind to put on it.
  const tabs = ([
    ['curios', 'Curios', countOf(shelves.curios), true],
    ['decks', 'Decks', countOf(shelves.decks), true],
    ['apothecary', 'Apothecary', countOf(shelves.apothecary), profile.mechanics.includes('apothecary')],
    ['bestiary', 'Bestiary', `${met.length} beaten`, met.length > 0],
    ['omens', 'Omens', `Reached ${ROMAN[profile.omen]}`, profile.omen > 0],
    ['ledger', 'Ledger', `${profile.stats.runs} ${profile.stats.runs === 1 ? 'run' : 'runs'}`, hasFinishedRun(profile)],
  ] as [CabinetTab, string, string, boolean][]).filter(([, , , shown]) => shown).map(([id, label, count]) => ({ id, label, count }));
  // Resetting progress can empty the shelf that was last open.
  const tab = tabs.some((t) => t.id === chosenTab) ? chosenTab : 'curios';

  /** What the player picked out on this shelf. A phone has room to show it only once they have. */
  const [picked, setPicked] = useState<string | null>(null);
  const pieces = tab === 'ledger' ? [] : shelves[tab];
  const shown = pieces.find((p) => p.id === picked)
    ?? pieces.find((p) => p.fresh) ?? pieces.find((p) => tab === 'curios' && p.id === profile.goal && !p.found) ?? pieces.find((p) => p.found) ?? pieces[0];
  const sought = Boolean(shown && tab === 'curios' && profile.goal === shown.id && !shown.found);

  useEffect(() => {
    setPicked(null);
    if (open && bodyRef.current) {
      bodyRef.current.scrollTop = 0;
      const target = bodyRef.current.querySelector('.is-fresh') ?? bodyRef.current.querySelector('.cabinet-goal-mark');
      target?.scrollIntoView({ block: 'nearest' });
    }
  }, [open, tab]);

  // What is picked out grows from its place on the shelf.
  const pickedFrom = useRef<DOMRect | null>(null);
  useLayoutEffect(() => {
    const from = pickedFrom.current;
    pickedFrom.current = null;
    const room = bodyRef.current?.closest('.cabinet');
    const art = room?.querySelector('.cabinet-held-art');
    // On a phone it rises with its sheet instead.
    if (from && room && art && getComputedStyle(art.closest('.cabinet-held')!).position !== 'absolute') arriveOver(art, from, room, 0.85);
  }, [picked]);

  const putBack = () => {
    if (picked === null) return;
    sfx.goods(false);
    setPicked(null);
  };

  return (
    <dialog
      ref={dialogRef}
      className="guide-dialog is-felt cabinet-dialog"
      aria-labelledby="cabinet-title"
      {...dialogProps}
    >
      <div className="cabinet" data-picked={picked !== null || undefined} data-shelf={tab}>
        <div className="felt-layer" aria-hidden="true" />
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
          onClick={(e) => { if (!(e.target as Element).closest('button, summary')) putBack(); }}
        >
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
                        {POKER_HAND_DEFS[profile.stats.bestHand.kind].name}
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
                <ul className="cabinet-history">
                  {profile.stats.history!.map((entry, idx) => replacing === idx ? (
                    <li key={`${entry.seed ?? idx}-${idx}`} className="cabinet-history-row">
                      <MenuConfirm
                        question="Replace your saved run?"
                        confirm="Replay"
                        onConfirm={() => replay(entry)}
                        onCancel={() => setReplacing(null)}
                      />
                    </li>
                  ) : (
                    <li key={`${entry.seed ?? idx}-${idx}`} className="cabinet-history-row">
                      <span className={`cabinet-history-result ${entry.won ? 'is-win' : 'is-loss'}`}>
                        {entry.won ? (entry.act > 3 ? actName(entry.act - 1) : 'Won') : actName(Math.max(0, entry.act - 1))}
                      </span>
                      <span className="cabinet-item-name">{entry.challenge ? CHALLENGE_BY_ID[entry.challenge].name : DECK_BY_ID[entry.deck].name.replace(' Deck', '')}</span>
                      {entry.omen > 0 && <span className="cabinet-omen-numeral">Omen {ROMAN[entry.omen]}</span>}
                      {entry.dailyDate && <span className="cabinet-history-daily">Daily</span>}
                      {entry.finalHand && <span className="cabinet-history-daily">{entry.won ? 'Won with' : 'Last hand'} {POKER_HAND_DEFS[entry.finalHand].name}</span>}
                      <span className="cabinet-history-meta">
                        {entry.bestDamage > 0 ? `Best ${entry.bestDamage.toLocaleString()}` : ''}
                        {entry.seed && (
                          <button
                            type="button"
                            className="cabinet-history-replay"
                            onClick={() => {
                              sfx.uiClick();
                              if (hasSavedRun) setReplacing(idx);
                              else replay(entry);
                            }}
                            aria-label={`Replay this ${entry.challenge ? CHALLENGE_BY_ID[entry.challenge].name : DECK_BY_ID[entry.deck].name} run`}
                            title={entry.dailyDate ? 'Replay Daily Deal' : 'Replay seed with current unlocks'}
                          >
                            <RotateCcw size={13} />
                          </button>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ) : (
            <ul className="cabinet-grid">
              {pieces.map((p, i) => (
                <li key={p.id} className={`cabinet-item ${p.found ? '' : 'is-locked'} ${p.fresh ? 'is-fresh' : ''}`} style={{ '--i': Math.min(i, 34) } as CSSProperties}>
                  <button
                    type="button"
                    className="cabinet-curio"
                    aria-pressed={shown?.id === p.id}
                    aria-label={p.found ? `${p.name}${p.fresh ? ', new' : ''}${p.won === undefined ? '' : `, ${p.about}`}` : `Not yet found. ${p.rule}`}
                    onClick={(e) => {
                      sfx.goods(true);
                      if (shown?.id !== p.id) pickedFrom.current = e.currentTarget.querySelector('.cabinet-curio-art')!.getBoundingClientRect();
                      setPicked(p.id);
                      const seat = e.currentTarget;
                      // Once a sheet has risen, it stays clear of it.
                      requestAnimationFrame(() => seat.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
                    }}
                  >
                    <span className={`cabinet-curio-art ${p.found ? '' : 'is-silhouette'}`} aria-hidden="true">
                      {p.art}
                      {tab === 'curios' && !p.found && profile.goal === p.id && <span className="cabinet-goal-mark">Your goal</span>}
                    </span>
                    {p.found && <span className="cabinet-tile-label" aria-hidden="true">{p.name}</span>}
                    {p.won !== undefined && <span className={`cabinet-seal ${p.won > 0 ? '' : 'is-plain'}`} aria-hidden="true">{p.won > 0 ? ROMAN[p.won] : ''}</span>}
                    {p.fresh && <FreshMark />}
                  </button>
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
                        <dd className="cabinet-item-note">{t.rule()}</dd>
                      </div>
                    ))}
                  </dl>
                </details>
              )}
            </>
          )}
        </div>

        {/* The same fixed place as in the shop: whatever is picked out is shown here, large. */}
        {shown && (
          <aside className="cabinet-held" aria-live="polite">
            <div className="cabinet-held-piece" key={`${tab}-${shown.id}`}>
              <div className={`cabinet-held-art cabinet-curio-art ${shown.found ? '' : 'is-silhouette'}`} aria-hidden="true">{shown.art}</div>
              <h2 className="shop-detail-name">
                {shown.found ? shown.name : 'Not yet found'}{' '}
                {shown.found && shown.rarity && <span className={`rarity-pill rarity-${shown.rarity}`}>{shown.rarity}</span>}
              </h2>
              {shown.about && <p className="cabinet-held-about">{shown.about}</p>}
              {shown.rule && <p className="cabinet-held-rule"><RichEffectText text={shown.rule} /></p>}
              {shown.facts}
              <div className="shop-actions">
                {shown.seekable && (
                  <button
                    type="button"
                    className={`arcade-btn ${sought ? 'shop-action-btn' : 'is-next'}`}
                    aria-pressed={sought}
                    onClick={() => {
                      sfx.goods(!sought);
                      onToggleGoal(shown.id);
                    }}
                  >
                    {sought ? 'Stop Trying' : 'Try for This'}
                  </button>
                )}
                <button type="button" className="arcade-btn shop-action-btn cabinet-put-back" onClick={putBack}>Put Back</button>
              </div>
              {shown.seekable && <p className="cabinet-held-about">{sought ? 'This is your goal. It stays until you find it.' : 'A goal stays from run to run until you find it.'}</p>}
            </div>
          </aside>
        )}
      </div>
    </dialog>
  );
}
