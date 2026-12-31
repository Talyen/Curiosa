import { type CSSProperties, type ReactNode, type SyntheticEvent, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { sfx } from '../audio';
import { prefersReducedMotion, released } from '../motion';

/** What one painting in the dealt menu does that no other can. Each lives inside its figure and is measured against it. */

type Layer = (name: string) => string;

/* ---- The dragon's eye ---- */

/** The lids and brow in eleven steps, from as painted to half lowered. Bent from the painting, so there is no seam. */
const LID_STEPS = 11;
const LID_REST = 2;

/** It looks about, holds, and looks again. The lids and brow go with the gaze: heavier when it looks down, lifted when it looks up. */
export function DragonEye({ layer, awake, chosen, children }: { layer: Layer; awake: boolean; chosen: boolean; children: ReactNode }) {
  const ball = useRef<HTMLSpanElement>(null);
  const lids = useRef<HTMLImageElement>(null);

  useEffect(() => {
    if (!awake || prefersReducedMotion()) return;
    // Chosen, it looks straight at you with its lids wide, and lets you in.
    if (chosen) {
      if (ball.current) ball.current.style.transform = 'translate(0%, 0%)';
      if (lids.current) lids.current.style.transform = 'translateX(0%)';
      return;
    }
    const at = { lid: LID_REST, goal: LID_REST, pace: 40, step: 0 };
    const show = () => { if (lids.current) lids.current.style.transform = `translateX(${(-100 * at.lid) / LID_STEPS}%)`; };
    const walk = () => {
      at.step = 0;
      if (at.lid === at.goal) return;
      at.lid += Math.sign(at.goal - at.lid);
      show();
      at.step = window.setTimeout(walk, at.pace);
    };
    const ease = (goal: number, pace: number) => {
      at.goal = Math.max(0, Math.min(LID_STEPS - 1, Math.round(goal)));
      at.pace = pace;
      if (!at.step) walk();
    };
    const look = (x: number, y: number) => {
      const far = Math.max(1, Math.hypot(x, y));
      const [dx, dy] = [x / far, y / far];
      if (ball.current) ball.current.style.transform = `translate(${dx * (dx < 0 ? 3.4 : 4.6)}%, ${dy * 3.6}%)`;
      ease(LID_REST + dy * (dy < 0 ? 2.4 : 4), 34);
    };
    // It arrives heavy-lidded, then opens to see who is there.
    at.lid = 7;
    show();
    let followed = 0;
    let timer = 0;
    const after = (ms: number, next: () => void) => { timer = window.setTimeout(next, ms); };
    after(420, () => {
      look(-1, 0.25);
      after(1300, glance);
    });
    let cachedBox: DOMRect | null = null;
    const clearBox = () => { cachedBox = null; };
    const follow = (e: PointerEvent) => {
      const parent = ball.current?.parentElement;
      if (!parent) return;
      const box = (cachedBox ??= parent.getBoundingClientRect());
      followed = performance.now();
      look((e.clientX - box.left - box.width / 2) / (innerWidth * 0.3), (e.clientY - box.top - box.height / 2) / (innerHeight * 0.4));
    };
    const glance = () => {
      const roll = Math.random();
      if (performance.now() - followed < 2200) after(700, glance);
      // Now and then it narrows, considering, and lets go.
      else if (roll < 0.22) { ease(8, 70); after(1500, () => { ease(LID_REST, 60); after(1100, glance); }); }
      else {
        if (roll < 0.6) look(-0.9, 0.35); else look(Math.random() * 2 - 1, Math.random() * 1.8 - 0.9);
        after(1100 + Math.random() * 1700, glance);
      }
    };
    // Heard first, since it measures. After the menu has leaned toward the pointer, that would work out every style twice.
    addEventListener('pointermove', follow, true);
    addEventListener('resize', clearBox, { passive: true });
    addEventListener('pointerdown', follow);
    return () => { clearTimeout(timer); clearTimeout(at.step); removeEventListener('pointermove', follow, true); removeEventListener('resize', clearBox); removeEventListener('pointerdown', follow); };
  }, [awake, chosen]);

  return (
    <>
      <span className={`dealt-eye ${chosen ? 'is-wide' : ''}`}>
        <img src={layer('eye-white')} alt="" draggable={false} />
        <span ref={ball} className="dealt-ball">
          <img src={layer('eye-iris')} alt="" draggable={false} />
          <img className="dealt-pupil" src={layer('eye-pupil')} alt="" draggable={false} />
        </span>
        {/* What it sees stays put on the surface while the eye turns beneath. */}
        <img src={layer('eye-seen')} alt="" draggable={false} />
      </span>
      {children}
      <span className="dealt-lids"><img ref={lids} src={layer('eye-lids')} alt="" draggable={false} /></span>
    </>
  );
}

/* ---- The king's candles ---- */

/** Where each wick stands on the 960 by 1280 painting. */
const WICKS = [[312, 215], [380, 271], [477, 170], [566, 260], [639, 190], [729, 231]] as const;
/** From the outside in, so the tallest burns last. */
const ORDER = [0, 5, 1, 4, 3, 2];
export const CANDLES = WICKS.length;

export function Candles({ layer, out, children }: { layer: Layer; out: number; children: ReactNode }) {
  return (
    <>
      {children}
      <i className="dealt-dusk" style={{ maskImage: `url("${layer('fire-13-fig')}")`, opacity: (out / CANDLES) * 0.62 }} />
      {WICKS.map(([x, y], i) => {
        const turn = ORDER.indexOf(i);
        return (
          <span key={i} className={`dealt-candle ${turn < out ? 'is-out' : ''}`}
            style={{ left: `${(x - 30) / 9.6}%`, top: `${(y - 140) / 12.8}%`, '--turn': turn, '--flick': `${0.9 + ((i * 37) % 10) / 14}s` } as CSSProperties}>
            <i className="dealt-halo" />
            <i className="dealt-flame"><b style={{ backgroundImage: `url("${layer('flames')}")`, backgroundPosition: `${i * 20}% 0` }} /></i>
            {turn < out && <img className="dealt-wisp" src={layer('wisp')} alt="" />}
          </span>
        );
      })}
    </>
  );
}

/* ---- The Queen's mask, the mantis's bow, the orca's leap, the sleeping dragon ---- */

/** Where each cut piece sits on its painting: left, top, width and height, in hundredths. */
const PLACES = {
  'queen-mask': [48.333, 30.469, 33.958, 39.922],
  'queen-hand': [46.458, 54.609, 12.604, 10.703],
  'mantis-bow': [37.5, 21.797, 35.521, 21.094],
  'mantis-fore': [28.021, 35.078, 18.021, 7.031],
  'mantis-upper': [29.167, 30.078, 13.958, 5.859],
  'walnut-leaves': [23.333, 16.016, 55.521, 17.891],
  'orca-sea': [19.896, 69.219, 54.896, 21.797],
  'orca-left': [0, 35.938, 34.375, 40.938],
  'orca-right': [54.062, 42.266, 45.938, 33.281],
} as const;
function Piece({ layer, name }: { layer: Layer; name: keyof typeof PLACES }) {
  const [left, top, width, height] = PLACES[name];
  return <img className="dealt-piece" style={{ left: `${left}%`, top: `${top}%`, width: `${width}%`, height: `${height}%` }} src={layer(name)} alt="" draggable={false} />;
}

/** She arrives masked, then lowers it to look at you. */
export function QueenMask({ layer, children }: { layer: Layer; children: ReactNode }) {
  return (
    <>
      {children}
      <span className="dealt-mask"><span><Piece layer={layer} name="queen-mask" /></span></span>
      <Piece layer={layer} name="queen-hand" />
    </>
  );
}

/** It plays for as long as there is sound to hear. */
export function MantisBow({ layer, playing, chosen, children }: { layer: Layer; playing: boolean; chosen: boolean; children: ReactNode }) {
  const music = useRef<HTMLSpanElement>(null);
  // Chosen, it throws one fast stroke across the strings, then finds its time again.
  useEffect(() => {
    if (!chosen) return;
    const arm = music.current?.getAnimations({ subtree: true }) ?? [];
    arm.forEach((a) => a.updatePlaybackRate(3.4));
    const settle = window.setTimeout(() => arm.forEach((a) => a.updatePlaybackRate(1)), 760);
    return () => { window.clearTimeout(settle); arm.forEach((a) => a.updatePlaybackRate(1)); };
  }, [chosen]);
  return (
    <>
      {children}
      <span ref={music} className={`dealt-music ${playing ? '' : 'is-silent'}`}>
        <span className="dealt-arm"><Piece layer={layer} name="mantis-upper" /></span>
        <span className="dealt-bow"><Piece layer={layer} name="mantis-bow" /></span>
        <span className="dealt-arm"><span className="dealt-fore"><Piece layer={layer} name="mantis-fore" /></span></span>
      </span>
    </>
  );
}

/** The violin's strings run on across the screen, and each setting sits on one. Touching a setting plucks its string. */
export function Strings({ pace, quick = false, children }: { pace: number; quick?: boolean; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [count, setCount] = useState(0);
  // Turning Sandbox on or off changes how many there are.
  useLayoutEffect(() => setCount(box.current?.querySelectorAll('.option-row').length ?? 0), [children]);
  const pluck = useCallback((i: number, reach: number, delay = 0) => {
    if (!delay && i >= 0) sfx.pluck(i);
    if (prefersReducedMotion()) return;
    const swing = [0.01, 1, -0.82, 0.66, -0.5, 0.36, -0.24, 0.14, -0.07, 0.01];
    released(box.current?.querySelectorAll<SVGPathElement>('svg path')[i]?.animate(swing.map((y) => ({ transform: `scaleY(${y * reach})` })), { duration: 620, delay }));
  }, []);
  useEffect(() => { for (let i = 0; i < count; i++) pluck(i, 1.5, (quick ? 40 + i * 24 : 230 + i * 48) * pace); }, [count, pace, quick, pluck]);
  const touched = (e: SyntheticEvent) => {
    const target = e.target as Element;
    if (!target.closest('button')) return;
    const rows = [...(box.current?.querySelectorAll('.option-row') ?? [])];
    pluck(rows.findIndex((row) => row.contains(target)), 0.9);
  };
  return (
    <div ref={box} className="dealt-strings" style={{ '--n': count } as CSSProperties} onClick={touched}>
      <div className="option-list">{children}</div>
      {Array.from({ length: count }, (_, i) => (
        <svg key={i} viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true" style={{ '--s': i } as CSSProperties}>
          <path d="M0 0C30 9 70 9 100 0" vectorEffect="non-scaling-stroke" strokeWidth={1 + i * 0.28} />
        </svg>
      ))}
    </div>
  );
}

/** What it throws up as it breaks the surface: how far across, how high, how big. */
const SPRAY = Array.from({ length: 16 }, (_, i) => ({ x: ((i * 61) % 100) - 50, y: 30 + ((i * 37) % 60), size: 0.7 + ((i * 29) % 10) / 7, wait: (i % 5) * 26 }));

/** The sea lies empty as the card lands. Then it leaps, and hangs there on its wings. */
export function OrcaLeap({ layer, children }: { layer: Layer; children: ReactNode }) {
  return (
    <>
      {SPRAY.map((d, i) => (
        <i key={i} className="dealt-spray" style={{ '--x': `${d.x * 9}%`, '--y': `${-d.y * 14}%`, '--size': d.size, '--wait': `${d.wait}ms` } as CSSProperties}><b /></i>
      ))}
      <span className="dealt-water">
        <span className="dealt-orca">
          <span className="dealt-wing is-left"><span><Piece layer={layer} name="orca-left" /></span></span>
          <span className="dealt-wing is-right"><span><Piece layer={layer} name="orca-right" /></span></span>
          {children}
        </span>
      </span>
      <span className="dealt-crown"><Piece layer={layer} name="orca-sea" /></span>
    </>
  );
}

/** Asleep, with an eye half open now and then. Leaving wakes it for one look at you. */
export function SleepingDragon({ layer, woken, children }: { layer: Layer; woken: boolean; children: ReactNode }) {
  return (
    <>
      {children}
      <span className="dealt-leaves"><Piece layer={layer} name="walnut-leaves" /></span>
      <span className={`dealt-doze ${woken ? 'is-woken' : ''}`}><img src={layer('walnut-eye')} alt="" draggable={false} /></span>
    </>
  );
}
