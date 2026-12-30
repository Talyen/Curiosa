import { type CSSProperties, type PointerEvent, type WheelEvent, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { HeldWords } from '../components/CabinetCloseup';
import { prefersReducedMotion } from '../motion';
import { type BrowserProps, lookOf } from './CollectionLab';

/** How many stand in sight behind the front one. */
const BEHIND = 6;
/** A longer way than this starts partway, so a jump across the box is still only a riffle. */
const RIFFLE = 9;

const between = (low: number, n: number, high: number) => Math.max(low, Math.min(high, n));

const fade = (el: Element | null | undefined, to: number) => {
  if (el instanceof HTMLElement) el.style.opacity = String(between(0, to, 1));
};

/** The Curios stand one behind another. Pulling the front one down brings up the next. */
export function CardBox({ list, at, onAt, indexing }: BrowserProps) {
  const [mid, setMid] = useState(at);
  /** The one that has come to rest in front, which is the one spoken of. */
  const [rest, setRest] = useState(at);
  const [size, setSize] = useState({ width: 0, peek: 0 });
  const areaRef = useRef<HTMLDivElement>(null);
  const cardsRef = useRef(new Map<number, HTMLElement>());
  /** Where the box is open, in cards and parts of a card, and how fast that is changing. */
  const pos = useRef(at);
  const speed = useRef(0);
  const goal = useRef(at);
  const frame = useRef(0);
  const drag = useRef<{ id: number; x: number; y: number; from: number; last: number; time: number; pulling: boolean } | null>(null);
  const pulled = useRef(false);

  useLayoutEffect(() => {
    const box = areaRef.current!;
    const measure = () => {
      const [w, h] = [box.clientWidth, box.clientHeight];
      const peek = between(20, h * 0.062, 46);
      setSize({ width: Math.floor(Math.min(w, (h - peek * BEHIND * 0.86) * 0.75)), peek });
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(box);
    return () => watch.disconnect();
  }, []);

  const pose = () => {
    const height = size.width / 0.75;
    // What it says goes as soon as it starts to move, and never lies over a card on its way past.
    fade(areaRef.current?.nextElementSibling, 1 - Math.abs(pos.current - rest) * 3.2);
    cardsRef.current.forEach((el, i) => {
      const d = i - pos.current;
      const [stock, shade] = [el.children[1] as HTMLElement, el.children[2] as HTMLElement];
      if (d >= 0) {
        // Each stands a little farther off, so a little smaller and closer to the one before it.
        const up = size.peek * d * (1 - d * 0.022);
        el.style.transformOrigin = '';
        el.style.transform = `translateY(${-up}px) scale(${1 - d * 0.026})`;
        el.style.opacity = String(between(0, BEHIND + 1 - d, 1));
        stock.style.opacity = String(between(0, d * 2.4 - 0.2, 1));
        shade.style.opacity = String(between(0, (d - 1) * 0.12, 0.7));
      } else {
        const t = Math.min(1, -d);
        el.style.transformOrigin = '50% 100%';
        el.style.transform = `translateY(${t * t * height * 0.42}px) rotateX(${-t * 84}deg)`;
        el.style.opacity = String(between(0, (1 - t) * 4, 1));
        stock.style.opacity = '0';
        shade.style.opacity = String(t * 0.6);
      }
      el.style.visibility = d < -0.99 || d > BEHIND + 0.99 ? 'hidden' : '';
    });
  };
  useLayoutEffect(pose);

  const run = () => {
    cancelAnimationFrame(frame.current);
    let then = performance.now();
    const step = (time: number) => {
      // A spring that doesn't overshoot, in small steps so a slow frame can't upset it.
      let left = Math.min(0.05, Math.max(0, (time - then) / 1000));
      then = time;
      while (left > 0) {
        const dt = Math.min(left, 0.004);
        speed.current += ((goal.current - pos.current) * 210 - speed.current * 28) * dt;
        pos.current += speed.current * dt;
        left -= dt;
      }
      const away = Math.abs(goal.current - pos.current);
      const done = away < 0.002 && Math.abs(speed.current) < 0.02;
      if (done) { pos.current = goal.current; speed.current = 0; }
      if (away < 0.12) setRest(goal.current);
      setMid(Math.round(pos.current));
      poseNow.current();
      if (!done) frame.current = requestAnimationFrame(step);
    };
    frame.current = requestAnimationFrame(step);
  };
  const poseNow = useRef(pose);
  poseNow.current = pose;

  useEffect(() => {
    goal.current = at;
    if (prefersReducedMotion() || indexing) {
      cancelAnimationFrame(frame.current);
      pos.current = at;
      speed.current = 0;
      setMid(at);
      setRest(at);
      poseNow.current();
      return;
    }
    const way = at - pos.current;
    if (Math.abs(way) > RIFFLE) pos.current = at - Math.sign(way) * RIFFLE;
    if (!drag.current?.pulling) run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at]);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const reach = () => Math.max(90, size.width * 0.62);
  const settle = (to: number) => {
    const next = between(0, Math.round(to), list.length - 1);
    goal.current = next;
    onAt(next);
    run();
  };
  const handleDown = (e: PointerEvent) => {
    pulled.current = false;
    if (e.button === 0) drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, from: pos.current, last: pos.current, time: e.timeStamp, pulling: false };
  };
  const handleMove = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const [x, y] = [e.clientX - d.x, e.clientY - d.y];
    if (!d.pulling) {
      if (Math.hypot(x, y) < 8) return;
      d.pulling = pulled.current = true;
      d.from = pos.current;
      cancelAnimationFrame(frame.current);
      speed.current = 0;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    // Down or left brings up the next, whichever way the thumb is going.
    const by = Math.abs(y) >= Math.abs(x) ? y : -x;
    let to = d.from + by / reach();
    if (to < 0) to /= 4;
    if (to > list.length - 1) to = list.length - 1 + (to - list.length + 1) / 4;
    const gap = Math.max(1, e.timeStamp - d.time) / 1000;
    speed.current = speed.current * 0.6 + ((to - d.last) / gap) * 0.4;
    d.last = pos.current = to;
    d.time = e.timeStamp;
    setMid(Math.round(to));
    pose();
  };
  const handleUp = (e: PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d?.pulling) return;
    if (e.timeStamp - d.time > 80) speed.current = 0;
    speed.current = between(-24, speed.current, 24);
    // A short pull is enough to mean the next one.
    const way = pos.current - d.from;
    const to = pos.current + speed.current * 0.13;
    settle(Math.abs(way) > 0.2 && Math.round(to) === Math.round(d.from) ? Math.round(d.from) + Math.sign(way) : to);
  };
  const wheel = useRef(0);
  const handleWheel = (e: WheelEvent) => {
    wheel.current += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (Math.abs(wheel.current) < 50) return;
    settle(goal.current + Math.sign(wheel.current));
    wheel.current = 0;
  };

  const spoken = list[rest]!;
  const [low, high] = [Math.max(0, mid - 2), Math.min(list.length - 1, mid + BEHIND + 1)];
  return (
    <div className="lab-stage" onWheel={handleWheel} onPointerDown={handleDown} onPointerMove={handleMove} onPointerUp={handleUp} onPointerCancel={handleUp} onClickCapture={(e) => { if (pulled.current) { e.stopPropagation(); pulled.current = false; } }}>
      <div className="box-area" ref={areaRef} style={{ '--card': `${size.width}px`, '--peek': `${size.peek}px` } as CSSProperties}>
        {list.slice(low, high + 1).map((p, n) => {
          const i = low + n;
          const drawn = Math.abs(i - mid) < 2;
          return (
            <button
              key={p.id}
              ref={(el) => { if (el) cardsRef.current.set(i, el); else cardsRef.current.delete(i); }}
              type="button"
              className={`box-card ${p.found ? '' : 'is-locked'}`}
              style={{ ...lookOf(p), zIndex: list.length - i }}
              aria-label={p.found ? p.name : `${p.name}, not yet found`}
              aria-current={i === at || undefined}
              tabIndex={i === at ? 0 : -1}
              onClick={() => { if (i !== at) onAt(i); }}
            >
              <span className="box-art cabinet-under">{drawn && <img src={p.src} alt="" decoding="sync" draggable={false} />}</span>
              <span className="box-stock"><span className="box-name">{p.name}</span>{p.opens && <span className="box-set">{p.setName}</span>}</span>
              <span className="box-shade" />
            </button>
          );
        })}
      </div>
      <HeldWords key={spoken.id} piece={spoken} />
    </div>
  );
}
