import { type CSSProperties, type Ref, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { House } from 'lucide-react';
import { sfx } from '../audio';
import { sendDeck } from '../deal';
import { topDialog } from '../dialogs';
import { ELEMENT_LIST } from '../game/data';
import { DECK_BY_ID, DECKS } from '../game/decks';
import { omenReward, type Profile } from '../game/progress';
import { generateSeed, seedAttunement } from '../game/rng';
import { OMENS, ROMAN } from '../game/rules';
import type { RunState } from '../game/run';
import type { DeckId, ElementType } from '../game/types';
import { prefersReducedMotion, released } from '../motion';
import { deckArtOf, ensureImages, omenArtOf, omenSceneAssets, setupArt, setupDeckAssets, unlockArtOf, whenReady } from '../preload';
import { RichEffectText, stripEffectMarkup } from './RichEffectText';
import { endsRun } from './runPlace';
import { useDrift } from './useDrift';
import './dealt.css';
import './run-setup.css';

/** Where each deck's name ends in color. */
const BRIGHT: Record<DeckId, string> = {
  vellum: '#d9a5ff', lodestone: '#ff8f7a', reliquary: '#76e0e6', marginalia: '#ff9a86', nacre: '#a6ecec', iron: '#b3a2ff', porcelain: '#9fc0ff',
};
const OMEN_LIGHT = ['#efe6cf', '#ffbf4d', '#c79bff', '#5fcdbd', '#ff6a5c', '#8fe3b4', '#c9ccd6'];

const Img = ({ name, ref }: { name: string; ref?: Ref<HTMLImageElement> }) => <img ref={ref} src={setupArt(name)} alt="" draggable={false} />;

/** The painting on a deck's back, in the parts it moves by. */
function Back({ deck, element }: { deck: DeckId; element: ElementType }) {
  switch (deck) {
    case 'iron': return <><Img name="iron-bg" /><span className="nr-glow"><Img name="iron-glow" /></span><span className="nr-bolt"><Img name="iron-star" /></span></>;
    case 'vellum': return (
      <><Img name="vellum-bg" /><span className="nr-wreath"><Img name="vellum-outer" /></span><span className="nr-wreath is-inner"><Img name="vellum-inner" /></span>
        <span className="nr-needle"><span><Img name="vellum-star" /></span></span></>
    );
    case 'lodestone': return <><Img name="lodestone-bare" />{[...ELEMENT_LIST.filter((e) => e !== element), element].map((e, i) => <span key={e} className={`nr-vein is-${e} ${e === element ? 'is-kept' : ''}`} style={{ '--i': i } as CSSProperties}><i /></span>)}</>;
    case 'reliquary': return <><Img name="reliquary-whole" /><span className="nr-dial"><Img name="reliquary-glass" /><span className="nr-glow"><Img name="reliquary-glow" /></span></span></>;
    case 'marginalia': return <><Img name="marginalia-bare" /><span className="nr-stamp"><Img name="marginalia-star" /></span></>;
    case 'nacre': return <><Img name="nacre-whole" />{[0, 1, 2].map((i) => <span key={i} className="nr-sheen"><i style={{ '--i': i } as CSSProperties} /></span>)}</>;
    case 'porcelain': return <><Img name="porcelain-bare" />{['a', 'b', 'c'].map((p, i) => <span key={p} className="nr-bloom" style={{ '--i': i } as CSSProperties}><Img name={`porcelain-${p}`} /></span>)}</>;
  }
}

const Tarnish = () => (
  <>
    <img className="nr-patina is-a" src={setupArt('patina-a')} alt="" draggable={false} />
    <img className="nr-patina is-b" src={setupArt('patina-b')} alt="" draggable={false} />
    {[[13, 0.9, 0], [25, 0.52, 3], [71, 0.66, 1], [84, 1.1, 2]].map(([x, size, wait]) => (
      <img key={x} className="nr-drip" src={setupArt('drip')} alt="" draggable={false} style={{ left: `${x}%`, '--size': size, '--wait': wait } as CSSProperties} />
    ))}
  </>
);

/** The most lines that still make each one bigger. Another line has to earn its place. */
function fit(n: number, most: number, wide: number, high: number, gap: number) {
  let best = { lines: 1, cols: n, seat: 0 };
  for (let lines = 1; lines <= most; lines++) {
    const cols = Math.ceil(n / lines);
    const seat = Math.floor(Math.min((wide - (cols - 1) * gap) / cols, ((high - (lines - 1) * gap) / lines) * 0.75, high * 0.42));
    if (seat > best.seat * 1.12) best = { lines, cols, seat };
  }
  return best;
}

interface Shown { key: number; deck: DeckId; from: DOMRect | null; seat: number }

interface RunSetupProps {
  profile: Profile;
  initialDeck: DeckId;
  initialOmen: number;
  /** The run under way, which beginning another ends. */
  replaces: RunState | null;
  pace: number;
  onBack: () => void;
  onBegin: (deck: DeckId, omen: number, seed: string) => void;
}

/** Before a run: which deck, and nothing else. The Omens wait on a screen of their own once there are any. */
export function RunSetup({ profile, initialDeck, initialOmen, replaces, pace, onBack, onBegin }: RunSetupProps) {
  const row = DECKS.filter((d) => profile.decks.includes(d.id)).map((d) => d.id);
  const reach = profile.mechanics.includes('omens') ? profile.omen : 0;
  const [at, setAt] = useState(() => Math.max(0, row.indexOf(initialDeck)));
  const deck = row[at]!;
  const [cards, setCards] = useState<Shown[]>([{ key: 1, deck, from: null, seat: at }]);
  const [screen, setScreen] = useState<'deck' | 'omens'>('deck');
  const [omen, setOmen] = useState(Math.min(initialOmen, reach));
  const [going, setGoing] = useState(false);
  /** What the Omens bring is laid out once they have been looked at, or a run was last played with one. */
  const [props, setProps] = useState(omen > 0);
  // The seed is drawn once per visit, so Lodestone's element is known before committing to it.
  const [seed] = useState(() => generateSeed());
  const attunement = seedAttunement(seed);

  const [drifts, point] = useDrift();
  const stage = useRef<HTMLDivElement>(null);
  const seats = useRef<(HTMLButtonElement | null)[]>([]);
  const flown = useRef(1);
  const wanted = useRef(at);
  const waiting = useRef<(() => void) | undefined>(undefined);
  const timers = useRef<number[]>([]);
  const later = (ms: number, act: () => void) => { timers.current.push(window.setTimeout(act, prefersReducedMotion() ? 0 : ms * pace)); };
  const quiet = () => { timers.current.forEach(clearTimeout); timers.current = []; };
  useEffect(() => () => { quiet(); waiting.current?.(); }, []);

  const chosen = DECK_BY_ID[deck];
  const top = cards[cards.length - 1]!;

  // Every painting is ready before it is asked for, one deck after another.
  useEffect(() => {
    let stopped = false;
    void (async () => {
      for (const d of DECKS) if (!stopped && profile.decks.includes(d.id)) await ensureImages(setupDeckAssets(d.id), 0);
      if (!stopped && reach) await ensureImages(omenSceneAssets(), 0);
    })();
    return () => { stopped = true; };
  }, [profile.decks, reach]);

  // The row wraps to whatever makes its decks biggest in the space this screen gives it.
  const space = useRef<HTMLSpanElement>(null);
  const [grid, setGrid] = useState({ lines: 1, cols: 7, seat: 60 });
  const count = screen === 'deck' ? row.length : OMENS.length + 1;
  useLayoutEffect(() => {
    const measure = () => {
      const el = space.current!;
      setGrid(fit(count, screen === 'deck' ? 3 : 1, el.clientWidth, el.clientHeight, parseFloat(getComputedStyle(el).columnGap)));
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [count, screen]);

  const go = (to: number) => {
    if (to === wanted.current || going) return;
    wanted.current = to;
    waiting.current?.();
    const id = row[to]!;
    waiting.current = whenReady(setupDeckAssets(id), () => {
      quiet();
      const from = seats.current[to]?.getBoundingClientRect() ?? null;
      setAt(to);
      setCards((all) => [...all.slice(-1), { key: all[all.length - 1]!.key + 1, deck: id, from, seat: to }]);
      sfx.refill();
      if (id === 'iron') [470, 680, 890].forEach((ms) => later(ms, () => sfx.uiClick()));
      if (id === 'marginalia') later(560, () => sfx.cardSelect(false));
    });
  };

  // The chosen deck rises out of the row, and the last one goes back to its own place there.
  useLayoutEffect(() => {
    if (flown.current === top.key) return;
    flown.current = top.key;
    const box = stage.current?.getBoundingClientRect();
    if (!box || prefersReducedMotion()) return;
    const away = (r: DOMRect) => `translate3d(${r.left + r.width / 2 - box.left - box.width / 2}px, ${r.top + r.height / 2 - box.top - box.height / 2}px, 0) scale(${r.width / box.width})`;
    const last = cards.length > 1 ? cards[cards.length - 2]! : null;
    const el = (key: number) => stage.current?.querySelector(`[data-card="${key}"]`);
    if (top.from) released(el(top.key)?.animate([
      { transform: `${away(top.from)} rotate(-4deg)`, easing: 'cubic-bezier(0.3, 0.05, 0.3, 1)' },
      { transform: 'translate3d(0, 0, 0) scale(1.045) rotate(1.2deg)', offset: 0.74, easing: 'cubic-bezier(0.5, 0, 0.8, 0.5)' },
      { transform: 'translate3d(0, 0, 0) scale(1) rotate(0deg)' },
    ], { duration: 460 * pace }));
    const home = last && seats.current[last.seat]?.getBoundingClientRect();
    const going = last && el(last.key);
    // Chosen again before it landed, it turns round where it is.
    const held = going ? getComputedStyle(going).transform : 'none';
    going?.getAnimations().forEach((trip) => { if (!(trip instanceof CSSAnimation)) trip.cancel(); });
    if (going && home) going.animate([{ transform: held }, { transform: away(home) }], { duration: 340 * pace, easing: 'cubic-bezier(0.5, 0, 0.3, 1)', fill: 'forwards' });
  });

  const bind = (level: number) => {
    if (going || level === omen || level > reach) return;
    quiet();
    setOmen(level);
    sfx.cardSelect(level > 0);
    if (level === 6) later(230, () => { sfx.uiClick(); sfx.refuse(); });
  };

  const show = (next: 'deck' | 'omens') => {
    waiting.current?.();
    wanted.current = at;
    waiting.current = whenReady(next === 'omens' ? omenSceneAssets() : [], () => {
      sfx.sheet(next === 'omens', false);
      if (next === 'omens') setProps(true);
      setScreen(next);
    });
  };

  /** The deck goes ahead to the table, and deals the hand there. */
  const begin = () => {
    if (going) return;
    quiet();
    waiting.current?.();
    sfx.slip();
    const body = stage.current?.querySelector<HTMLElement>('.is-top .nr-body');
    if (body) sendDeck(body, pace);
    setGoing(true);
    onBegin(deck, omen, seed);
  };

  const step = (by: number) => {
    if (screen === 'deck') go((wanted.current + by + row.length) % row.length);
    else bind(Math.max(0, Math.min(reach, omen + by)));
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (going || topDialog() || e.ctrlKey || e.altKey || e.metaKey) return;
      const by = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      const down = { ArrowDown: grid.cols, ArrowUp: -grid.cols }[e.key];
      if (by) { e.preventDefault(); step(by); }
      if (down && screen === 'deck') { e.preventDefault(); if (row[wanted.current + down]) go(wanted.current + down); }
      if (e.key === 'Escape') {
        e.preventDefault();
        if (screen === 'omens') show('deck');
        else { sfx.uiClick(); onBack(); }
      }
      // Enter does the screen's one thing from wherever the last choice left the focus.
      if (e.key === 'Enter' && !(e.target as Element).closest?.('.nr-home, .nr-do, .nr-omen')) { e.preventDefault(); if (screen === 'deck') begin(); else show('deck'); }
    };
    // Ahead of the game's own keys, which would move the focus instead.
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  });

  // The card leans toward the pointer, and the cloth moves the other way.
  const lean = (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse' || prefersReducedMotion()) return;
    point(e.clientX / innerWidth * 2 - 1, e.clientY / innerHeight * 2 - 1);
  };
  const swipe = useRef<number | null>(null);
  const swiped = (e: React.PointerEvent) => {
    const d = swipe.current === null ? 0 : e.clientX - swipe.current;
    swipe.current = null;
    if (Math.abs(d) >= 40) step(d < 0 ? 1 : -1);
  };

  /** One Omen's scene at a time, however many rules it brings. */
  const on = (...levels: number[]) => ({ 'data-on': levels.includes(omen), style: { '--late': 0 } as CSSProperties });
  const said = OMENS[omen - 1];
  const reward = omen ? omenReward(omen) : undefined;
  const opens = reward && !(reward.kind === 'curio' ? profile.curios : profile.decks as string[]).includes(reward.id) ? reward : undefined;

  return (
    <section className={`new-run on-${screen} ${going ? 'is-dealing' : ''}`} aria-label="New Run" onPointerMove={lean}
      style={{ '--seat': `${grid.seat}px`, '--lines': grid.lines, '--cols': grid.cols, '--bright': screen === 'omens' ? OMEN_LIGHT[omen] : BRIGHT[deck] } as CSSProperties}>
      <span className="nr-space" ref={space} />
      <div className="nr-place">
        <div className="nr-rooms">
          {cards.map((c, i) => <div key={c.key} className={cards.length === 1 && i === 0 ? 'nr-room' : 'dealt-sweep'}><div><Img ref={drifts} name={`${c.deck}-room`} /></div></div>)}
        </div>
        <div className="nr-day" data-on={!omen || omen === 3 || omen === 6} />
        <div className="nr-night" {...on(1, 2, 4, 5)} />
        <div className="nr-red" {...on(4)}><i /><b /></div>
        <div className="nr-green" {...on(5)} />
        {props && <><div className="nr-stage">
          <div className="nr-moon" {...on(4)}><Img name="moon" /></div>
          <div className="nr-shade is-a" {...on(2)}><Img name="shade-a" /></div>
          <div className="nr-shade is-b" {...on(2)}><Img name="shade-b" /></div>
        </div>
        <div className="nr-wave" {...on(5)}><span><Img name="wave" /></span></div></>}

        <div className="nr-stage is-front" ref={stage} onPointerDown={(e) => { swipe.current = e.clientX; }} onPointerUp={swiped}>
          {cards.map((c) => (
            <div key={c.key} data-card={c.key} className={`nr-flight ${c === top ? 'is-top' : 'is-last'}`}>
              <span ref={drifts} className="nr-body">
                <span className="nr-face"><Back deck={c.deck} element={attunement} />
                  {props && c === top && <><span className="nr-tarnish" {...on(3)}><Tarnish /></span>
                    <span className="nr-lit is-dark" {...on(1, 2, 5)} /><span className="nr-lit is-warm" {...on(1)} /><span className="nr-lit is-red" {...on(4)} /><span className="nr-lit is-green" {...on(5)} /></>}
                </span>
                <span className="dealt-varnish"><i /></span>
              </span>
            </div>
          ))}
          {props && <><div className="nr-chains" key={top.key} {...on(6)}>
            <span className="nr-links is-shadow"><Img name="chains-shadow" /></span><span className="nr-links"><Img name="chains" /></span><span className="nr-lock"><Img name="lock" /></span>
          </div>
          <div className="nr-candle" {...on(1)}><b /><Img name="candle-dish" /><i><Img name="flame" /></i></div>
          <div className="nr-swell" {...on(5)}><span><Img name="swell" /></span></div></>}
        </div>

        {screen === 'deck' ? (
          <>
            <div className="nr-words">
              <div className="nr-about" role="status" key={at}><h1>{chosen.name.replace(' Deck', '')}</h1><p><RichEffectText text={deck === 'lodestone' ? `${chosen.rule}\nThis run: {e:${attunement}}` : chosen.rule} /></p></div>
              <div className="nr-acts">
                <button type="button" className="nr-do is-next" aria-describedby={replaces ? 'setup-replace' : undefined} onClick={begin}>Begin</button>
                {reach > 0 && <button type="button" className="nr-omen" onClick={() => show('omens')}>{said ? <><img src={omenArtOf(said.level)} alt="" />{said.name}</> : 'Omens'}</button>}
                {replaces && <p className="nr-note" id="setup-replace">{endsRun(replaces)}</p>}
              </div>
            </div>
            <div className="nr-row" role="group" aria-label="Decks" key="decks">
              {row.map((id, i) => (
                <button key={id} type="button" ref={(el) => { seats.current[i] = el; }} aria-pressed={at === i} aria-label={DECK_BY_ID[id].name} onClick={() => go(i)}><img src={deckArtOf(id)} alt="" draggable={false} /></button>
              ))}
            </div>
          </>
        ) : (
          <>
            <div className="nr-words">
              <div className="nr-about" role="status" key={omen}>
                <h1>{said ? said.name : 'No Omen'}</h1>
                {said ? <p><RichEffectText text={said.rule} /></p> : <p>The run as it is</p>}
                {omen > 1 && <ul className="nr-also">{OMENS.slice(0, omen - 1).map((o) => <li key={o.level}><b>{ROMAN[o.level]}</b><span><RichEffectText text={o.rule} /></span></li>)}</ul>}
                {opens && <p className="nr-opens"><img src={unlockArtOf(opens)} alt="" />Win to open {opens.name}</p>}
              </div>
              <div className="nr-acts"><button type="button" className="nr-do is-next" onClick={() => show('deck')}>Done</button></div>
            </div>
            <div className="nr-row is-omens" role="group" aria-label="Omens" key="omens">
              <button type="button" aria-pressed={!omen} onClick={() => bind(0)}><span>None</span></button>
              {OMENS.map((o) => o.level <= reach
                ? <button key={o.level} type="button" aria-pressed={omen === o.level} aria-label={`Omen ${ROMAN[o.level]}, ${o.name}. ${stripEffectMarkup(o.rule)}`} onClick={() => bind(o.level)}><img src={omenArtOf(o.level)} alt="" draggable={false} /><b>{ROMAN[o.level]}</b></button>
                : <button key={o.level} type="button" disabled aria-label={`Win at Omen ${ROMAN[o.level - 1]} to open this`}><img src={setupArt('omen-cover')} alt="" draggable={false} /></button>)}
            </div>
          </>
        )}
        <button type="button" className="nr-home" aria-label="Home" onClick={() => { sfx.uiClick(); onBack(); }}><House size={26} /></button>
      </div>

    </section>
  );
}
