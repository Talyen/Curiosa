import { useState } from 'react';
import victoryArt from '../assets/endings/victory.webp';
import defeatArt from '../assets/endings/defeat.webp';
import { sfx } from '../audio';
import { RELIC_POOL } from '../game/data';
import { POKER_HAND_DEFS } from '../game/pokerEngine';
import { DECK_BY_ID } from '../game/decks';
import type { Unlock } from '../game/progress';
import { REAGENTS, type ReagentId } from '../game/reagents';
import { actName, OMENS, ROMAN } from '../game/rules';
import { formatRunSummary, type RunState } from '../game/run';
import type { DeckId, Enemy } from '../game/types';
import { CardFace } from './CardFace';
import { CurioArt } from './CurioArt';
import { OmenArt } from './OmenArt';
import { elementVars } from './PlayingCard';
import { ReagentArt } from './ReagentArt';
import { RichEffectText } from './RichEffectText';
import { Tooltip } from './Tooltip';

/** A first win can add two dozen things. What changes the next run comes first, and the rest folds away. */
const UNLOCKS_SHOWN = 6;
const UNLOCK_ORDER: Unlock['kind'][] = ['mechanic', 'omen', 'deck', 'curio', 'reagent'];

function renderUnlockBadge(u: Unlock) {
  if (u.kind === 'curio') {
    const relic = RELIC_POOL.find((r) => r.id === u.id);
    if (relic) {
      return (
        <Tooltip
          key={`${u.kind}-${u.id}`}
          triggerMode="inspect"
          preferred="top"
          content={
            <>
              <div className="curiosa-tooltip-head">
                <strong className="curiosa-tooltip-title">{relic.name}</strong>
                <span className={`rarity-pill rarity-${relic.rarity}`}>{relic.rarity}</span>
              </div>
              <p><RichEffectText text={relic.description} /></p>
            </>
          }
        >
          <button type="button" className="end-unlock-card is-curio">
            <span className="end-unlock-art"><CurioArt relic={relic} /></span>
            <span className="end-unlock-name">{relic.name}</span>
          </button>
        </Tooltip>
      );
    }
  }
  if (u.kind === 'reagent') {
    const reagent = REAGENTS[u.id as ReagentId];
    if (reagent) {
      return (
        <Tooltip
          key={`${u.kind}-${u.id}`}
          triggerMode="inspect"
          preferred="top"
          content={
            <>
              <div className="curiosa-tooltip-head">
                <strong className="curiosa-tooltip-title">{reagent.name}</strong>
              </div>
              <p><RichEffectText text={reagent.rule} /></p>
            </>
          }
        >
          <button type="button" className="end-unlock-card is-reagent">
            <span className="end-unlock-art"><ReagentArt id={reagent.id} /></span>
            <span className="end-unlock-name">{reagent.name}</span>
          </button>
        </Tooltip>
      );
    }
  }
  if (u.kind === 'deck') {
    const deck = DECK_BY_ID[u.id as DeckId];
    if (deck) {
      return (
        <Tooltip
          key={`${u.kind}-${u.id}`}
          triggerMode="inspect"
          preferred="top"
          content={
            <>
              <div className="curiosa-tooltip-head">
                <strong className="curiosa-tooltip-title">{deck.name}</strong>
              </div>
              <p>{deck.rule}</p>
            </>
          }
        >
          <button type="button" className="end-unlock-card is-deck">
            <span className={`deck-back is-${deck.id} end-unlock-deck-art`} aria-hidden="true" />
            <span className="end-unlock-name">{deck.name}</span>
          </button>
        </Tooltip>
      );
    }
  }
  if (u.kind === 'omen') {
    const level = Number(u.id);
    const omen = OMENS.find((o) => o.level === level);
    if (omen) {
      return (
        <Tooltip
          key={`${u.kind}-${u.id}`}
          triggerMode="inspect"
          preferred="top"
          content={
            <>
              <div className="curiosa-tooltip-head">
                <strong className="curiosa-tooltip-title">Omen {ROMAN[omen.level]}: {omen.name}</strong>
              </div>
              <p>{omen.rule}</p>
            </>
          }
        >
          <button type="button" className="end-unlock-card is-omen">
            <OmenArt omen={omen} />
            <span className="end-unlock-name">{u.name}</span>
          </button>
        </Tooltip>
      );
    }
  }
  return (
    <span key={`${u.kind}-${u.id}`} className={`end-unlock is-${u.kind}`}>
      {u.name}
    </span>
  );
}

interface EndScreenProps {
  run: RunState;
  enemy: Enemy;
  enemyHp: number;
  onMenu: () => void;
  onEndless: () => void;
  onReplay: () => void;
  onNewRun: () => void;
}

/** How a run ended: what happened, how it was played, and what it added to the cabinet. */
export function EndScreen({ run, enemy, enemyHp, onMenu, onEndless, onReplay, onNewRun }: EndScreenProps) {
  const [copied, setCopied] = useState(false);
  const [allUnlocks, setAllUnlocks] = useState(false);
  const unlocks = [...run.unlocks].sort((a, b) => UNLOCK_ORDER.indexOf(a.kind) - UNLOCK_ORDER.indexOf(b.kind));
  // Folding away a single badge would save nothing.
  const folded = !allUnlocks && unlocks.length > UNLOCKS_SHOWN + 1;
  const won = run.phase === 'victory';
  const trophy = won ? run.winningHand : undefined;
  const played = Object.entries(run.runStats.hands ?? {}) as [keyof typeof POKER_HAND_DEFS, number][];
  const favorite = [...played].sort((a, b) => b[1] - a[1])[0];
  const stats: [string, string][] = [
    ...(run.runStats.bestDamage ? [['Best hit', run.runStats.bestDamage.toLocaleString()] as [string, string]] : []),
    // A loss with discards in hand is worth seeing: they were the way out.
    ...(!won && run.discardsLeft > 0 ? [['Unused discards', String(run.discardsLeft)] as [string, string]] : []),
    ...(favorite ? [['Favorite hand', POKER_HAND_DEFS[favorite[0]].name] as [string, string]] : []),
  ];
  const act = (go: () => void) => () => {
    sfx.uiClick();
    go();
  };
  const copy = () => {
    sfx.uiClick();
    navigator.clipboard?.writeText(formatRunSummary(run)).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <section className={`end-overlay ${won ? 'is-victory' : 'is-defeat'}`} aria-labelledby="end-title">
      <div className="end-scene">
        <img className="end-art" src={won ? victoryArt : defeatArt} alt="" draggable={false} />
        {trophy && (
          <div className="end-hand" role="img" aria-label={`Winning hand: ${POKER_HAND_DEFS[trophy.kind].name}, ${trophy.damage.toLocaleString()} damage`}>
            {trophy.cards.map((card, i) => (
              <span
                key={i}
                className="p-card"
                style={{ ...elementVars(card), '--seat': i - (trophy.cards.length - 1) / 2 } as React.CSSProperties}
              >
                <CardFace card={card} preview />
              </span>
            ))}
          </div>
        )}
      </div>
      <div className="end-heading">
        <h1 className="end-title" id="end-title">
          {won ? 'Victory' : run.endless ? `Fell in ${actName(enemy.act)}` : 'Defeated'}
        </h1>
        {trophy && (
          <p className="end-winning-hand">
            {POKER_HAND_DEFS[trophy.kind].name} <span>{trophy.damage.toLocaleString()}</span>
          </p>
        )}
        <p className="end-line">
          {won
            ? `${DECK_BY_ID[run.deck].name}${run.omen > 0 ? `, Omen ${ROMAN[run.omen]}` : ''}`
            : `Out of plays. ${enemy.name} held on with ${Math.min(enemyHp < enemy.maxHp ? 99 : 100, Math.max(1, Math.round((enemyHp / enemy.maxHp) * 100)))}% health left`}
        </p>
      </div>

      {!trophy && stats.length > 0 && (
        <dl className="end-stats">
          {stats.map(([label, value]) => (
            <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
          ))}
        </dl>
      )}

      {run.relics.length > 0 && (
        <div className="end-build-curios" role="group" aria-label="Curios carried">
          {run.relics.map((relic) => (
            <Tooltip
              key={relic.id}
              triggerMode="inspect"
              preferred="top"
              content={
                <>
                  <div className="curiosa-tooltip-head">
                    <strong className="curiosa-tooltip-title">{relic.name}</strong>
                  </div>
                  <p><RichEffectText text={relic.description} /></p>
                </>
              }
            >
              <button type="button" className="end-build-curio" aria-label={relic.name}><CurioArt relic={relic} /></button>
            </Tooltip>
          ))}
        </div>
      )}

      {run.unlocks.length > 0 && (
        <div className="end-unlocks">
          <span className="end-unlocks-label">Added to your cabinet</span>
          <div className="end-unlocks-grid">{(folded ? unlocks.slice(0, UNLOCKS_SHOWN) : unlocks).map(renderUnlockBadge)}</div>
          {folded && (
            <button type="button" className="text-link" onClick={act(() => setAllUnlocks(true))}>
              Show {unlocks.length - UNLOCKS_SHOWN} more
            </button>
          )}
        </div>
      )}

      <div className="end-actions">
        {won && (
          <button type="button" className="arcade-btn is-reroll" onClick={onEndless}>
            Play on to {actName(enemy.act + 1)}
          </button>
        )}
        <button type="button" className="arcade-btn is-next" onClick={act(onNewRun)}>New Run</button>
      </div>
      <div className="end-links">
        {!won && run.seed && <button type="button" className="text-link" onClick={act(onReplay)}>Replay this deal</button>}
        {(won || run.dailyDate) && (
          <button type="button" className="text-link" onClick={copy} aria-live="polite">{copied ? 'Copied' : 'Copy result'}</button>
        )}
        <button type="button" className="text-link" onClick={act(onMenu)}>Menu</button>
      </div>
    </section>
  );
}
