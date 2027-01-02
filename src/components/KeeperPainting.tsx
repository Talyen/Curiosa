import { memo, useEffect, useRef } from 'react';
import { keeperHears, tellKeeper } from '../keeper';
import { type Act, KEEPER_EYE, keeperLayer, keeperPlace, MAGPIE, type Part } from '../keepers';
import { GLIDE, prefersReducedMotion, released } from '../motion';
import './keepers.css';

const px = (n: number) => `calc(var(--unit) * ${n})`;
const around = (pivot?: [number, number]) => (pivot ? { transformOrigin: `${pivot[0] / 16}% ${pivot[1] / 12}%` } : undefined);
/** Goods and the player's own things, which are worth a look. */
const WORTH = '.shop-offer, .carried-spot, .shop-reroll, .opening-thing';

const moves = (act: Act, unit: number): Keyframe[] => act.steps.map(([offset, x, y, turn, scale = 1, opacity]) => ({
  offset, easing: GLIDE, transform: `translate(${x * unit}px, ${y * unit}px) rotate(${turn}deg) scale(${scale})`, ...(opacity === undefined ? {} : { opacity }),
}));

/** The nth number of an even scatter between 0 and 1, the same on every visit. */
const strew = (n: number, by: number) => (n * by) % 1;

function Mote({ n, area: [left, top, width, height] }: { n: number; area: [number, number, number, number] }) {
  const size = 8 + strew(n + 1, 0.382) * 12;
  const time = 9 + strew(n + 1, 0.29) * 9;
  return (
    <i className="keeper-mote" style={{
      left: px(left + strew(n + 1, 0.618) * width), top: px(top + strew(n + 1, 0.755) * height), width: px(size), height: px(size),
      animationDuration: `${time}s`, animationDelay: `${-strew(n + 1, 0.57) * time}s`,
      ['--drift' as string]: px(-70 + strew(n + 1, 0.445) * 170), ['--rise' as string]: px(-60 - strew(n + 1, 0.71) * 150),
    }} />
  );
}

/** Outermost it looks, then it acts, then it idles, so no two move the same element. */
function Piece({ part }: { part: Part }) {
  const { layer, within } = part;
  const [left, top, width, height] = layer ? keeperPlace(layer) : [0, 0, 0, 0];
  const inside = (
    <>
      {layer && <img src={keeperLayer(layer)} alt="" decoding="sync" draggable={false} style={{ left: `${left}%`, top: `${top}%`, width: `${width}%`, height: `${height}%` }} />}
      {part.motes && Array.from({ length: part.motes }, (_, n) => <Mote key={n} n={n} area={part.area!} />)}
      {part.parts?.map((p, i) => <Piece key={i} part={p} />)}
    </>
  );
  if (within) return <span style={{ clipPath: `circle(${px(within[2])} at ${px(within[0])} ${px(within[1])})` }}>{inside}</span>;
  const own = part.idle ? <span className={`is-magpie-${part.idle}`} style={{ ...around(part.pivot), ...(part.behind ? { animationDelay: `${-part.behind}s` } : {}) }}>{inside}</span> : inside;
  const acting = part.acts ? <span data-acts={JSON.stringify(part.acts)} style={{ ...around(part.pivot), opacity: part.rest }}>{own}</span> : own;
  return part.look ? <span className="keeper-look" data-look={part.look.join()} style={around(part.pivot)}>{acting}</span> : acting;
}

/** The shopkeeper, in layers. It breathes, looks at what the player is looking at, and answers each deal. */
export const KeeperPainting = memo(function KeeperPainting({ className }: { className: string }) {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = root.current;
    const shop = host?.closest('.shop-felt, .opening-room');
    if (!host || !shop || prefersReducedMotion()) return;
    const looking = [...host.querySelectorAll<HTMLElement>('[data-look]')].map((el) => ({ el, by: el.dataset.look!.split(',').map(Number) as [number, number?] }));
    const acting = [...host.querySelectorAll<HTMLElement>('[data-acts]')].map((el) => ({ el, acts: JSON.parse(el.dataset.acts!) as NonNullable<Part['acts']> }));
    let at: Element | null = null;
    let rest = 0;
    const turn = (thing: Element | null) => {
      if (thing === at) return;
      at = thing;
      let [x, y] = [0, 0];
      if (thing) {
        const [me, it] = [host.getBoundingClientRect(), thing.getBoundingClientRect()];
        const [dx, dy] = [it.left + it.width / 2 - me.left - me.width * KEEPER_EYE[0], it.top + it.height / 2 - me.top - me.height * KEEPER_EYE[1]];
        const far = Math.hypot(dx, dy) || 1;
        [x, y] = [dx / far, dy / far];
      }
      for (const { el, by } of looking) {
        // Looking down turns it toward whichever side the thing is on.
        el.style.rotate = `${by[0] * y * (x < 0 ? -1 : 1)}deg`;
        if (by[1]) el.style.scale = thing ? `${by[1]}` : '1';
      }
    };
    const watch = (e: Event) => {
      const thing = (e.target as Element).closest?.(WORTH);
      window.clearTimeout(rest);
      if (thing) turn(thing);
      else rest = window.setTimeout(() => turn(null), 500);
    };
    const hush = keeperHears((cue) => {
      const unit = host.clientWidth / 1600;
      // Every place is read before anything moves, or the browser would lay the shop out again for each piece.
      const answers = acting.flatMap(({ el, acts }) => {
        const act = acts[cue];
        return act ? [{ el, act, from: getComputedStyle(el).transform }] : [];
      });
      for (const { el, act, from } of answers) {
        // A new answer takes over from the last, from wherever that had got to.
        el.getAnimations().forEach((a) => a.cancel());
        const frames = moves(act, unit);
        if (from !== 'none' && !act.late) frames[0]!.transform = from;
        released(el.animate(frames, { duration: act.ms, delay: act.late, easing: 'linear' }));
      }
    });
    shop.addEventListener('pointerover', watch);
    shop.addEventListener('pointerdown', watch);
    shop.addEventListener('focusin', watch);
    tellKeeper('greet');
    return () => {
      hush();
      window.clearTimeout(rest);
      shop.removeEventListener('pointerover', watch);
      shop.removeEventListener('pointerdown', watch);
      shop.removeEventListener('focusin', watch);
    };
  }, []);

  return (
    <div ref={root} className={`keeper-painting ${className}`} aria-hidden="true">
      <div className="keeper-scene">{MAGPIE.map((p, i) => <Piece key={i} part={p} />)}</div>
    </div>
  );
});
