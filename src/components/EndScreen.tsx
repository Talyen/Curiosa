import { closeLook } from '../cabinetArt';
import { fitPieces } from '../pieceFit';
import { whenReady } from '../preload';
import { Check } from 'lucide-react';
import { type AnimationEvent, type CSSProperties, type PointerEvent, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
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
import type { DeckId, Enemy, Relic } from '../game/types';
import { CabinetCloseup } from './CabinetCloseup';
import { CabinetPiece, type Piece } from './CabinetPiece';
import { unlockedPiece } from './cabinetPieces';
import { CardFace } from './CardFace';
import { CurioArt } from './CurioArt';
import { elementVars } from './PlayingCard';
import { Tooltip } from './Tooltip';
import { TooltipText } from './TooltipText';
import { RichEffectText } from './RichEffectText';

/**
 * When each part of an ending begins, in milliseconds at normal speed. A win strikes and rises. A loss sinks, and is
 * shorter, because it is seen far more often. The styles are given these, so the sounds and the picture keep one time.
 */
const WON = { word: 260, letter: 95, way: 1000, hand: 1080, count: 1800, curios: 2400, finds: 2650 };
const LOST = { word: 420, letter: 0, way: 800, hand: 1050, count: 0, curios: 620, finds: 1650 };
const COUNT_MS = 620;
/** How far into its own animation each thing touches down. */
const LANDS = { letter: 230, card: 430, find: 190, slip: 330 };
const FIND_GAP = 150;
/** A long list doesn't keep anyone waiting. */
const FINDS_ALL = 1500;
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
function Earned({ unlocks, profile, back, at, gap }: { unlocks: Unlock[]; profile: Profile; back: DeckId; at: number; gap: number }) {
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
            back={back}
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

/** The Curios carry across from the fight, in the order they triggered. */
function Carried({ relics, won }: { relics: Relic[]; won: boolean }) {
  return (
    <div className="end-curios" role="group" aria-label="Curios carried" style={{ '--n': relics.length } as CSSProperties}>
      {relics.map((relic, i) => (
        <Tooltip
          key={relic.id}
          triggerMode="inspect"
          preferred="bottom"
          content={<TooltipText title={curioTitle(relic)} rule={curioRule(relic)} />}
        >
          <button type="button" className="end-build-curio" data-keep={`curio-${relic.id}`} aria-label={curioName(relic)} style={{ '--i': i } as CSSProperties}>
            {won && <span className="end-curio-spark" aria-hidden="true"><CurioArt relic={relic} /></span>}
            <span className="end-curio-face"><CurioArt relic={relic} /></span>
            {!won && <i className="end-curio-dim" aria-hidden="true" />}
          </button>
        </Tooltip>
      ))}
    </div>
  );
}

/** The word, struck a letter at a time. A loss comes up whole, and then its last letter slips. */
function Word({ text, won }: { text: string; won: boolean }) {
  const letters = text.split('');
  return (
    <h1 className={`end-title ${letters.length > 9 ? 'is-long' : ''}`} id="end-title" aria-label={text}>
      {letters.map((letter, i) => (
        <span key={i} className={`end-letter is-${letter.toLowerCase()} ${text === 'Defeated' && i === letters.length - 1 ? 'is-slipped' : ''}`} data-last={i === letters.length - 1 || undefined} aria-hidden="true" style={{ '--i': i } as CSSProperties}>
          <span>{letter === ' ' ? '\u00a0' : letter}</span>
          {won && <i className="end-dust" />}
        </span>
      ))}
    </h1>
  );
}

/** The damage races up and is stamped down. It writes to its own text, and its final width is held for it throughout. */
function Count({ value, at, ms, done, onStamp }: { value: number; at: number; ms: number; done: boolean; onStamp: () => void }) {
  const text = useRef<HTMLSpanElement>(null);
  const stamp = useEffectEvent(onStamp);
  const [stamped, setStamped] = useState(false);
  const still = done || prefersReducedMotion();
  useLayoutEffect(() => {
    const el = text.current;
    if (!el || still) return;
    const start = performance.now() + at;
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / ms));
      el.textContent = t > 0 ? Math.round(value * (1 - (1 - t) ** 3)).toLocaleString() : '';
      if (t < 1) raf = requestAnimationFrame(tick);
      else {
        setStamped(true);
        stamp();
      }
    };
    tick(performance.now());
    return () => cancelAnimationFrame(raf);
  }, [value, at, ms, still]);
  return (
    <strong className="end-damage" data-stamped={stamped || undefined}>
      <span className={still ? '' : 'is-held'}>{value.toLocaleString()}</span>
      {!still && <span ref={text} className="end-count" aria-hidden="true" />}
    </strong>
  );
}

/** The one that won comes forward over the table and takes its place under the word, with the health it had left. */
function Foe({ enemy, hp, pace }: { enemy: Enemy; hp: number; pace: number }) {
  const card = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const from = takeKept('last-foe');
    const el = card.current;
    const to = el?.getBoundingClientRect();
    if (!el || !to?.width || prefersReducedMotion()) return;
    // A saved ending has no fight to come from, so it comes out of the dark.
    const start = from
      ? { transform: `translate(${from.left + from.width / 2 - to.left - to.width / 2}px, ${from.top + from.height / 2 - to.top - to.height / 2}px) scale(${from.width / to.width})`, opacity: 1 }
      : { transform: 'scale(0.9)', opacity: 0 };
    released(el.animate([
      { ...start, easing: GLIDE },
      { transform: `translateY(4%) scale(${(from ? from.width / to.width : 1) * 1.14})`, opacity: 1, offset: 0.42, easing: GLIDE },
      { transform: 'none', opacity: 1 },
    ], { duration: 1300 * pace }));
    // The speed it began at is the speed it ends at.
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
            <i className="end-left" style={{ '--left': Math.min(1, hp / enemy.maxHp) } as CSSProperties} />
          </span>
        </span>
      </div>
    </section>
  );
}

/** Gold settling through the light after a win, or ash after a loss. Where each hangs, how large it is and how long it takes. */
const MOTES = [[8, 30, 5, 9], [19, 62, 3, 12], [31, 18, 4, 11], [43, 74, 3, 14], [57, 26, 5, 10], [66, 58, 3, 13], [78, 20, 4, 12], [88, 66, 5, 9], [95, 38, 3, 11]] as const;

interface EndScreenProps {
  run: RunState;
  profile: Profile;
  enemy: Enemy;
  enemyHp: number;
  onMenu: () => void;
  onEndless: () => void;
  onReplay: () => void;
  onNewRun: () => void;
  /** How long everything takes, as a share of its time at normal speed. */
  pace: number;
  /** Whether a hit may shake the table. */
  shake: boolean;
  /** Out of sight, to prepare the effects. Nothing is heard. */
  rehearsing?: boolean;
}

/**
 * How a run ended, on the table where it ended, under one word that crosses it. A win strikes the word and lays the
 * winning hand beneath. A loss brings the opponent forward. What the run found is turned over along the foot. Nothing
 * waits for any of it: the way on is there with the word, and a press on the table finishes the rest at once.
 */
export function EndScreen({ run, profile, enemy, enemyHp, onMenu, onEndless, onReplay, onNewRun, pace, shake, rehearsing = false }: EndScreenProps) {
  const [copied, setCopied] = useState(false);
  const [hurried, setHurried] = useState(false);
  const won = run.phase === 'victory';
  const hand = won ? run.winningHand : run.losingHand;
  const healthLeft = Math.ceil(enemyHp).toLocaleString();

  // The first Omen speaks for Omens as a whole.
  const unlocks = run.unlocks.filter((u) => u.id !== 'omens').sort((a, b) => UNLOCK_ORDER.indexOf(a.kind) - UNLOCK_ORDER.indexOf(b.kind));
  const systems = unlocks.filter((u) => u.kind === 'mechanic');
  const finds = unlocks.filter((u) => u.kind !== 'mechanic');
  const times = won ? WON : LOST;
  const gap = Math.min(FIND_GAP, FINDS_ALL / Math.max(1, unlocks.length)) * pace;

  // A Daily Deal is the same all day, so another try is measured against the ones before it.
  const daily = run.dailyDate ? dailyOn(profile, run.dailyDate) : undefined;
  const days = won && run.dailyDate ? dailyStreak(profile, run.dailyDate) : 0;
  const best = Math.max(enemy.act, (profile.stats.bestAct ?? 1) - 1);
  const record = daily && daily.tries > 1
    ? `Best of ${daily.tries} tries: ${daily.won ? 'cleared' : `${actName(daily.act - 1)}, ${daily.bestDamage.toLocaleString()} in one hand`}`
    : !won && run.endless && best > enemy.act ? `Your furthest is ${actName(best)}` : null;
  const spare = run.discardsLeft;

  const findsAt = times.finds * pace;
  // Each thing is heard as it lands. The sound follows the element's own animation, so a slow first frame can't part them.
  const screen = useRef<HTMLElement>(null);
  const heard = useRef(new Set<EventTarget>());
  const count = useRef({ cards: 0, curios: 0, finds: 0 });
  const silent = useRef(rehearsing);
  const timers = useRef<number[]>([]);
  const later = (fn: () => void, ms: number) => {
    timers.current.push(window.setTimeout(fn, ms));
  };
  const hush = () => {
    timers.current.forEach((id) => window.clearTimeout(id));
    timers.current = [];
  };
  useEffect(() => hush, []);
  const hearLanding = ({ target, animationName }: AnimationEvent<HTMLElement>) => {
    const el = target as HTMLElement;
    if (silent.current || heard.current.has(el) || prefersReducedMotion()) return;
    heard.current.add(el);
    const i = Number(el.style.getPropertyValue('--i'));
    if (animationName === 'endSlam') {
      later(() => {
        sfx.endLetter(i);
        if (el.dataset.last === undefined) return haptic.tap();
        sfx.victory();
        haptic.ending(true);
      }, LANDS.letter * pace);
    } else if (animationName === 'endSink' && i === 0) {
      sfx.defeat();
      haptic.ending(false);
    } else if (animationName === 'endSlip') {
      later(() => sfx.endSlip(), LANDS.slip * pace);
    } else if (animationName === 'handReturn' || animationName === 'handSpent') {
      const card = count.current.cards++;
      later(() => sfx.trophyCard(won ? card : -card), (won ? LANDS.card : 180) * pace);
    } else if (animationName === 'curioAnswer') {
      sfx.endCurio(count.current.curios++);
    } else if (animationName === 'endFaceUp' || animationName === 'earnedRise') {
      const find = count.current.finds++;
      later(() => {
        sfx.unlock(find);
        haptic.tap();
      }, LANDS.find * pace);
    }
  };
  // With motion reduced everything is there at once, so it is heard once.
  useEffect(() => {
    if (rehearsing || !prefersReducedMotion()) return;
    if (won) sfx.victory();
    else sfx.defeat();
    haptic.ending(won);
    if (!run.unlocks.length) return;
    const timer = window.setTimeout(() => sfx.unlock(0), 900);
    return () => window.clearTimeout(timer);
    // An ending is only ever heard once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** A press on the table finishes the show. What drifts for as long as the screen is up is left to drift. */
  const hurry = (event: PointerEvent<HTMLElement>) => {
    if (hurried || (event.target as HTMLElement).closest('button')) return;
    const moving = screen.current!.getAnimations({ subtree: true }).filter((a) => Number.isFinite(Number(a.effect?.getComputedTiming().endTime)));
    if (!moving.length) return;
    silent.current = true;
    hush();
    moving.forEach((a) => a.finish());
    setHurried(true);
  };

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

  const cards = hand && (
    <div className={`end-hand ${won ? '' : 'is-spent'}`} role="img" aria-label={`${won ? 'Winning' : 'Last'} hand: ${POKER_HAND_DEFS[hand.kind].name}, ${hand.damage.toLocaleString()} damage`}>
      {hand.cards.map((card, i) => (
        <span
          key={i}
          className="p-card"
          style={{ ...elementVars(card), '--seat': i - (hand.cards.length - 1) / 2 } as CSSProperties}
        >
          <CardFace card={card} preview />
          {won && <span className="end-glint" aria-hidden="true"><i /></span>}
        </span>
      ))}
    </div>
  );

  const ms = (time: number) => `${time * pace}ms`;
  const at = {
    '--word-at': ms(times.word), '--letter-at': ms(times.letter), '--way-at': ms(times.way), '--hand-at': ms(times.hand),
    '--count-at': ms(times.count), '--curios-at': ms(times.curios), '--finds-at': ms(times.finds),
  } as CSSProperties;
  return (
    <section
      ref={screen}
      className={`end-overlay ${won ? 'is-victory' : 'is-defeat'} ${finds.length ? 'has-finds' : ''} ${shake ? 'may-shake' : ''}`}
      style={at}
      aria-labelledby="end-title"
      onAnimationStart={hearLanding}
      onPointerDown={hurry}
    >
      <span className="end-dusk" aria-hidden="true" />
      {won && <span className="end-dawn" aria-hidden="true"><i /></span>}
      <span className="end-motes" aria-hidden="true">
        {MOTES.map(([x, y, size, s], i) => <i key={i} style={{ left: `${x}%`, top: `${y}%`, width: size, height: size, '--s': `${s}s`, '--i': i } as CSSProperties} />)}
      </span>
      <Word text={won ? 'Victory' : run.endless ? `Fell in ${actName(enemy.act)}` : 'Defeated'} won={won} />
      <div className="end-hero">{won ? cards : <Foe enemy={enemy} hp={enemyHp} pace={pace} />}</div>
      <div className="end-said">
        {won && hand && (
          <p className="end-winning-hand">
            <RichEffectText text={POKER_HAND_DEFS[hand.kind].name} />{' '}
            <Count value={hand.damage} at={times.count * pace} ms={COUNT_MS * pace} done={hurried} onStamp={() => { if (!silent.current) sfx.endStamp(); }} />
          </p>
        )}
        <p className="end-line">
          {won
            ? `${run.challenge ? CHALLENGE_BY_ID[run.challenge].name : DECK_BY_ID[run.deck].name}${run.omen > 0 ? `, Omen ${ROMAN[run.omen]}` : ''}${days > 1 ? `. ${days} days running` : ''}`
            // A loss with discards in hand is worth seeing: they were the way out.
            : `${enemy.name} survived with ${healthLeft} health${spare > 0 ? `, ${spare} ${spare === 1 ? 'discard' : 'discards'} unused` : ''}`}
        </p>
        {record && <p className="end-line">{record}</p>}
        {!won && cards}
      </div>
      {run.relics.length > 0 && <Carried relics={run.relics} won={won} />}
      {unlocks.length > 0 && (
        <div className="end-found">
          {systems.map((u, i) => <NewSystem key={u.id} unlock={u} at={findsAt + i * gap} />)}
          {finds.length > 0 && <span className="end-unlocks-label">Added to your collection</span>}
          {finds.length > 0 && <Earned unlocks={finds} profile={profile} back={run.deck} at={findsAt + systems.length * gap} gap={gap} />}
        </div>
      )}
      <div className="end-way">
        <button type="button" className="end-do is-next" onClick={act(onNewRun)}>New Run</button>
        {won && <button type="button" className="end-do" onClick={act(onEndless)}>Play on to {actName(enemy.act + 1)}</button>}
        {!won && run.dailyDate && run.seed && <button type="button" className="end-do" onClick={act(onReplay)}>Replay this deal</button>}
        {(won || run.dailyDate) && (
          <button type="button" className="end-do is-quiet" onClick={copy} aria-live="polite"><span key={String(copied)} className="end-swap">{copied ? 'Copied' : 'Copy result'}</span></button>
        )}
        <button type="button" className="end-do is-quiet" onClick={act(onMenu)}>Menu</button>
      </div>
    </section>
  );
}
