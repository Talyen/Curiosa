import { type CSSProperties, useEffect, useLayoutEffect, useRef } from 'react';
import { climbOf, climbValue, reachOf, tempoOf } from '../climb';
import { ARRIVE, GLIDE, prefersReducedMotion } from '../motion';

const DIVE = 'cubic-bezier(0.6, 0, 0.9, 0.5)';

const middle = (el: Element) => {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
};

/**
 * Power, struck by Mult and then by any affinity, climbing to the hand's total. It takes Power's place on the felt,
 * so one number stays in view from the count to the hit. `pace` stretches time, and may change part way.
 */
export function ScoreClimb({ power, mult, elementalMult, total, pace }: {
  power: number;
  mult: number;
  elementalMult: number;
  total: number;
  pace: number;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const moving = useRef<Animation[]>([]);
  const burst = useRef<HTMLSpanElement>(null);
  /** A bigger hit stands taller, and goes on growing past ten thousand. */
  const reach = reachOf(total);
  const { surge } = climbOf(elementalMult, total);
  const tempo = tempoOf(total);

  useLayoutEffect(() => {
    const el = ref.current;
    const math = el?.parentElement?.querySelector('.eq-math');
    const source = math?.querySelector('.is-power > .eq-value');
    const striker = math?.querySelector('.is-mult > .eq-value');
    if (!el || !math || !source || !striker || prefersReducedMotion()) return;
    const climb = climbOf(elementalMult, total);
    const { hits, end } = climb;
    const affinity = hits.length > 1 ? math.querySelector('.eq-element') : null;
    const layers = [...el.children] as HTMLElement[];
    const values = affinity ? [power, power * mult, total] : [power, total];
    const write = (ms: number) => {
      const text = climbValue(climb, values, ms).toLocaleString();
      for (const layer of layers) if (layer.textContent !== text) layer.textContent = text;
    };

    // Measured before anything moves.
    const rest = middle(el);
    const from = middle(source);
    const grown = math.getBoundingClientRect().width / (math as HTMLElement).offsetWidth;
    const small = grown * parseFloat(getComputedStyle(source).fontSize) / parseFloat(getComputedStyle(el).fontSize);
    const at = (ms: number) => ms / end;
    const first = hits[0]!;
    const second = hits[1];
    const run = (target: Element, frames: Keyframe[], duration = end, delay = 0) => {
      const a = target.animate(frames, { duration, delay, fill: 'both' });
      moving.current.push(a);
      return a;
    };

    const start = `translate(${from.x - rest.x}px, ${from.y - rest.y}px) scale(${small})`;
    const kicked = `translate(0, 0) scale(${small * 1.22})`;
    // A resisted total is knocked back. Any other leaps.
    const leap = total < power * mult ? 0.7 : 1.2;
    const main = run(el, [
      { transform: start, easing: GLIDE },
      { transform: `translate(0, 0) scale(${small})`, offset: at(first.at), easing: ARRIVE },
      { transform: kicked, offset: at(first.at + 80), easing: GLIDE },
      ...(second
        ? [
            { transform: 'translate(0, 0) scale(0.84)', offset: at(second.at), easing: ARRIVE },
            { transform: `translate(0, 0) scale(${leap})`, offset: at(second.at + 130), easing: GLIDE },
            { transform: 'translate(0, 0) scale(1)', offset: at(second.at + 330) },
          ]
        : [
            { transform: 'translate(0, 0) scale(1.1)', offset: at(first.at + 375), easing: GLIDE },
            { transform: 'translate(0, 0) scale(1)', offset: at(first.at + 460) },
          ]),
      ...(surge
        ? [
            { transform: 'translate(0, 0) scale(1)', offset: at(surge), easing: ARRIVE },
            { transform: 'translate(0, 0) scale(1.24)', offset: at(surge + 90), easing: GLIDE },
            { transform: 'translate(0, 0) scale(1)', offset: at(surge + 300) },
          ]
        : []),
      { transform: 'translate(0, 0) scale(1)' },
    ]);
    if (surge && burst.current) {
      run(burst.current, [
        { transform: 'scale(0.3) rotate(-8deg)', opacity: 0, easing: ARRIVE },
        { transform: 'scale(1) rotate(0deg)', opacity: 1, offset: 0.3, easing: 'linear' },
        { transform: 'scale(1.2) rotate(8deg)', opacity: 0 },
      ], end - surge, surge);
    }

    // Blue turns rose where Mult lands, then gold. Each color goes once the next has covered it, so none shows at the edges.
    const rose = [at(first.at), at(first.at + 110)] as const;
    const gold = second ? ([at(second.at), at(second.at + 120)] as const) : ([at(first.at + 120), at(first.at + 340)] as const);
    const shown = (inn: readonly [number, number] | null, out: number | null): Keyframe[] => [
      { opacity: inn ? 0 : 1 },
      ...(inn ? [{ opacity: 0, offset: inn[0] }, { opacity: 1, offset: inn[1] }] : []),
      ...(out === null ? [] : [{ opacity: 1, offset: out }, { opacity: 0, offset: out }]),
      { opacity: out === null ? 1 : 0 },
    ];
    run(layers[0]!, shown(null, rose[1]));
    run(layers[1]!, shown(rose, gold[1]));
    run(layers[2]!, shown(gold, null));

    // Each multiplier draws back a little, then drives into the number.
    const strike = (el: Element, land: number, aside = { x: 0, y: 0 }) => {
      const c = middle(el);
      // The numbers have grown together, so a distance across the felt is shorter among them.
      const by = (x: number, y: number) => `translate(${x / grown}px, ${y / grown}px)`;
      const to = by(rest.x - c.x, rest.y - c.y);
      const waiting = `${by(aside.x, aside.y)} scale(1)`;
      const waits = land > first.at;
      const t = (before: number) => 1 - before / land;
      run(el, [
        { transform: 'translate(0, 0) scale(1)', opacity: 1, easing: GLIDE },
        ...(waits ? [{ transform: waiting, opacity: 1, offset: first.at / land }, { transform: waiting, opacity: 1, offset: t(205), easing: GLIDE }] : []),
        { transform: `${by(aside.x + 8, aside.y)} scale(1)`, opacity: 1, offset: t(113), easing: DIVE },
        { transform: `${to} scale(0.7)`, opacity: 1, offset: t(8) },
        { transform: `${to} scale(0.5)`, opacity: 0 },
      ], land);
    };
    strike(striker, first.at);
    if (affinity && second) {
      // The second waits clear of the number growing beside it, or under it on a table too narrow for both.
      write(second.at);
      const box = affinity.getBoundingClientRect();
      const c = middle(affinity);
      const aside = Math.max(0, rest.x + el.offsetWidth * Math.max(0.84, small * 1.22) / 2 + 8 - box.left);
      strike(affinity, second.at, aside <= window.innerWidth - 16 - box.right
        ? { x: aside, y: rest.y - c.y }
        : { x: rest.x - c.x, y: rest.y - c.y + (el.offsetHeight + box.height) / 2 });
    }

    write(0);
    // The figures follow the movement's own clock, so a hurried count stays in step with it.
    let raf = 0;
    const tick = () => {
      const ms = Number(main.currentTime ?? end);
      write(ms);
      if (ms < end) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      moving.current.forEach((a) => a.cancel());
      moving.current = [];
    };
    // Runs once for each hand, as its count closes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    moving.current.forEach((a) => { a.playbackRate = 1 / (pace * tempo); });
  }, [pace, tempo]);

  const text = total.toLocaleString();
  return (
    <>
    {surge && <span ref={burst} className="eq-surge" aria-hidden="true" />}
    <span ref={ref} className="eq-total" data-score-total style={{ '--reach': reach.toFixed(2), '--digits': text.length } as CSSProperties}>
      <span className="is-power" aria-hidden="true">{text}</span>
      <span className="is-mult" aria-hidden="true">{text}</span>
      <span className="is-gold">{text}</span>
    </span>
    </>
  );
}
