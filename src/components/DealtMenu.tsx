import { type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent, type PointerEvent as ReactPointerEvent, type RefCallback, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { sfx } from '../audio';
import { getRankShort } from '../game/pokerEngine';
import type { RunState } from '../game/run';
import type { CardSpec, DeckId, ElementType } from '../game/types';
import { prefersReducedMotion, released } from '../motion';
import { ensureImages, menuArt as layer, overviewAssets } from '../preload';
import { Candles, CANDLES, DragonEye, MantisBow, OrcaLeap, QueenMask, SleepingDragon } from './DealtMoments';
import { ElementSvg } from './FantasyArt';
import { HowToPlay, type HowToPlayProps } from './HowToPlay';
import { Options, type OptionsProps } from './Options';
import { elementVars } from './PlayingCard';
import { RunScreen } from './RunScreen';
import { dismissAllTooltips } from './Tooltip';
import { useDrift } from './useDrift';
import { WayOut } from './WayOut';
import './dealt.css';

/**
 * Pausing has the deck deal the menu. Each choice throws its own card on the pile, and the chosen one becomes the next
 * screen. How to Play, Options and This Run also open by themselves, from the title or the table.
 *
 * Each painting comes in three layers: the figure, the scene behind it, and that scene as a dim room.
 */

type ChoiceId = 'resume' | 'run' | 'guide' | 'options' | 'home' | 'restart';
/** The rooms clear for this long before the pile's card gives way to the title's own, which lies exactly under it. */
const HANDOVER = 200;
/** A screen the menu can open at. */
export type MenuPage = 'menu' | 'run' | 'guide' | 'options';
interface Choice {
  id: ChoiceId; name: string; card: [CardSpec['rank'], ElementType];
  /** What drifts out of the painting. */
  sheds: 'ice' | 'ember' | 'shard' | 'petal' | 'leaf';
  deep: string; bright: string; pale: string;
  /** How far the figure steps out of its card, and the point it stands on. */
  rise: number; foot: string;
  note?: string; opens?: boolean;
}
const CHOICES: readonly Choice[] = [
  { id: 'resume', name: 'Resume', card: [14, 'frost'], sheds: 'ice', deep: '#0d4f86', bright: '#8fdcff', pale: '#f3fcff', rise: 1.15, foot: '50% 82%' },
  { id: 'run', name: 'This Run', card: [14, 'fire'], sheds: 'ember', deep: '#a3200f', bright: '#ffb43c', pale: '#fff1c9', rise: 1.17, foot: '50% 62%', opens: true },
  { id: 'guide', name: 'How to Play', card: [12, 'arcane'], sheds: 'shard', deep: '#5a2fae', bright: '#d3a8ff', pale: '#fbf1ff', rise: 1.24, foot: '50% 100%', opens: true },
  { id: 'options', name: 'Options', card: [11, 'nature'], sheds: 'petal', deep: '#1c7a45', bright: '#bdf08a', pale: '#fbffe6', rise: 1.2, foot: '48% 70%', opens: true },
  { id: 'home', name: 'Main Menu', card: [14, 'nature'], sheds: 'leaf', deep: '#7c6320', bright: '#f0d58c', pale: '#fffbea', rise: 1.06, foot: '58% 80%' },
  { id: 'restart', name: 'Restart Run', card: [13, 'fire'], sheds: 'ember', deep: '#8d101c', bright: '#ff9a72', pale: '#fff0dc', rise: 1.08, foot: '0% 100%', note: 'Starts again from Act I' },
];
const artOf = (c: Choice) => `${c.card[1]}-${c.card[0]}`;
/** Where each thrown card comes to rest. A card is taken from the bottom only once a later one covers its exact place. */
const TILTS = [8, 4.5, 10.5, 6.5, 12, 5.5];
const THROWN = 'cubic-bezier(0.16, 0.84, 0.3, 1)';
const HANDED_MS = 400;

/** The title's own card of this painting, if it is the one drawn out of its hand. */
const titleCard = (choice: Choice | undefined) => (choice && !prefersReducedMotion() ? document.querySelector<HTMLElement>(`main .title-seat.is-top > .title-card[data-card="${artOf(choice)}"]`) : null);
/** What it takes to lay one box over another. */
const onto = (box: DOMRect, over: DOMRect) =>
  `translate(${over.left + over.width / 2 - box.left - box.width / 2}px, ${over.top + over.height / 2 - box.top - box.height / 2}px) scale(${over.width / box.width})`;

interface Thrown { key: number; choice: Choice; tilt: number }

/** One card in flight: it comes in spinning, turns face up, and lands with its weight. */
function ThrownCard({ drifts, thrown, place, pace, out, woken, playing, deckId, handed }: { drifts: RefCallback<HTMLElement>; thrown: Thrown; deckId: DeckId; place: 'top' | 'under' | 'open' | 'gone'; pace: number; out: number; woken: boolean; playing: boolean; handed: boolean }) {
  const flight = useRef<HTMLDivElement>(null);
  const speed = useRef(pace);
  const c = thrown.choice;
  useLayoutEffect(() => {
    const card = flight.current;
    if (prefersReducedMotion() || !card) return;
    const held = handed ? titleCard(thrown.choice) : null;
    if (held) {
      // The title is holding this very card, so it sets out from there, in the middle of whatever it was doing.
      const trip = released(card.animate([{ transform: onto(card.getBoundingClientRect(), held.getBoundingClientRect()) }, { transform: 'none' }], { duration: HANDED_MS * speed.current, easing: 'cubic-bezier(0.5, 0, 0.12, 1)' }));
      const moves = held.getAnimations({ subtree: true }).filter((a) => a instanceof CSSAnimation);
      for (const a of card.getAnimations({ subtree: true })) {
        if (!(a instanceof CSSAnimation)) continue;
        const same = moves.findIndex((b) => b.animationName === a.animationName);
        if (same >= 0) a.currentTime = moves.splice(same, 1)[0]!.currentTime;
        else if (a.effect?.getTiming().iterations !== Infinity) a.finish();
      }
      held.style.visibility = 'hidden';
      return () => { held.style.visibility = ''; trip.cancel(); };
    }
    const trip = released(card.animate([
      { transform: 'translate3d(46vw, 34vh, 0) rotate(38deg) rotateY(-200deg) scale(0.9)', easing: THROWN },
      { transform: 'translate3d(0, 0, 0) rotate(0deg) rotateY(0deg) scale(1.07)', offset: 0.76, easing: 'cubic-bezier(0.5, 0, 0.9, 0.5)' },
      { transform: 'translate3d(0, 0, 0) rotate(0deg) rotateY(0deg) scale(1)' },
    ], { duration: 460 * speed.current }));
    return () => trip.cancel();
    // It is thrown once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const picture = <img src={layer(`${artOf(c)}-fig`)} alt="" draggable={false} />;
  const awake = place === 'top' || place === 'open';
  const figure = {
    resume: <OrcaLeap layer={layer}>{picture}</OrcaLeap>,
    run: <DragonEye layer={layer} awake={awake} chosen={place === 'open'}>{picture}</DragonEye>,
    guide: <QueenMask layer={layer}>{picture}</QueenMask>,
    options: <MantisBow layer={layer} playing={playing && awake} chosen={place === 'open'}>{picture}</MantisBow>,
    home: <SleepingDragon layer={layer} woken={woken}>{picture}</SleepingDragon>,
    restart: <Candles layer={layer} out={out}>{picture}</Candles>,
  }[c.id];
  return (
    <div className={`dealt-seat is-${place} ${woken ? 'is-near' : ''}`} style={{ '--tilt': `${thrown.tilt}deg`, '--rise': c.rise, '--foot': c.foot } as CSSProperties}>
      <div ref={flight} className="dealt-flight">
        <div className="dealt-face">
          <span className="dealt-scene"><img ref={drifts} src={layer(`${artOf(c)}-bg`)} alt="" draggable={false} />{out > 0 && <i className="dealt-dusk" style={{ opacity: (out / CANDLES) * 0.7 }} />}</span>
          <span className="p-card-corner dealt-corner" style={elementVars({ element: c.card[1] })}>
            <span className="p-card-rank">{getRankShort(c.card[0])}</span>
            <ElementSvg element={c.card[1]} className="p-card-suit" />
          </span>
          {/* The figure may leave by the top of the card, never by its sides. */}
          <span className="dealt-window">
            <span ref={drifts} className="dealt-near"><span className="dealt-rise"><span className="dealt-figure">
              {figure}
            </span></span></span>
          </span>
          <span className="dealt-varnish"><i /></span>
        </div>
        <span className={`dealt-back-face deck-back is-${deckId}`} />
      </div>
    </div>
  );
}

/** Pieces of the painting's own weather. They begin at the card and drift across the room, some near, some far. */
const DRIFT = Array.from({ length: 22 }, (_, i) => {
  const r = (k: number) => { const v = Math.sin((i + 1) * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
  return { near: i % 7 === 0, x: 44 + r(1) * 58, y: r(2) * 104, size: 0.55 + r(3) * 0.9, time: 7 + r(4) * 8, wait: r(5) * 5, turn: r(6) * 360, dx: -(10 + r(7) * 26), dy: 6 + r(8) * 26 };
});
function Weather({ kind, near }: { kind: Choice['sheds']; near: boolean }) {
  return (
    <div className={`dealt-weather is-${kind} ${near ? 'is-near' : ''}`} aria-hidden="true">
      {DRIFT.filter((d) => d.near === near).map((d, i) => (
        <i key={i} style={{
          left: `${d.x}%`, top: `${d.y}%`, '--size': d.size, '--time': `${d.time}s`, '--wait': `${d.wait - (i % 2 ? 0 : d.time * 0.4)}s`,
          '--turn': `${d.turn}deg`, '--dx': `${d.dx}vw`, '--dy': `${kind === 'ember' ? -d.dy * 1.6 : d.dy}vh`,
        } as CSSProperties}><b /></i>
      ))}
    </div>
  );
}

interface DealtMenuProps {
  open: boolean;
  page: MenuPage;
  run: RunState | null;
  /** What the last fight paid. */
  /** 1 is ordinary speed, and less is faster. */
  pace: number;
  /** Progress lasts only until the browser closes. */
  sessionOnly: boolean;
  /** The title has been laid behind the menu, so its pile can open into it. */
  atTitle: boolean;
  guide: HowToPlayProps;
  options: OptionsProps;
  onClose: () => void;
  onRestart: () => void;
  onMainMenu: () => void;
}

/** What the last card thrown leaves lying: the first of a new pile. */
const first = (page: MenuPage, key: number): Thrown => {
  const choice = CHOICES.find((c) => c.id === (page === 'menu' ? 'resume' : page))!;
  return { key, choice, tilt: TILTS[key % TILTS.length]! };
};

export function DealtMenu({ open, page, run, pace, sessionOnly, atTitle, guide, options, onClose, onRestart, onMainMenu }: DealtMenuProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const names = useRef<(HTMLButtonElement | null)[]>([]);
  const backButton = useRef<HTMLButtonElement>(null);
  const lean = useRef<HTMLDivElement>(null);
  const [drifts, point] = useDrift();
  const [phase, setPhase] = useState<'closed' | 'menu' | 'leaving'>('closed');
  /** Where it was opened. A screen opened by itself has no menu to go back to. */
  const [entry, setEntry] = useState<MenuPage>('menu');
  const [pile, setPile] = useState<Thrown[]>([]);
  const [opened, setOpened] = useState(false);
  /** How many of the king's candles have gone out. When the last does, the run is over. */
  const [out, setOut] = useState(0);
  const holding = useRef(0);
  /** Leaving for the main menu wakes the sleeping dragon first. */
  const [waking, setWaking] = useState(false);
  const [woke, setWoke] = useState(false);
  /** The pile has fanned out into the title screen's hand. */
  const [home, setHome] = useState(false);
  /** Its card came out of the title's hand, and goes back there. */
  const [handed, setHanded] = useState(false);
  const top = pile[pile.length - 1];
  const direct = entry !== 'menu';

  const [wasOpen, setWasOpen] = useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setEntry(page);
      const thrown = first(page, (top?.key ?? 0) + 1);
      setPile([thrown]);
      setHanded(page !== 'menu' && Boolean(titleCard(thrown.choice)));
      setOpened(page !== 'menu');
      setOut(0);
      setWaking(false);
      setWoke(false);
      setHome(false);
      setPhase('menu');
    } else if (phase === 'menu') setPhase('leaving');
  }

  /** A tap can choose a card that is still in the air. It lands before it opens. */
  const thrownAt = useRef(0);
  const arriving = useRef(0);
  const stopTimers = () => {
    window.clearTimeout(arriving.current);
    window.clearTimeout(holding.current);
    arriving.current = 0;
    holding.current = 0;
  };
  useEffect(() => stopTimers, []);

  const pick = useCallback((choice: Choice) => {
    if (arriving.current) return;
    if (choice.id === 'run' && run) void ensureImages(overviewAssets(run));
    setPile((was) => {
      if (was[was.length - 1]?.choice.id === choice.id) return was;
      const key = (was[was.length - 1]?.key ?? 0) + 1;
      return [...was.slice(-TILTS.length), { key, choice, tilt: TILTS[key % TILTS.length]! }];
    });
  }, [run]);
  const topKey = top?.key ?? 0;
  useLayoutEffect(() => {
    if (!topKey) return;
    thrownAt.current = performance.now();
    sfx.refill();
  }, [topKey]);

  /** The hand is swept off the table, and laid back on it afterward. */
  const swept = useRef<Animation | null>(null);

  useLayoutEffect(() => {
    const menu = dialog.current;
    if (!menu || phase !== 'menu') return;
    dismissAllTooltips();
    if (!menu.open) menu.showModal();
    if (direct) { backButton.current?.focus({ preventScroll: true }); return; }
    names.current[0]?.focus({ preventScroll: true });
    sfx.cardBookendFold(6);
    const hand = document.querySelector('main .card-fan');
    if (!hand || prefersReducedMotion()) return;
    swept.current?.cancel();
    swept.current = hand.animate([{ translate: '0 0' }, { translate: '90vw -10vh' }], { duration: 340 * pace, fill: 'forwards', easing: 'cubic-bezier(0.45, 0, 0.8, 0.6)' });
    // It opens once, at the speed it was opened at.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const shut = useCallback(() => {
    dismissAllTooltips();
    if (dialog.current?.open) dialog.current.close();
    setPhase('closed');
  }, []);
  const leave = () => {
    setPhase('leaving');
    onClose();
  };
  useEffect(() => {
    if (phase !== 'leaving') return;
    stopTimers();
    dismissAllTooltips();
    if (direct) sfx.sheet(false, false); else sfx.cardBookendUnfold();
    const hand = swept.current;
    swept.current = null;
    const fan = (hand?.effect as KeyframeEffect | null | undefined)?.target;
    if (hand && fan) {
      // It comes back from wherever it had got to, and settles as it lands.
      const from = getComputedStyle(fan).translate;
      hand.cancel();
      if (fan.isConnected) released(fan.animate([{ translate: from }, { translate: '0 0' }], { duration: 400 * pace, easing: 'cubic-bezier(0.35, 0, 0.15, 1)' }));
    }
    const held = handed ? titleCard(top?.choice) : null;
    const flight = dialog.current?.querySelector('.is-open .dealt-flight');
    const pileBox = dialog.current?.querySelector<HTMLElement>('.dealt-pile');
    if (held && flight && pileBox) {
      const { offsetLeft: x, offsetTop: y, offsetWidth: w, offsetHeight: h } = pileBox;
      flight.animate([{ transform: 'none' }, { transform: onto(new DOMRect(x, y, w, h), held.getBoundingClientRect()) }], { duration: HANDED_MS * pace, easing: 'cubic-bezier(0.5, 0, 0.12, 1)', fill: 'forwards' });
    }
    const done = window.setTimeout(shut, prefersReducedMotion() ? 0 : (held ? HANDED_MS : direct ? 280 : 420) * pace);
    return () => window.clearTimeout(done);
    // Leaving happens once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  /** Restarting is held, not pressed. Let go early and the candles light again. */
  const hold = () => {
    if (holding.current || arriving.current || phase !== 'menu' || opened || waking) return;
    const landed = top?.choice.id === 'restart';
    pick(CHOICES.find((c) => c.id === 'restart')!);
    let gone = 0;
    const snuff = () => {
      gone += 1;
      setOut(gone);
      sfx.slip();
      if (gone < CANDLES) { holding.current = window.setTimeout(snuff, 210); return; }
      holding.current = window.setTimeout(() => { holding.current = 0; onRestart(); leave(); }, 520);
    };
    holding.current = window.setTimeout(snuff, landed ? 90 : 560);
  };
  const letGo = () => {
    // Once the last one is out there is no going back.
    if (!holding.current || out >= CANDLES) return;
    window.clearTimeout(holding.current);
    holding.current = 0;
    setOut(0);
  };
  const held = {
    onPointerDown: (e: ReactPointerEvent) => { if (e.button === 0) hold(); },
    onPointerUp: letGo, onPointerLeave: letGo, onPointerCancel: letGo, onBlur: letGo,
    onContextMenu: (e: MouseEvent) => e.preventDefault(),
    onKeyDown: (e: ReactKeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!e.repeat) hold(); } },
    onKeyUp: (e: ReactKeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); letGo(); } },
    // A controller or screen reader can't hold, so its press runs the whole way and a second one stops it.
    onClick: (e: MouseEvent) => { if (e.detail === 0) { if (holding.current) letGo(); else hold(); } },
  };

  useEffect(() => {
    if (!waking) return;
    const timer = window.setTimeout(() => setWoke(true), prefersReducedMotion() ? 0 : 780 * pace);
    // Should the table be busy with something else, the menu lets go instead of waiting on it.
    const stuck = window.setTimeout(leave, 4000);
    return () => { window.clearTimeout(timer); window.clearTimeout(stuck); };
    // It wakes once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waking]);

  // The top card opens into the title hand: it is the same painting, so it flies to its own seat with the others behind it.
  useLayoutEffect(() => {
    const menu = dialog.current;
    const from = menu?.querySelector('.is-top .dealt-face')?.getBoundingClientRect();
    if (home || !woke || !atTitle || !menu) return;
    const title = document.querySelector('main .title-screen');
    setHome(true);
    if (!title || !from || prefersReducedMotion()) { shut(); onClose(); return; }
    sfx.cardBookendUnfold();
    // These cards come from the pile, so they are not dealt a second time. The rest of the title arrives as it always does.
    for (const a of title.getAnimations({ subtree: true })) {
      const on = (a.effect as KeyframeEffect | null)?.target;
      if (on?.matches('.title-card, .title-rooms *')) a.finish(); else if (!on?.closest('.title-hand')) a.currentTime = 0;
    }
    const cards = [...title.querySelectorAll<HTMLElement>('.title-card')];
    const flights = cards.map((card, i) => {
      // Its seat is turned, moved and made smaller, so where it sets out from is told in the seat's own terms.
      const seat = new DOMMatrix(getComputedStyle(card.parentElement!).transform);
      const at = card.getBoundingClientRect();
      const back = new DOMMatrix([seat.a, seat.b, seat.c, seat.d, 0, 0]).inverse();
      const x = from.left + from.width / 2 - at.left - at.width / 2, y = from.top + from.height / 2 - at.top - at.height / 2;
      const size = from.width / card.offsetWidth;
      return released(card.animate([
        { transform: `matrix(${back.a * size}, ${back.b * size}, ${back.c * size}, ${back.d * size}, ${back.a * x + back.c * y}, ${back.b * x + back.d * y})` },
        { transform: 'none' },
      ], { duration: 640 * pace, delay: (HANDOVER + (cards.length - 1 - i) * 34) * pace, fill: 'backwards', easing: 'cubic-bezier(0.45, 0, 0.15, 1)' }));
    });
    let cancelled = false;
    void Promise.allSettled(flights.map((f) => f.finished)).then(() => {
      if (cancelled) return;
      shut();
      onClose();
    });
    return () => { cancelled = true; };
    // The fan opens once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [woke, atTitle]);

  // Some screens keep a place for the painting, and its card is fitted to it whole, whatever the screen.
  const placed = opened && (top?.choice.id === 'guide' || top?.choice.id === 'options');
  useLayoutEffect(() => {
    const menu = dialog.current;
    const slot = menu?.querySelector('.dealt-place');
    const pileBox = menu?.querySelector<HTMLElement>('.dealt-pile');
    if (!placed || !menu || !slot || !pileBox) return;
    const fit = () => {
      const box = slot.getBoundingClientRect();
      const { offsetLeft: x, offsetTop: y, offsetWidth: w, offsetHeight: h } = pileBox;
      if (!w || !box.height) return;
      const size = Math.min(box.width / w, box.height / h);
      menu.style.setProperty('--place-x', `${(box.left + box.width / 2 - x - w / 2).toFixed(1)}px`);
      menu.style.setProperty('--place-y', `${(box.top + box.height / 2 - y - h / 2).toFixed(1)}px`);
      menu.style.setProperty('--place-size', size.toFixed(4));
    };
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(slot);
    watch.observe(menu);
    return () => watch.disconnect();
  }, [placed, phase]);

  const choose = (choice: Choice) => {
    if (waking || arriving.current || phase !== 'menu') return;
    pick(choice);
    if (choice.id === 'resume') { leave(); return; }
    const go = () => {
      arriving.current = 0;
      if (choice.opens) { sfx.sheet(true, false); setOpened(true); return; }
      setWaking(true);
      onMainMenu();
    };
    const flown = top?.choice.id === choice.id ? performance.now() - thrownAt.current : 0;
    const left = prefersReducedMotion() ? 0 : 430 * pace - flown;
    if (left > 0) arriving.current = window.setTimeout(go, left); else go();
  };
  const returning = useRef(false);
  const back = () => {
    window.clearTimeout(arriving.current);
    arriving.current = 0;
    if (waking || phase !== 'menu') return;
    if (!opened || direct) { leave(); return; }
    dismissAllTooltips();
    sfx.sheet(false, false);
    setOpened(false);
    returning.current = true;
  };
  // Going back lands on the name that was pressed, once the names can be reached again.
  useEffect(() => {
    if (phase !== 'menu') return;
    if (opened) backButton.current?.focus({ preventScroll: true });
    else if (returning.current) names.current[CHOICES.findIndex((c) => c.id === top?.choice.id)]?.focus({ preventScroll: true });
    returning.current = false;
  }, [opened, phase, top]);

  const step = (by: number) => {
    const i = CHOICES.findIndex((c) => c.id === top?.choice.id);
    names.current[(i + by + CHOICES.length) % CHOICES.length]?.focus({ preventScroll: true });
  };
  const deckId = run?.deck ?? 'vellum';

  return (
    <dialog ref={dialog} aria-label={direct ? top?.choice.name : 'Paused'}
      className={`dealt-menu is-${phase} ${direct ? 'is-direct' : ''} ${opened ? `is-opened on-${top?.choice.id}` : ''} ${placed ? 'is-placed' : ''} ${waking ? 'is-waking' : ''} ${home ? 'is-home' : ''} ${handed ? 'is-handed' : ''}`}
      style={{ '--bright': top?.choice.bright, '--pale': top?.choice.pale, '--deep': top?.choice.deep, '--game-speed': pace } as CSSProperties}
      onCancel={(e) => { if (e.target !== e.currentTarget) return; e.preventDefault(); back(); }}
      // The browser reports a close a moment later, when another screen may already have been opened.
      onClose={(e) => { if (e.target === e.currentTarget && !e.currentTarget.open && phase === 'menu' && !home) { setPhase('closed'); onClose(); } }}
      onKeyDown={(e) => {
        // The browser closes a dialog outright on a second Escape, so this answers first.
        if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); back(); return; }
        if (opened || waking || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp')) return;
        e.preventDefault();
        step(e.key === 'ArrowDown' ? 1 : -1);
      }}
      onPointerMove={(e) => {
        if (e.pointerType !== 'mouse' || prefersReducedMotion() || !lean.current) return;
        const x = e.clientX / innerWidth - 0.5, y = e.clientY / innerHeight - 0.5;
        lean.current.style.transform = `rotateY(${x * 13}deg) rotateX(${-y * 9}deg)`;
        // Near things pass far ones.
        point(x, y);
      }}>
      {phase !== 'closed' && top && (
        <>
          <div className="dealt-rooms" aria-hidden="true">
            {pile.slice(-4).map((t) => (
              <div key={t.key} className="dealt-sweep"><div><img ref={drifts} src={layer(`${artOf(t.choice)}-room`)} alt="" draggable={false} /></div></div>
            ))}
            <i className="dealt-night" style={{ opacity: (out / CANDLES) * 0.72 }} />
          </div>
          <Weather key={`far${top.key}`} kind={top.choice.sheds} near={false} />

          <div className="dealt-pile" aria-hidden="true">
            <div ref={lean} className="dealt-lean">
              {pile.map((t, i) => (
                <ThrownCard key={t.key} drifts={drifts} thrown={t} pace={pace} deckId={deckId} handed={handed} out={t.choice.id === 'restart' ? out : 0} playing={!options.preferences.audio.muted} woken={waking && i === pile.length - 1}
                  place={i === pile.length - 1 ? (opened ? 'open' : 'top') : opened ? 'gone' : 'under'} />
              ))}
            </div>
          </div>
          <i className="dealt-dark" aria-hidden="true" />
          <img className="dealt-shade" src={layer(`${artOf(top.choice)}-room`)} alt="" aria-hidden="true" />
          <Weather key={`near${top.key}`} kind={top.choice.sheds} near />

          {!direct && (
            <nav className="dealt-names" aria-label="Pause menu" inert={opened || waking || phase !== 'menu'}>
              {CHOICES.map((c, i) => {
                const note = c.id === 'home' && sessionOnly ? 'Session only' : c.note;
                return (
                  <button key={c.id} ref={(el) => { names.current[i] = el; }} type="button" data-choice={c.id}
                    className={c.id === top.choice.id ? 'is-active' : ''} style={{ '--i': i, '--left': c.id === 'restart' ? 1 - out / CANDLES : 1 } as CSSProperties}
                    onPointerMove={(e) => {
                      // Only a mouse that moves chooses, not one the names slide under. The focus goes with it, so Enter always means the lit name.
                      if (e.pointerType === 'mouse' && (e.movementX || e.movementY) && document.activeElement !== e.currentTarget) e.currentTarget.focus({ preventScroll: true });
                    }} onFocus={() => pick(c)} {...(c.id === 'restart' ? held : { onClick: () => choose(c) })}>
                    <i className="dealt-stroke" aria-hidden="true" style={{ backgroundColor: c.deep }} />
                    <span className="dealt-name">
                      <span className="dealt-word">{c.name}<span className="dealt-lit" aria-hidden="true" style={{ '--bright': c.bright, '--pale': c.pale } as CSSProperties}>{c.name}</span></span>
                      {note && <small>{note}</small>}
                    </span>
                  </button>
                );
              })}
            </nav>
          )}

          {opened && (
            <section className={`dealt-screen is-${top.choice.id}`} key={top.choice.id} aria-label={top.choice.name}>
              <WayOut to="back" ref={backButton} className="dealt-back" onClick={back} />
              {top.choice.id === 'guide' && <HowToPlay pace={pace} {...guide} />}
              {top.choice.id === 'run' && run && <RunScreen run={run} />}
              {top.choice.id === 'options' && <><span className="dealt-place" /><Options pace={pace} {...options} /></>}
            </section>
          )}
        </>
      )}
    </dialog>
  );
}
