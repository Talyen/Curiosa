import { closeLook } from '../cabinetArt';
import { fitPieces } from '../pieceFit';
import { whenReady } from '../preload';
import { Check } from 'lucide-react';
import { type AnimationEvent, type CSSProperties, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { sfx } from '../audio';
import { copyText } from '../clipboard';
import { haptic } from '../haptics';
import { takeKept } from '../flight';
import { GLIDE, prefersReducedMotion, released } from '../motion';
import { POKER_HAND_DEFS } from '../game/pokerEngine';
import { CHALLENGE_BY_ID } from '../game/challenges';
import { DECK_BY_ID } from '../game/decks';
import { dailyOn, dailyStreak, type Profile, type Unlock, unlockNote } from '../game/progress';
import { actName, ROMAN } from '../game/rules';
import { formatRunSummary, type RunState } from '../game/run';
import { curioName, curioRule, curioTitle } from '../game/finishes';
import { stageMarks } from '../game/threats';
import type { Enemy, Relic } from '../game/types';
import { CabinetCloseup } from './CabinetCloseup';
import { CabinetPiece, type Piece } from './CabinetPiece';
import { unlockedPiece } from './cabinetPieces';
import { CardFace } from './CardFace';
import { CurioArt } from './CurioArt';
import { elementVars } from './PlayingCard';
import { Settle } from './Settle';
import { Tooltip } from './Tooltip';
import { TooltipText } from './TooltipText';
import { RichEffectText } from './RichEffectText';

/** When the first thing earned lands, once the heading and the hand are down, and the gap to the next. */
const EARNED_AT = { won: 1750, lost: 1200 };
const EARNED_GAP = 170;
/** How far into its fall something earned touches down, and how far into its way back a card of the last hand does. */
const EARNED_LANDS = 150;
const CARD_LANDS = 430;
/** A long list doesn't keep anyone waiting. */
const EARNED_ALL = 1500;
const UNLOCK_ORDER: Unlock['kind'][] = ['mechanic', 'omen', 'deck', 'curio', 'reagent', 'table'];

/** A new system has no picture. It changes the next run, so it says what it brings. */
function NewSystem({ unlock, at }: { unlock: Unlock; at: number }) {
  const note = unlockNote(unlock);
  return (
    <div className="end-unlock-row is-landing" style={{ '--at': `${at}ms` } as CSSProperties}>
      <span className="end-unlock-name">{unlock.name}</span>
      {note && <span className="end-unlock-note"><RichEffectText text={note} /></span>}
    </div>
  );
}

/** Everything the run found, dealt out in the open. A press holds one up close, as in the Collection. */
function Earned({ unlocks, profile, at, gap }: { unlocks: Unlock[]; profile: Profile; at: number; gap: number }) {
  const area = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState({ width: 0, height: 0, rem: 16, small: 14 });
  const [held, setHeld] = useState<{ at: number; open: boolean } | null>(null);
  useLayoutEffect(() => {
    const el = area.current;
    if (!el) return;
    const measure = () => {
      const root = getComputedStyle(document.documentElement);
      const rem = parseFloat(root.fontSize);
      setRoom({ width: el.clientWidth, height: el.clientHeight, rem, small: parseFloat(root.getPropertyValue('--text-xs')) * rem });
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const pieces = unlocks.map((u): Piece | undefined => {
    const piece = unlockedPiece(u, profile);
    const note = unlockNote(u);
    return piece && { ...piece, facts: note && <p className="end-deed"><Check aria-label="Done:" /><span><RichEffectText text={note} /></span></p> };
  }).filter((p) => p !== undefined);
  // Every find is one size of card here, whatever it is on its own shelf.
  const groups = [{ count: pieces.length, shape: 3 / 4 }];
  const { rem, small } = room;
  // A name takes up to three lines beneath its picture, and Larger Text makes them taller.
  const label = 0.4 * rem + 3 * 1.18 * small;
  const spare = { width: room.width, height: room.height, gap: 0.7 * rem, rowGap: 0.6 * rem, most: 8.5 * rem };
  const named = fitPieces(groups, { ...spare, label, least: 5.3 * rem });
  const fit = named.fits ? named : fitPieces(groups, { ...spare, gap: 0.45 * rem, rowGap: 0.45 * rem, label: 0, least: 2.75 * rem });
  return (
    <div ref={area} className="end-earned" data-named={named.fits || undefined} data-more={!fit.fits || undefined} style={{ '--piece': `${fit.piece}px`, '--piece-gap': `${named.fits ? 0.7 * rem : 0.45 * rem}px` } as CSSProperties}>
      <ul className="end-earned-row" style={{ maxWidth: `calc(${fit.columns} * (var(--piece) + var(--piece-gap)))` }}>
        {pieces.map((p, i) => (
          <CabinetPiece
            key={p.id}
            piece={{ ...p, shape: 3 / 4 }}
            index={i}
            at={at + i * gap}
            held={held?.at === i}
            onHold={() => { void whenReady(closeLook(p.layers), () => setHeld({ at: i, open: true })); }}
          />
        ))}
      </ul>
      <CabinetCloseup
        open={Boolean(held?.open)}
        list={held ? pieces : []}
        at={held?.at ?? 0}
        placeOf={(id) => area.current?.querySelector<HTMLElement>(`[data-piece="${id}"] .cabinet-curio-art`)}
        onAt={(next) => setHeld((h) => h && { ...h, at: next })}
        onClose={() => setHeld((h) => h && { ...h, open: false })}
        onBack={() => setHeld((h) => (h?.open ? h : null))}
      />
    </div>
  );
}

/** The Curios keep the sides they had in the fight, in the order they triggered. */
function Carried({ relics, side }: { relics: Relic[]; side: 'left' | 'right' }) {
  return (
    <div className={`end-curios is-${side}`}>
      {relics.map((relic) => (
        <Tooltip
          key={relic.id}
          triggerMode="inspect"
          preferred="bottom"
          content={<TooltipText title={curioTitle(relic)} rule={curioRule(relic)} />}
        >
          <button type="button" className="end-build-curio" data-keep={`curio-${relic.id}`} aria-label={curioName(relic)}><CurioArt relic={relic} /></button>
        </Tooltip>
      ))}
    </div>
  );
}

/** The one that won still stands where it stood, with the health it had left. */
function Foe({ enemy, hp }: { enemy: Enemy; hp: number }) {
  const card = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const from = takeKept('last-foe');
    const el = card.current;
    const to = el?.getBoundingClientRect();
    if (!from || !el || !to?.width || prefersReducedMotion()) return;
    const move = released(el.animate(
      [
        { transform: `translate(${from.left + from.width / 2 - to.left - to.width / 2}px, ${from.top + from.height / 2 - to.top - to.height / 2}px) scale(${from.width / to.width})` },
        { transform: 'none' },
      ],
      { duration: 620, easing: GLIDE }
    ));
    return () => move.cancel();
  }, []);
  return (
    <section className={`enemy-card-stage end-foe ${enemy.isBoss ? 'is-boss' : ''}`} aria-hidden="true">
      <div ref={card} className="monster-card">
        <span className="monster-face is-front">
          <span className="monster-art-window">
            <span className="monster-lean" style={{ '--menace': 1 } as CSSProperties}>
              <img className="monster-full-art" src={enemy.art} alt="" decoding="sync" draggable={false} />
            </span>
          </span>
          <span className="monster-embedded-hp">
            <span className="hud-hp-fill" style={{ '--left': Math.min(1, hp / enemy.maxHp) } as CSSProperties} />
            {stageMarks(enemy).map((mark) => (
              <span key={mark} className={`hp-notch ${hp <= mark ? 'is-broken' : ''}`} style={{ left: `${(mark / enemy.maxHp) * 100}%` }} />
            ))}
          </span>
        </span>
      </div>
    </section>
  );
}

/** Everyone the run met, act by act, up to where it ended. Places never reached stay empty. */
function Road({ run, enemy, won }: { run: RunState; enemy: Enemy; won: boolean }) {
  // Endless goes on for as long as the player does, so only its latest acts are laid out.
  const acts = [...new Set(run.encounters.map((e) => e.act))].filter((act) => act <= Math.max(3, enemy.act)).slice(-3);
  const beaten = run.encounters.slice(0, run.encounterIndex + (won ? 1 : 0));
  return (
    <div className="end-road" role="img" aria-label={beaten.length ? `Beaten: ${beaten.map((e) => e.name).join(', ')}` : 'No one beaten'}>
      {acts.map((act) => (
        <span key={act} className="end-road-act">
          {run.encounters.map((foe, i) => foe.act === act && (
            <span
              key={i}
              className={`end-road-seat ${foe.isBoss ? 'is-boss' : ''} ${i < beaten.length ? '' : i === run.encounterIndex ? 'is-last' : 'is-empty'}`}
            >
              {i <= run.encounterIndex && <img src={foe.art} alt="" decoding="sync" draggable={false} />}
            </span>
          ))}
        </span>
      ))}
    </div>
  );
}

interface EndScreenProps {
  run: RunState;
  profile: Profile;
  enemy: Enemy;
  enemyHp: number;
  onMenu: () => void;
  onEndless: () => void;
  onReplay: () => void;
  onNewRun: () => void;
  /** Out of sight, to prepare the effects. Nothing is heard. */
  rehearsing?: boolean;
}

/**
 * How a run ended, on the table where it ended. A win lays the winning hand in the place the last boss left. A loss
 * leaves the opponent standing there, with the last hand before it. What the run found is dealt out beneath.
 */
export function EndScreen({ run, profile, enemy, enemyHp, onMenu, onEndless, onReplay, onNewRun, rehearsing = false }: EndScreenProps) {
  const [copied, setCopied] = useState(false);
  const won = run.phase === 'victory';
  const hand = won ? run.winningHand : run.losingHand;
  const healthLeft = Math.ceil(enemyHp).toLocaleString();

  // The first Omen speaks for Omens as a whole.
  const unlocks = run.unlocks.filter((u) => u.id !== 'omens').sort((a, b) => UNLOCK_ORDER.indexOf(a.kind) - UNLOCK_ORDER.indexOf(b.kind));
  const systems = unlocks.filter((u) => u.kind === 'mechanic');
  const finds = unlocks.filter((u) => u.kind !== 'mechanic');
  const earnedGap = Math.min(EARNED_GAP, EARNED_ALL / Math.max(1, unlocks.length));

  // A Daily Deal is the same all day, so another try is measured against the ones before it.
  const daily = run.dailyDate ? dailyOn(profile, run.dailyDate) : undefined;
  const days = won && run.dailyDate ? dailyStreak(profile, run.dailyDate) : 0;
  const best = Math.max(enemy.act, (profile.stats.bestAct ?? 1) - 1);
  const record = daily && daily.tries > 1
    ? `Best of ${daily.tries} tries: ${daily.won ? 'cleared' : `${actName(daily.act - 1)}, ${daily.bestDamage.toLocaleString()} in one hand`}`
    : !won && run.endless && best > enemy.act ? `Your furthest is ${actName(best)}` : null;
  const spare = run.discardsLeft;

  const earnedAt = won ? EARNED_AT.won : EARNED_AT.lost;
  // Each thing is heard as it lands. The sound follows the element's own animation, so a slow first frame can't part them.
  const screen = useRef<HTMLElement>(null);
  const heard = useRef(new Set<EventTarget>());
  const cardsDown = useRef(0);
  const earnedDown = useRef(0);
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
    if (event.animationName === 'handReturn') {
      heard.current.add(el);
      const card = cardsDown.current++;
      later(() => sfx.trophyCard(card), CARD_LANDS);
    } else if (event.animationName === 'earnedRise') {
      heard.current.add(el);
      const row = earnedDown.current++;
      later(() => {
        sfx.unlock(row);
        haptic.tap();
      }, EARNED_LANDS);
    }
  };
  // With motion reduced everything is there at once, so it is heard once.
  const earned = run.unlocks.length > 0;
  useEffect(() => {
    if (rehearsing || !earned || !prefersReducedMotion()) return;
    const timer = window.setTimeout(() => {
      sfx.unlock(0);
      haptic.tap();
    }, EARNED_AT.lost);
    return () => window.clearTimeout(timer);
  }, [earned, rehearsing]);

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

  const half = Math.ceil(run.relics.length / 2);
  const cards = hand && (
    <div className="end-hand" role="img" aria-label={`${won ? 'Winning' : 'Last'} hand: ${POKER_HAND_DEFS[hand.kind].name}, ${hand.damage.toLocaleString()} damage`}>
      {hand.cards.map((card, i) => (
        <span
          key={i}
          className="p-card"
          style={{ ...elementVars(card), '--seat': i - (hand.cards.length - 1) / 2 } as CSSProperties}
        >
          <CardFace card={card} preview />
        </span>
      ))}
    </div>
  );

  return (
    <section
      ref={screen}
      className={`end-overlay ${won ? 'is-victory' : 'is-defeat'}`}
      style={{ '--half': Math.max(1, half) } as CSSProperties}
      aria-labelledby="end-title"
      onAnimationStart={hearLanding}
    >
      <Settle host={screen} things=".end-stage, .end-heading, .end-defeat-hand, .end-road, .end-found" />
      {won && <span className="end-dawn" aria-hidden="true" />}
      <div className="end-body">
            <div className="end-stage" role="group" aria-label="The last hand and the Curios carried">
              {run.relics.length > 0 && <Carried relics={run.relics.slice(0, half)} side="left" />}
              {won ? cards : <Foe enemy={enemy} hp={enemyHp} />}
              {run.relics.length > 0 && <Carried relics={run.relics.slice(half)} side="right" />}
            </div>
            <div className="end-heading">
              <h1 className="end-title" id="end-title">
                {won ? 'Victory' : run.endless ? `Fell in ${actName(enemy.act)}` : 'Defeated'}
              </h1>
              {won && hand && (
                <p className="end-winning-hand">
                  <RichEffectText text={POKER_HAND_DEFS[hand.kind].name} /> <span className="end-winning-damage">{hand.damage.toLocaleString()}</span>
                </p>
              )}
              <p className="end-line">
                {won
                  ? `${run.challenge ? CHALLENGE_BY_ID[run.challenge].name : DECK_BY_ID[run.deck].name}${run.omen > 0 ? `, Omen ${ROMAN[run.omen]}` : ''}${days > 1 ? `. ${days} days running` : ''}`
                  // A loss with discards in hand is worth seeing: they were the way out.
                  : `${enemy.name} survived with ${healthLeft} health${spare > 0 ? `, ${spare} ${spare === 1 ? 'discard' : 'discards'} unused` : ''}`}
              </p>
              {record && <p className="end-line">{record}</p>}
            </div>
            {!won && cards && <div className="end-defeat-hand">{cards}</div>}
            <Road run={run} enemy={enemy} won={won} />
        {unlocks.length > 0 && (
          <div className={`end-found ${finds.length ? 'has-finds' : ''}`} >
            {systems.map((u, i) => <NewSystem key={u.id} unlock={u} at={earnedAt + i * earnedGap} />)}
            {finds.length > 0 && <span className="end-unlocks-label">Added to your collection</span>}
            {finds.length > 0 && <Earned unlocks={finds} profile={profile} at={earnedAt + systems.length * earnedGap} gap={earnedGap} />}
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
          {!won && run.dailyDate && run.seed && <button type="button" className="text-link" onClick={act(onReplay)}>Replay this deal</button>}
          {(won || run.dailyDate) && (
            <button type="button" className="text-link" onClick={copy} aria-live="polite"><span key={String(copied)} className="end-swap">{copied ? 'Copied' : 'Copy result'}</span></button>
          )}
          <button type="button" className="text-link" onClick={act(onMenu)}>Menu</button>
        </div>
      </div>
    </section>
  );
}
