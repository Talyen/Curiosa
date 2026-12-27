import { type AnimationEvent, type CSSProperties, type ReactNode, useEffect, useRef, useState } from 'react';
import victoryArt from '../assets/endings/victory.webp';
import defeatArt from '../assets/endings/defeat.webp';
import { sfx } from '../audio';
import { copyText } from '../clipboard';
import { haptic } from '../haptics';
import { prefersReducedMotion } from '../motion';
import { RELIC_POOL } from '../game/data';
import { POKER_HAND_DEFS } from '../game/pokerEngine';
import { CHALLENGE_BY_ID } from '../game/challenges';
import { DECK_BY_ID } from '../game/decks';
import { dailyOn, dailyStreak, nextGoal, type Profile, type Unlock, unlockNote } from '../game/progress';
import { REAGENTS, type ReagentId } from '../game/reagents';
import { actName, OMENS, ROMAN } from '../game/rules';
import { formatRunSummary, type RunState } from '../game/run';
import { curioRule } from '../game/finishes';
import type { DeckId, Enemy } from '../game/types';
import { CardFace } from './CardFace';
import { CurioArt } from './CurioArt';
import { OmenArt } from './OmenArt';
import { elementVars } from './PlayingCard';
import { ReagentArt } from './ReagentArt';
import { Settle } from './Settle';
import { Tooltip } from './Tooltip';
import { TooltipText } from './TooltipText';

/** A first win can add two dozen things. What changes the next run comes first, and the rest folds away. */
const UNLOCKS_SHOWN = 4;
/** When the first thing lands on its shelf, once the heading and any trophy are down, and the gap to the next. */
const UNLOCKS_AT = { won: 1350, lost: 950 };
const UNLOCK_GAP = 170;
/** How far into its fall a row or a trophy card touches down. */
const ROW_LANDS = 150;
const TROPHY_LANDS = 190;
const UNLOCK_ORDER: Unlock['kind'][] = ['mechanic', 'omen', 'deck', 'curio', 'reagent'];

/** What an unlock looks like, and what it does once the player asks. */
function describe(u: Unlock): { art?: ReactNode; rule?: string } {
  if (u.kind === 'curio') {
    const relic = RELIC_POOL.find((r) => r.id === u.id);
    return relic ? { art: <CurioArt relic={relic} />, rule: relic.description } : {};
  }
  if (u.kind === 'reagent') {
    const reagent = REAGENTS[u.id as ReagentId];
    return reagent ? { art: <ReagentArt id={reagent.id} />, rule: reagent.rule } : {};
  }
  if (u.kind === 'deck') {
    const deck = DECK_BY_ID[u.id as DeckId];
    return deck ? { art: <span className={`deck-back is-${deck.id} end-unlock-deck-art`} aria-hidden="true" />, rule: deck.rule } : {};
  }
  const omen = u.kind === 'omen' && OMENS.find((o) => o.level === Number(u.id));
  return omen ? { art: <OmenArt omen={omen} />, rule: omen.rule } : {};
}

/** `at` is when it lands, in milliseconds. A row unfolded later is part of a deal, so it makes no sound of its own. */
function UnlockRow({ unlock, at, later = false }: { unlock: Unlock; at: number; later?: boolean }) {
  const { art, rule } = describe(unlock);
  const face = (
    <>
      {art && <span className={`end-unlock-art is-${unlock.kind}`}>{art}</span>}
      <span className="end-unlock-words">
        <span className="end-unlock-name">{unlock.name}</span>
        <span className="end-unlock-note">{unlockNote(unlock)}</span>
      </span>
    </>
  );
  const className = `end-unlock-row is-landing ${unlock.sought ? 'is-sought' : ''}`;
  const style = { '--at': `${at}ms` } as CSSProperties;
  const earned = later ? undefined : unlock.sought ? 'sought' : 'found';
  if (!rule) return <div className={className} style={style} data-earned={earned}>{face}</div>;
  return (
    <Tooltip
      triggerMode="inspect"
      preferred="top"
      content={<TooltipText title={unlock.name} rule={rule} />}
    >
      <button type="button" className={className} style={style} data-earned={earned}>{face}</button>
    </Tooltip>
  );
}

interface EndScreenProps {
  run: RunState;
  profile: Profile;
  enemy: Enemy;
  enemyHp: number;
  /** Chooses a Curio to try for, or puts it back. */
  onToggleGoal: (id: string) => void;
  onMenu: () => void;
  onEndless: () => void;
  onReplay: () => void;
  onNewRun: () => void;
  /** Out of sight, to prepare the effects. Nothing is heard. */
  rehearsing?: boolean;
}

/** How a run ended: what happened, how it was played, and what it added to the cabinet. */
export function EndScreen({ run, profile, enemy, enemyHp, onToggleGoal, onMenu, onEndless, onReplay, onNewRun, rehearsing = false }: EndScreenProps) {
  const [copied, setCopied] = useState(false);
  const [allUnlocks, setAllUnlocks] = useState(false);
  // The first Omen speaks for Omens as a whole.
  // A winner has been shopping from the shelves this run opened, so those go last.
  const rank = (u: Unlock) =>
    run.phase === 'victory' && (u.id === 'apothecary' || u.id === 'tomes') ? UNLOCK_ORDER.length : UNLOCK_ORDER.indexOf(u.kind);
  const met = run.unlocks.filter((u) => u.sought);
  const unlocks = run.unlocks.filter((u) => u.id !== 'omens' && !u.sought).sort((a, b) => rank(a) - rank(b));
  // Folding away a single badge would save nothing.
  const folded = !allUnlocks && unlocks.length > UNLOCKS_SHOWN + 1;
  // Something to try for, when the run itself brought nothing back.
  // Held still, so putting a goal back doesn't swap it for another.
  const [candidate] = useState(() => nextGoal(profile));
  const goal = run.unlocks.length ? null : candidate;
  const seeking = goal !== null && profile.goal === goal.id;
  const won = run.phase === 'victory';
  const trophy = won ? run.winningHand : undefined;
  const healthLeft = Math.ceil(enemyHp).toLocaleString();
  // A Daily Deal is the same all day, so another try is measured against the ones before it.
  const daily = run.dailyDate ? dailyOn(profile, run.dailyDate) : undefined;
  const days = won && run.dailyDate ? dailyStreak(profile, run.dailyDate) : 0;
  const played = Object.entries(run.runStats.hands ?? {}) as [keyof typeof POKER_HAND_DEFS, number][];
  const favorite = [...played].sort((a, b) => b[1] - a[1])[0];
  const stats: [string, string][] = [
    ...(run.endless ? [['Furthest act', actName(Math.max(enemy.act, (profile.stats.bestAct ?? 1) - 1))] as [string, string]] : []),
    ...(run.runStats.bestDamage ? [['Best hit', run.runStats.bestDamage.toLocaleString()] as [string, string]] : []),
    ...(run.runStats.totalDamage ? [['Total damage', run.runStats.totalDamage.toLocaleString()] as [string, string]] : []),
    ...(run.runStats.playsMade ? [['Hands played', run.runStats.playsMade.toLocaleString()] as [string, string]] : []),
    ...(run.runStats.goldEarned ? [['Gold earned', `$${run.runStats.goldEarned.toLocaleString()}`] as [string, string]] : []),
    // A loss with discards in hand is worth seeing: they were the way out.
    ...(!won && run.discardsLeft > 0 ? [['Unused discards', String(run.discardsLeft)] as [string, string]] : []),
    ...(!won && run.lastFightHand ? [['Last hand', POKER_HAND_DEFS[run.lastFightHand].name] as [string, string]] : favorite ? [['Favorite hand', POKER_HAND_DEFS[favorite[0]].name] as [string, string]] : []),
    ...(daily && daily.tries > 1 ? [[`Best of ${daily.tries} tries`, daily.won ? 'Cleared' : `${actName(daily.act - 1)}, ${daily.bestDamage.toLocaleString()}`] as [string, string]] : []),
  ];
  const firstAt = won ? UNLOCKS_AT.won : UNLOCKS_AT.lost;
  // Each thing is heard as it lands. The sound follows the element's own animation, so a slow first frame can't part them.
  const screen = useRef<HTMLElement>(null);
  const heard = useRef(new Set<EventTarget>());
  const cardsDown = useRef(0);
  const rowsDown = useRef(0);
  const timers = useRef<number[]>([]);
  const later = (fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timers.current.push(id);
    return id;
  };
  useEffect(() => () => {
    timers.current.forEach((id) => window.clearTimeout(id));
    timers.current = [];
  }, []);
  const hearLanding = (event: AnimationEvent<HTMLElement>) => {
    const el = event.target as HTMLElement;
    if (rehearsing || heard.current.has(el) || prefersReducedMotion()) return;
    if (event.animationName === 'trophyLand') {
      heard.current.add(el);
      const card = cardsDown.current++;
      later(() => sfx.trophyCard(card), TROPHY_LANDS);
    } else if (event.animationName === 'unlockRise' && el.dataset.earned) {
      heard.current.add(el);
      const row = rowsDown.current++;
      later(() => {
        sfx.unlock(row, el.dataset.earned === 'sought');
        haptic.tap();
      }, ROW_LANDS);
    }
  };
  // With motion reduced everything is there at once, so it is heard once.
  const earned = run.unlocks.length > 0;
  const metGoal = met.length > 0;
  useEffect(() => {
    if (rehearsing || !earned || !prefersReducedMotion()) return;
    const timer = window.setTimeout(() => {
      sfx.unlock(0, metGoal);
      haptic.tap();
    }, UNLOCKS_AT.lost);
    return () => window.clearTimeout(timer);
  }, [earned, metGoal, rehearsing]);
  const act = (go: () => void) => () => {
    sfx.uiClick();
    go();
  };
  const copy = async () => {
    sfx.uiClick();
    if (!await copyText(formatRunSummary(run))) return;
    setCopied(true);
    later(() => setCopied(false), 1800);
  };

  return (
    <section ref={screen} className={`end-overlay ${won ? 'is-victory' : 'is-defeat'}`} aria-labelledby="end-title" onAnimationStart={hearLanding}>
      <Settle host={screen} things=".end-main, .end-unlocks, .end-unlocks-label, .end-unlock-row, .end-unlocks > .text-link, .end-actions, .end-links" />
      <img className="end-art" src={won ? victoryArt : defeatArt} alt="" decoding="sync" draggable={false} />
      <div className="end-main">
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
              ? `${run.challenge ? CHALLENGE_BY_ID[run.challenge].name : DECK_BY_ID[run.deck].name}${run.omen > 0 ? `, Omen ${ROMAN[run.omen]}` : ''}${days > 1 ? `. ${days} days running` : ''}`
              : `${enemy.name} survived with ${healthLeft} health`}
          </p>
          {!won && (
            <div className="end-foe-hp" role="img" aria-label={`${enemy.name} had ${healthLeft} health left`}>
              <span style={{ '--left': enemyHp / enemy.maxHp } as CSSProperties} />
            </div>
          )}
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
                content={<TooltipText title={relic.name} rule={curioRule(relic)} />}
              >
                <button type="button" className="end-build-curio" aria-label={relic.name}><CurioArt relic={relic} /></button>
              </Tooltip>
            ))}
          </div>
        )}
      </div>

      <div className="end-earned">
        {met.length > 0 && (
          <div className="end-unlocks">
            <span className="end-unlocks-label">Goal met</span>
            {met.map((u, i) => <UnlockRow key={u.id} unlock={u} at={firstAt + i * UNLOCK_GAP} />)}
          </div>
        )}

        {unlocks.length > 0 && (
          <div className="end-unlocks">
            <span className="end-unlocks-label">Added to your cabinet</span>
            <div className="end-unlocks-grid">{(folded ? unlocks.slice(0, UNLOCKS_SHOWN) : unlocks).map((u, i) => (
              <UnlockRow
                key={`${u.kind}-${u.id}`}
                unlock={u}
                later={allUnlocks && i >= UNLOCKS_SHOWN}
                at={allUnlocks && i >= UNLOCKS_SHOWN ? (i - UNLOCKS_SHOWN) * 45 : firstAt + (met.length + i) * UNLOCK_GAP}
              />
            ))}</div>
            {folded && (
              <button type="button" className="text-link" onClick={() => {
                sfx.cardDeal();
                setAllUnlocks(true);
              }}>
                Show {unlocks.length - UNLOCKS_SHOWN} more
              </button>
            )}
          </div>
        )}

        {goal && (
          <div className="end-unlocks">
            <span className="end-unlocks-label">Still to find</span>
            <button type="button" className="end-unlock-row is-goal" aria-pressed={seeking} onClick={() => {
              sfx.goods(!seeking);
              onToggleGoal(goal.id);
            }}>
              <span className="cabinet-curio-art is-silhouette end-unlock-art is-curio" aria-hidden="true">
                <CurioArt relic={RELIC_POOL.find((r) => r.id === goal.id)!} />
              </span>
              <span className="end-unlock-words">
                <span className="end-unlock-note">{unlockNote(goal)}</span>
                <span className="end-goal-action"><span key={String(seeking)} className="end-swap">{seeking ? 'Your goal' : 'Try for this'}</span></span>
              </span>
            </button>
          </div>
        )}
      </div>

      <div className="end-way">
        <div className="end-actions">
          {won && (
            <button type="button" className="arcade-btn is-reroll" onClick={act(onEndless)}>
              Play on to {actName(enemy.act + 1)}
            </button>
          )}
          <button type="button" className="arcade-btn is-next" onClick={act(onNewRun)}>New Run</button>
        </div>
        <div className="end-links">
          {!won && run.seed && <button type="button" className="text-link" onClick={act(onReplay)}>{run.dailyDate ? 'Replay this deal' : 'Replay seed with current unlocks'}</button>}
          {(won || run.dailyDate) && (
            <button type="button" className="text-link" onClick={copy} aria-live="polite"><span key={String(copied)} className="end-swap">{copied ? 'Copied' : 'Copy result'}</span></button>
          )}
          <button type="button" className="text-link" onClick={act(onMenu)}>Menu</button>
        </div>
      </div>
    </section>
  );
}
