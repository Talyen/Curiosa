import { useRef } from 'react';
import { X } from 'lucide-react';
import { RELIC_POOL } from '../game/data';
import { DECKS } from '../game/decks';
import {
  CURIO_CONDITIONS,
  DECK_CONDITIONS,
  MECHANIC_CONDITIONS,
  omenCondition,
  REAGENT_CONDITIONS,
  Profile,
} from '../game/progress';
import { REAGENT_LIST } from '../game/reagents';
import { OMENS, ROMAN } from '../game/rules';
import { CurioArt } from './CurioArt';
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

/** Progress between runs: every deck, Curio and Omen found, and what the rest ask of you. */
export function CabinetDialog({ open, onClose, profile }: CabinetDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const dialogProps = useModalDialog(dialogRef, open, onClose);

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

        <div className="guide-body">
          <section className="cabinet-shelf" aria-labelledby="shelf-decks">
            <h2 className="cabinet-shelf-title" id="shelf-decks">
              Decks <span className="cabinet-count">{profile.decks.length} of {DECKS.length}</span>
            </h2>
            <ul className="cabinet-grid is-decks">
              {DECKS.map((d) => {
                const open = profile.decks.includes(d.id);
                return (
                  <li key={d.id} className={`cabinet-item ${open ? '' : 'is-locked'}`}>
                    <span className={`deck-back is-${d.id} is-small`} aria-hidden="true" />
                    <span className="cabinet-item-name">{d.name}</span>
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
