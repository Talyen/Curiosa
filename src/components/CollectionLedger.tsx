import { RotateCcw } from 'lucide-react';
import type { CSSProperties } from 'react';
import { sfx } from '../audio';
import { CHALLENGE_BY_ID } from '../game/challenges';
import { DECK_BY_ID } from '../game/decks';
import { POKER_HAND_DEFS } from '../game/pokerEngine';
import type { Profile, RunRecord } from '../game/progress';
import { actName, ROMAN } from '../game/rules';
import { TRAIT_LIST } from '../game/traits';
import { deckArtOf } from '../preload';
import { RichEffectText } from './RichEffectText';

/** Runs, bests and the last runs played. */
export function LedgerPage({ profile, dailyUnderWay, replay }: { profile: Profile; dailyUnderWay: boolean; replay: (entry: RunRecord) => void }) {
  return (
    <>
      {profile.stats.bestHand && (
        <p className="ledger-best">
          <span className="ledger-best-number">{profile.stats.bestHand.damage.toLocaleString()}</span>
          <span className="ledger-best-hand"><RichEffectText text={POKER_HAND_DEFS[profile.stats.bestHand.kind].name} />, your best hand</span>
        </p>
      )}
      <p className="ledger-tally">
        <span><b>{profile.stats.wins}</b> {profile.stats.wins === 1 ? 'win' : 'wins'} in <b>{profile.stats.runs}</b> {profile.stats.runs === 1 ? 'run' : 'runs'}</span>
        {(profile.stats.bestStreak ?? 0) > 1 && <span><b>{profile.stats.bestStreak}</b> in a row</span>}
      </p>
      {(profile.stats.history?.length ?? 0) > 0 && (
        <>
        {dailyUnderWay && profile.stats.history!.some((e) => e.dailyDate && e.seed) && (
          <p className="setup-replace">Replaying a Daily Deal ends your unfinished one.</p>
        )}
        <ul className="cabinet-history">
          {profile.stats.history!.map((entry, idx) => (
            <li key={`${entry.seed ?? idx}-${idx}`} className="cabinet-history-row" style={{ '--i': idx } as CSSProperties}>
              <span className="ledger-deck" aria-hidden="true"><img src={deckArtOf(entry.deck)} alt="" decoding="sync" draggable={false} /></span>
              <span className="ledger-run">
                <span className={`cabinet-history-result ${entry.won ? 'is-win' : 'is-loss'}`}>
                  {entry.won ? (entry.act > 3 ? `Won, then ${actName(entry.act - 1)}` : 'Won') : `Fell in ${actName(Math.max(0, entry.act - 1))}`}
                </span>
                <span className="ledger-about">
                  <span>{entry.challenge ? CHALLENGE_BY_ID[entry.challenge].name : DECK_BY_ID[entry.deck].name.replace(' Deck', '')}{entry.omen > 0 && `, Omen\u00a0${ROMAN[entry.omen]}`}</span>
                  {entry.dailyDate && <span className="cabinet-history-daily">Daily Deal</span>}
                </span>
              </span>
              <span className="cabinet-history-meta">
                {entry.bestDamage > 0 ? entry.bestDamage.toLocaleString() : ''}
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
                    <RotateCcw size={18} />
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

/** What each trait an opponent can have does. */
export const TraitsPage = () => (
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
