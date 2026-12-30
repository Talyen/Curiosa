import { tableArt } from '../preload';
import { Check } from 'lucide-react';
import { type AnimationEvent, type CSSProperties, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { sfx } from '../audio';
import { copyText } from '../clipboard';
import { haptic } from '../haptics';
import { takeKept } from '../flight';
import { GLIDE, prefersReducedMotion } from '../motion';
import { RELIC_POOL } from '../game/data';
import { POKER_HAND_DEFS } from '../game/pokerEngine';
import { CHALLENGE_BY_ID } from '../game/challenges';
import { DECK_BY_ID } from '../game/decks';
import { dailyOn, dailyStreak, type Profile, type Unlock, unlockNote } from '../game/progress';
import { REAGENTS, type ReagentId } from '../game/reagents';
import { actName, OMENS, ROMAN } from '../game/rules';
import { formatRunSummary, type RunState } from '../game/run';
import { curioName, curioRule, curioTitle } from '../game/finishes';
import { stageMarks } from '../game/threats';
import type { DeckId, Enemy, Relic } from '../game/types';
import { CardFace } from './CardFace';
import { CurioArt } from './CurioArt';
import { OmenArt } from './OmenArt';
import { elementVars } from './PlayingCard';
import { ReagentArt } from './ReagentArt';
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
/** Out of the packet, one after another. A long list doesn't keep anyone waiting. */
const SPREAD_GAP = 55;
const SPREAD_TURNS = 9;
const SPREAD_MS = 420;
const UNLOCK_ORDER: Unlock['kind'][] = ['mechanic', 'omen', 'deck', 'curio', 'reagent', 'table'];

/** What an unlock looks like, and what it does once the player asks. */
function describe(u: Unlock): { art?: ReactNode; rule?: string } {
  if (u.kind === 'table') return { art: <img src={tableArt(u.id)} alt="" />, rule: 'A new table in the Cabinet.' };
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

/** `at` is when it lands, in milliseconds. One that came out of the packet is brought by it. */
function UnlockRow({ unlock, at }: { unlock: Unlock; at?: number }) {
  const { art, rule } = describe(unlock);
  const note = unlockNote(unlock);
  // A deed is worded as something to do, so here it is ticked off. A new system says what it brings instead.
  const isDeed = unlock.kind !== 'mechanic' && !(unlock.kind === 'omen' && unlock.id === '1');
  const face = (
    <>
      {art && <span className={`end-unlock-art is-${unlock.kind}`}>{art}</span>}
      <span className="end-unlock-words">
        <span className="end-unlock-name">{unlock.name}</span>
        {note && (
          <span className={`end-unlock-note ${isDeed ? 'is-done' : ''}`}>
            {isDeed && <Check aria-label="Done:" />}
            <span><RichEffectText text={note} /></span>
          </span>
        )}
      </span>
    </>
  );
  const className = `end-unlock-row ${at === undefined ? '' : 'is-landing'}`;
  const style = at === undefined ? undefined : { '--at': `${at}ms` } as CSSProperties;
  if (!rule) return <div className={className} style={style}>{face}</div>;
  return (
    <Tooltip
      triggerMode="inspect"
      preferred="top"
      content={<TooltipText title={unlock.name} rule={rule} />}
    >
      <button type="button" className={className} style={style}>{face}</button>
    </Tooltip>
  );
}

/** A folded paper packet under a wax seal: what the run found, until someone looks. */
function Packet() {
  return (
    <svg className="end-packet-art" viewBox="0 0 48 60" aria-hidden="true">
      <path className="packet-under" d="M8 7 45 3l3 50-37 4z" />
      <path className="packet-paper" d="M2 5h40v53H2z" />
      <path className="packet-fold" d="M2 58 20 34h4l18 24" />
      <path className="packet-flap" d="M2 5h40L24 33q-2 2-4 0z" />
      <circle className="packet-wax" cx="22" cy="31" r="7.5" />
      <path className="packet-stamp" d="M22 27v8M18 31h8" />
    </svg>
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
    const move = el.animate(
      [
        { transform: `translate(${from.left + from.width / 2 - to.left - to.width / 2}px, ${from.top + from.height / 2 - to.top - to.height / 2}px) scale(${from.width / to.width})` },
        { transform: 'none' },
      ],
      { duration: 620, easing: GLIDE }
    );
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
 * leaves the opponent standing there, with the last hand before it. What the run found waits in a packet.
 */
export function EndScreen({ run, profile, enemy, enemyHp, onMenu, onEndless, onReplay, onNewRun, rehearsing = false }: EndScreenProps) {
  const [copied, setCopied] = useState(false);
  /** Whether the packet has been opened, and once it has been, nothing on the table arrives a second time. */
  const [spread, setSpread] = useState(false);
  const [seen, setSeen] = useState(false);
  const won = run.phase === 'victory';
  const hand = won ? run.winningHand : run.losingHand;
  const healthLeft = Math.ceil(enemyHp).toLocaleString();

  // A winner has been shopping from the shelves this run opened, so those are no news.
  const isNews = (u: Unlock) => u.kind === 'mechanic' && !(won && (u.id === 'apothecary' || u.id === 'tomes'));
  // The first Omen speaks for Omens as a whole.
  const unlocks = run.unlocks.filter((u) => u.id !== 'omens').sort((a, b) => UNLOCK_ORDER.indexOf(a.kind) - UNLOCK_ORDER.indexOf(b.kind));
  // What changes the next run lies face up. The rest is wrapped, unless it is a single thing.
  const news = unlocks.filter(isNews);
  const others = unlocks.filter((u) => !isNews(u));
  const open = others.length === 1 ? [...news, ...others] : news;
  const wrapped = others.length > 1 ? others : [];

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
  const packet = useRef<HTMLButtonElement>(null);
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

  // Everything in the packet leaves from where it lay and is dealt to its place.
  const openedFrom = useRef<DOMRect | null>(null);
  useLayoutEffect(() => {
    const from = openedFrom.current;
    openedFrom.current = null;
    if (!spread || !from || !screen.current || prefersReducedMotion()) return;
    const rows = [...screen.current.querySelectorAll<HTMLElement>('.end-spread .end-unlock-row')].map((el) => ({ el, to: el.getBoundingClientRect() }));
    rows.forEach(({ el, to }, i) => {
      const delay = Math.min(i, SPREAD_TURNS) * SPREAD_GAP;
      el.animate(
        [
          { translate: `${from.left + from.width / 2 - to.left - to.width / 2}px ${from.top + from.height / 2 - to.top - to.height / 2}px`, scale: '0.3', rotate: `${i % 2 ? 9 : -9}deg`, opacity: 0 },
          { opacity: 1, offset: 0.35 },
          { translate: '0 0', scale: '1', rotate: '0deg', opacity: 1 },
        ],
        { duration: SPREAD_MS, delay, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'backwards' }
      );
      if (i < SPREAD_TURNS) later(() => sfx.trophyCard(i), delay + SPREAD_MS * 0.35);
    });
  }, [spread]);

  const act = (go: () => void) => () => {
    sfx.uiClick();
    go();
  };
  const turnPacket = () => {
    if (!spread) openedFrom.current = packet.current?.getBoundingClientRect() ?? null;
    sfx.pageTurn();
    haptic.tap();
    setSeen(true);
    setSpread(!spread);
    requestAnimationFrame(() => packet.current?.focus({ preventScroll: true }));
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
      className={`end-overlay ${won ? 'is-victory' : 'is-defeat'} ${seen ? 'is-seen' : ''}`}
      style={{ '--half': Math.max(1, half) } as CSSProperties}
      aria-labelledby="end-title"
      onAnimationStart={hearLanding}
    >
      <Settle host={screen} things=".end-stage, .end-heading, .end-defeat-hand, .end-road, .end-found, .end-spread" brought=".end-spread" />
      {won && <span className="end-dawn" aria-hidden="true" />}
      <div className="end-body">
        {spread ? (
          <div className="end-spread" role="group" aria-labelledby="end-spread-label">
            <h1 className="sr-only" id="end-title">{won ? 'Victory' : 'Defeated'}</h1>
            <span className="end-unlocks-label" id="end-spread-label">Added to your cabinet</span>
            <div className="end-spread-grid">
              {wrapped.map((u) => <UnlockRow key={`${u.kind}-${u.id}`} unlock={u} />)}
            </div>
          </div>
        ) : (
          <>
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
          </>
        )}
        {(open.length > 0 || wrapped.length > 0) && (
          <div className="end-found">
            {!spread && others.length === 1 && <span className="end-unlocks-label">Added to your cabinet</span>}
            {!spread && open.map((u, i) => <UnlockRow key={`${u.kind}-${u.id}`} unlock={u} at={earnedAt + i * EARNED_GAP} />)}
            {wrapped.length > 0 && (
              <button
                ref={packet}
                type="button"
                className={spread ? 'text-link' : 'end-packet is-landing'}
                style={{ '--at': `${earnedAt + open.length * EARNED_GAP}ms` } as CSSProperties}
                aria-expanded={spread}
                onClick={turnPacket}
              >
                {spread ? 'Back' : <><Packet /><span className="end-packet-name">{wrapped.length} new for your cabinet</span></>}
              </button>
            )}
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
