import { RotateCcw } from 'lucide-react';
import { sfx } from '../audio';
import { CHALLENGE_BY_ID } from '../game/challenges';
import { DECK_BY_ID } from '../game/decks';
import { POKER_HAND_DEFS } from '../game/pokerEngine';
import type { Profile, RunRecord } from '../game/progress';
import { actName, ROMAN } from '../game/rules';
import { TRAIT_LIST } from '../game/traits';
import { RichEffectText } from './RichEffectText';

/** Runs, bests and the last runs played. */
export function LedgerPage({ profile, dailyUnderWay, replay }: { profile: Profile; dailyUnderWay: boolean; replay: (entry: RunRecord) => void }) {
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
