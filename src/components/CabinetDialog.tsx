import { useEffect, useRef, useState } from 'react';
import { Check, Copy, X } from 'lucide-react';
import { ELEMENTS, RELIC_POOL } from '../game/data';
import { DECK_BY_ID, DECKS } from '../game/decks';
import { ENEMY_POOLS } from '../game/enemies';
import { POKER_HAND_DEFS } from '../game/pokerEngine';
import {
  CURIO_CONDITIONS,
  DECK_CONDITIONS,
  MECHANIC_CONDITIONS,
  omenCondition,
  REAGENT_CONDITIONS,
  Profile,
} from '../game/progress';
import { REAGENT_LIST } from '../game/reagents';
import { actName, OMENS, ROMAN, TIER_NAMES } from '../game/rules';
import { CurioArt } from './CurioArt';
import { ElementSvg } from './FantasyArt';
import { OmenArt } from './OmenArt';
import { ReagentArt } from './ReagentArt';
import { RichEffectText } from './RichEffectText';
import { Tooltip } from './Tooltip';
import { useModalDialog } from './useModalDialog';
import './menu.css';

interface CabinetDialogProps {
  open: boolean;
  onClose: () => void;
  profile: Profile;
}

const BESTIARY_LIST = [
  ...ENEMY_POOLS.normal.map((e) => ({ ...e, tier: 'normal' as const })),
  ...ENEMY_POOLS.elite.map((e) => ({ ...e, tier: 'elite' as const })),
  ...ENEMY_POOLS.boss.map((e) => ({ ...e, tier: 'boss' as const })),
];

/** Progress between runs: every deck, Curio and Omen found, and what the rest ask of you. */
export function CabinetDialog({ open, onClose, profile }: CabinetDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const [copiedSeed, setCopiedSeed] = useState<string | null>(null);
  useEffect(() => {
    if (open && bodyRef.current) bodyRef.current.scrollTop = 0;
  }, [open]);
  const dialogProps = useModalDialog(dialogRef, open, () => {
    setCopiedSeed(null);
    onClose();
  });

  const handleCopySeed = (seed: string) => {
    navigator.clipboard?.writeText(seed).catch(() => {});
    setCopiedSeed(seed);
    window.setTimeout(() => setCopiedSeed((prev) => (prev === seed ? null : prev)), 1500);
  };

  const curioCondition = (id: string) => CURIO_CONDITIONS.find((c) => c.id === id)?.condition ?? '';
  const deckCondition = (id: string) => DECK_CONDITIONS.find((c) => c.id === id)?.condition ?? '';
  const lockedMechanics = MECHANIC_CONDITIONS.filter(
    (m) => !profile.mechanics.includes(m.id as Profile['mechanics'][number])
  );

  return (
    <dialog
      ref={dialogRef}
      className="guide-dialog cabinet-dialog"
      aria-labelledby="cabinet-title"
      {...dialogProps}
    >
      <div className="guide-dialog-inner">
        <div className="guide-header">
          <h1 id="cabinet-title" className="guide-title">Cabinet</h1>
          <form method="dialog">
            <button type="submit" className="icon-close-btn" aria-label="Close cabinet" autoFocus>
              <X size={18} />
            </button>
          </form>
        </div>

        <div ref={bodyRef} className="guide-body">
          {(profile.stats.runs > 0 || (profile.stats.history?.length ?? 0) > 0) && (
            <section className="cabinet-shelf" aria-labelledby="shelf-ledger">
              <h2 className="cabinet-shelf-title" id="shelf-ledger">
                Ledger <span className="cabinet-count">{profile.stats.wins} / {profile.stats.runs} won</span>
              </h2>
              <dl className="cabinet-ledger-stats">
                {profile.stats.bestHand && (
                  <div className="cabinet-stat">
                    <dt className="cabinet-stat-label">Best Hand</dt>
                    <dd className="cabinet-stat-value">
                      {profile.stats.bestHand.damage}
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
                  {profile.stats.history!.slice(0, 10).map((entry, idx) => (
                    <li key={`${entry.seed ?? idx}-${idx}`} className="cabinet-history-row">
                      <span className={`cabinet-history-result ${entry.won ? 'is-win' : 'is-loss'}`}>
                        {entry.won ? (entry.act > 3 ? actName(entry.act - 1) : 'Won') : actName(Math.max(0, entry.act - 1))}
                      </span>
                      <span className="cabinet-item-name">{DECK_BY_ID[entry.deck].name.replace(' Deck', '')}</span>
                      {entry.omen > 0 && <span className="cabinet-omen-numeral">Omen {ROMAN[entry.omen]}</span>}
                      {entry.dailyDate && <span className="cabinet-history-daily">Daily</span>}
                      <span className="cabinet-history-meta">
                        {entry.bestDamage > 0 ? `Best ${entry.bestDamage}` : ''}
                        {entry.seed && (
                          <button
                            type="button"
                            className="cabinet-history-seed"
                            onClick={() => handleCopySeed(entry.seed!)}
                            aria-label={copiedSeed === entry.seed ? 'Seed copied' : `Copy seed ${entry.seed}`}
                          >
                            <span>{entry.seed}</span>
                            {copiedSeed === entry.seed ? <Check size={11} /> : <Copy size={11} />}
                          </button>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          <section className="cabinet-shelf" aria-labelledby="shelf-decks">
            <h2 className="cabinet-shelf-title" id="shelf-decks">
              Decks <span className="cabinet-count">{profile.decks.length} of {DECKS.length}</span>
            </h2>
            <ul className="cabinet-grid is-decks">
              {DECKS.map((d) => {
                const open = profile.decks.includes(d.id);
                const wins = profile.stats.deckWins[d.id] ?? 0;
                const bestOmen = profile.stats.deckBestOmen?.[d.id];
                const hasClear = wins > 0 || bestOmen !== undefined;
                return (
                  <li key={d.id} className={`cabinet-item ${open ? '' : 'is-locked'}`}>
                    <span className={`deck-back is-${d.id} is-small`} aria-hidden="true" />
                    <span className="cabinet-deck-head">
                      <span className="cabinet-item-name">{d.name}</span>
                      {open && hasClear && (
                        <span
                          className={`cabinet-deck-stamp ${(bestOmen ?? 0) > 0 ? 'is-omen' : ''}`}
                          title={wins > 0 ? `${wins} win${wins === 1 ? '' : 's'}` : undefined}
                        >
                          {(bestOmen ?? 0) > 0 ? `Omen ${ROMAN[bestOmen!]}` : 'Cleared'}
                        </span>
                      )}
                    </span>
                    <span className="cabinet-item-note">{open ? d.rule : deckCondition(d.id)}</span>
                  </li>
                );
              })}
            </ul>
          </section>

          <section className="cabinet-shelf" aria-labelledby="shelf-curios">
            <h2 className="cabinet-shelf-title" id="shelf-curios">
              Curios <span className="cabinet-count">{profile.curios.length} of {RELIC_POOL.length}</span>
            </h2>
            <ul className="cabinet-grid is-curios">
              {RELIC_POOL.map((r) => {
                const open = profile.curios.includes(r.id);
                return (
                  <li key={r.id} className={`cabinet-item ${open ? '' : 'is-locked'}`}>
                    {open ? (
                      <Tooltip
                        triggerMode="inspect"
                        preferred="top"
                        content={
                          <>
                            <div className="curiosa-tooltip-head">
                              <strong className="curiosa-tooltip-title">{r.name}</strong>
                              <span className={`rarity-pill rarity-${r.rarity}`}>{r.rarity}</span>
                            </div>
                            <p><RichEffectText text={r.description} /></p>
                          </>
                        }
                      >
                        <button
                          type="button"
                          className="cabinet-curio"
                        >
                          <span className="cabinet-curio-art"><CurioArt relic={r} /></span>
                          <span className="cabinet-item-name">{r.name}</span>
                        </button>
                      </Tooltip>
                    ) : (
                      <>
                        <span className="cabinet-curio-art is-silhouette" aria-hidden="true"><CurioArt relic={r} /></span>
                        <span className="cabinet-item-note">{curioCondition(r.id)}</span>
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>

          {profile.mechanics.includes('apothecary') && (
            <section className="cabinet-shelf" aria-labelledby="shelf-reagents">
              <h2 className="cabinet-shelf-title" id="shelf-reagents">
                Reagents <span className="cabinet-count">{profile.reagents.length} of {REAGENT_LIST.length}</span>
              </h2>
              <ul className="cabinet-grid is-curios is-reagents">
                {REAGENT_LIST.map((r) => (
                  <li key={r.id} className={`cabinet-item ${profile.reagents.includes(r.id) ? '' : 'is-locked'}`}>
                    {profile.reagents.includes(r.id) ? (
                      <Tooltip
                        triggerMode="inspect"
                        preferred="top"
                        content={
                          <>
                            <div className="curiosa-tooltip-head">
                              <strong className="curiosa-tooltip-title">{r.name}</strong>
                            </div>
                            <p><RichEffectText text={r.rule} /></p>
                          </>
                        }
                      >
                        <button
                          type="button"
                          className="cabinet-curio"
                        >
                          <span className="cabinet-curio-art"><ReagentArt id={r.id} /></span>
                          <span className="cabinet-item-name">{r.name}</span>
                        </button>
                      </Tooltip>
                    ) : (
                      <>
                        <span className="cabinet-curio-art is-silhouette" aria-hidden="true"><ReagentArt id={r.id} /></span>
                        <span className="cabinet-item-note">{REAGENT_CONDITIONS.find((c) => c.id === r.id)?.condition}</span>
                      </>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="cabinet-shelf" aria-labelledby="shelf-omens">
            <h2 className="cabinet-shelf-title" id="shelf-omens">
              Omens <span className="cabinet-count">{profile.omen} of {OMENS.length}</span>
            </h2>
            <ul className="cabinet-list">
              {OMENS.map((o) => {
                const open = o.level <= profile.omen;
                return (
                  <li key={o.level} className={`cabinet-omen ${open ? '' : 'is-locked'}`}>
                    {open && <OmenArt omen={o} />}
                    <span>
                      <span className="cabinet-omen-numeral">{ROMAN[o.level]}</span>{' '}
                      <span className="cabinet-item-name">{open ? o.name : 'Unknown Omen'}</span>{' '}
                      <span className="cabinet-item-note">{open ? o.rule : omenCondition(o.level)}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>

          <section className="cabinet-shelf" aria-labelledby="shelf-bestiary">
            <h2 className="cabinet-shelf-title" id="shelf-bestiary">
              Bestiary <span className="cabinet-count">{(profile.enemies ?? []).length} of {BESTIARY_LIST.length}</span>
            </h2>
            <ul className="cabinet-grid is-curios is-bestiary">
              {BESTIARY_LIST.map((e) => {
                const known = (profile.enemies ?? []).includes(e.id);
                const weak = ELEMENTS[e.weakness];
                const resist = ELEMENTS[e.resistance];
                return (
                  <li key={e.id} className={`cabinet-item ${known ? '' : 'is-locked'}`}>
                    {known ? (
                      <Tooltip
                        triggerMode="inspect"
                        preferred="top"
                        content={
                          <>
                            <div className="curiosa-tooltip-head">
                              <strong className="curiosa-tooltip-title">{e.name}</strong>
                              <span className="cabinet-tier-pill">{TIER_NAMES[e.tier]}</span>
                            </div>
                            <p className="cabinet-bestiary-affinities">
                              <span className="cabinet-affinity" style={{ color: weak.color }}>
                                <ElementSvg element={e.weakness} size={13} /> Weak to {weak.name}
                              </span>
                              <span className="cabinet-affinity" style={{ color: resist.color }}>
                                <ElementSvg element={e.resistance} size={13} /> Resists {resist.name}
                              </span>
                            </p>
                          </>
                        }
                      >
                        <button type="button" className="cabinet-curio">
                          <span className="cabinet-curio-art">
                            <img className="card-illustration" src={e.art} alt="" draggable={false} loading="lazy" />
                          </span>
                          <span className="cabinet-item-name">{e.name}</span>
                        </button>
                      </Tooltip>
                    ) : (
                      <>
                        <span className="cabinet-curio-art is-silhouette" aria-hidden="true">
                          <img className="card-illustration" src={e.art} alt="" draggable={false} loading="lazy" />
                        </span>
                        <span className="cabinet-item-note">{TIER_NAMES[e.tier]}</span>
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>

          {lockedMechanics.length > 0 && (
            <section className="cabinet-shelf" aria-labelledby="shelf-systems">
              <h2 className="cabinet-shelf-title" id="shelf-systems">Still to come</h2>
              <ul className="cabinet-list">
                {lockedMechanics.map((m) => (
                  <li key={m.id} className="cabinet-omen is-locked">
                    <span>
                      <span className="cabinet-item-name">{m.name}</span>{' '}
                      <span className="cabinet-item-note">{m.condition}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </dialog>
  );
}
