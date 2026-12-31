import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from 'react';
import { sfx } from '../audio';
import { quitGame } from '../device';
import { getRankShort } from '../game/pokerEngine';
import { hasRunChoices, type Profile } from '../game/progress';
import type { RunState } from '../game/run';
import type { CardSpec, DeckId, ElementType } from '../game/types';
import { prefersReducedMotion } from '../motion';
import { collectionAssets, ensureImages, menuArt, runAssets, setupAssets } from '../preload';
import { Candles, MantisBow, OrcaLeap, QueenMask, SleepingDragon } from './DealtMoments';
import { ElementSvg } from './FantasyArt';
import { elementVars } from './PlayingCard';
import { useDrift } from './useDrift';
import './menu.css';
import './dealt.css';
import './title.css';

type TitleId = 'continue' | 'new' | 'collection' | 'guide' | 'options' | 'quit';

interface MainMenuProps {
  profile: Profile;
  mainRun: RunState | null;
  lastChoice: { deck: DeckId; omen: number };
  /** Which card is out as the title is laid, when the one before it belongs to a place just left. */
  from?: TitleId;
  /** 1 is ordinary speed, and less is faster. */
  pace: number;
  silent: boolean;
  onResume: (run: RunState) => void;
  onOpenNewRun: () => void;
  onOpenCollection: () => void;
  onOpenHowToPlay: () => void;
  onOpenOptions: () => void;
}

interface TitleCard {
  id: TitleId; name: string; card: [CardSpec['rank'], ElementType];
  deep: string; bright: string; pale: string;
  /** How far the figure steps out of its card, and the point it stands on. */
  rise: number; foot: string;
}
/** The choices are a hand. Those that open a dealt screen are the same cards it is dealt from. */
const CARDS: readonly TitleCard[] = [
  { id: 'continue', name: 'Continue', card: [14, 'frost'], deep: '#0d4f86', bright: '#8fdcff', pale: '#f3fcff', rise: 1.15, foot: '50% 82%' },
  { id: 'new', name: 'New Run', card: [14, 'nature'], deep: '#7c6320', bright: '#f0d58c', pale: '#fffbea', rise: 1.06, foot: '58% 80%' },
  { id: 'collection', name: 'Collection', card: [2, 'fire'], deep: '#a3200f', bright: '#ffb08a', pale: '#fff1e6', rise: 1.09, foot: '58% 41%' },
  { id: 'guide', name: 'How to Play', card: [12, 'arcane'], deep: '#5a2fae', bright: '#d3a8ff', pale: '#fbf1ff', rise: 1.24, foot: '50% 100%' },
  { id: 'options', name: 'Options', card: [11, 'nature'], deep: '#1c7a45', bright: '#bdf08a', pale: '#fbffe6', rise: 1.2, foot: '48% 70%' },
  { id: 'quit', name: 'Quit', card: [13, 'fire'], deep: '#8d101c', bright: '#ff9a72', pale: '#fff0dc', rise: 1.08, foot: '0% 100%' },
];
const artOf = (c: TitleCard) => `${c.card[1]}-${c.card[0]}`;
/** A tapped card is drawn out of the hand before the screen that is made of it opens. */
const DRAWN_MS = 260;

function Figure({ id, picture, silent, awake }: { id: TitleId; picture: ReactNode; silent: boolean; awake: boolean }) {
  switch (id) {
    case 'continue': return <OrcaLeap layer={menuArt}>{picture}</OrcaLeap>;
    case 'new': return <SleepingDragon layer={menuArt} woken={false}>{picture}</SleepingDragon>;
    case 'collection': return <span className="title-crane">{picture}</span>;
    case 'guide': return <QueenMask layer={menuArt}>{picture}</QueenMask>;
    case 'options': return <MantisBow layer={menuArt} playing={awake && !silent} chosen={false}>{picture}</MantisBow>;
    case 'quit': return <Candles layer={menuArt} out={0}>{picture}</Candles>;
  }
}

/** The title is a hand of cards, one to each choice. Choosing one draws it out, and the room becomes its painting. */
export function MainMenu({ profile, mainRun, lastChoice, from, pace, silent, onResume, onOpenNewRun, onOpenCollection, onOpenHowToPlay, onOpenOptions }: MainMenuProps) {
  const cards = CARDS.filter(({ id }) => (id === 'continue' ? mainRun : id === 'quit' ? quitGame : true));
  const [chosen, setChosen] = useState<TitleId | undefined>(from);
  const at = Math.max(0, cards.findIndex(({ id }) => id === chosen));
  const item = cards[at]!;
  /** Which card lies on top. It changes once the chosen one is clear of the others. */
  const [over, setOver] = useState(item.id);
  const [rooms, setRooms] = useState([{ key: 0, item }]);
  const last = rooms.at(-1)!;
  if (last.item.id !== item.id) setRooms([...rooms.slice(-3), { key: last.key + 1, item }]);
  const [drifts, point] = useDrift();
  const lean = useRef<HTMLDivElement>(null);
  const names = useRef<(HTMLButtonElement | null)[]>([]);
  const opening = useRef(0);
  useEffect(() => () => window.clearTimeout(opening.current), []);
  useEffect(() => {
    const timer = window.setTimeout(() => setOver(item.id), prefersReducedMotion() ? 0 : 150 * pace);
    return () => window.clearTimeout(timer);
  }, [item.id, pace]);

  /** What it leads to is fetched as soon as it is chosen. */
  const ready = (id: TitleId) => {
    if (id === 'continue' && mainRun) void ensureImages(runAssets(mainRun));
    if (id === 'new' && hasRunChoices(profile)) void ensureImages(setupAssets(lastChoice.deck, lastChoice.omen));
    if (id === 'collection') void ensureImages(collectionAssets());
  };
  const pick = (id: TitleId) => {
    ready(id);
    if (id === item.id) return;
    window.clearTimeout(opening.current);
    setChosen(id);
    sfx.refill();
  };
  const press = (id: TitleId) => {
    const drawn = id === item.id;
    pick(id);
    sfx.uiClick();
    const go = {
      continue: () => { if (mainRun) onResume(mainRun); },
      new: onOpenNewRun, collection: onOpenCollection, guide: onOpenHowToPlay, options: onOpenOptions,
      quit: () => quitGame?.(),
    }[id];
    window.clearTimeout(opening.current);
    // Only what is made of the card itself waits for it.
    if (drawn || prefersReducedMotion() || (id !== 'guide' && id !== 'options')) go();
    else opening.current = window.setTimeout(go, DRAWN_MS * pace);
  };

  return (
    <section className="title-screen" aria-labelledby="main-menu-title"
      style={{ '--n': cards.length, '--game-speed': pace } as CSSProperties}
      onPointerMove={(e) => {
        if (e.pointerType !== 'mouse' || prefersReducedMotion() || !lean.current) return;
        const x = e.clientX / innerWidth - 0.5, y = e.clientY / innerHeight - 0.5;
        lean.current.style.transform = `rotateY(${x * 11}deg) rotateX(${-y * 8}deg)`;
        point(x, y);
      }}>
      <div className="title-rooms dealt-rooms" aria-hidden="true">
        {rooms.map((r) => <div key={r.key} className="dealt-sweep"><div><img ref={drifts} src={menuArt(`${artOf(r.item)}-room`)} alt="" draggable={false} /></div></div>)}
      </div>
      <div className="title-hand" aria-hidden="true"><div ref={lean} className="dealt-lean">
        {cards.map((c, i) => {
          const top = c.id === item.id;
          // The others close up round the gap it left.
          const place = i < at ? i : i - 1;
          return (
            <div key={c.id} className={`title-seat ${top ? 'is-top' : 'is-under'}`} onClick={() => press(c.id)}
              style={{ '--from': top ? 0 : place - (cards.length - 2) / 2, '--i': i, '--rise': c.rise, '--foot': c.foot, zIndex: c.id === over ? 9 : i } as CSSProperties}>
              <div className="title-card" data-card={artOf(c)}><div className="dealt-face">
                <span className="dealt-scene"><img src={menuArt(`${artOf(c)}-bg`)} alt="" draggable={false} /></span>
                <span className="p-card-corner dealt-corner" style={elementVars({ element: c.card[1] })}>
                  <span className="p-card-rank">{getRankShort(c.card[0])}</span><ElementSvg element={c.card[1]} className="p-card-suit" />
                </span>
                <span className="dealt-window"><span className="dealt-near"><span className="dealt-rise"><span className="dealt-figure">
                  <Figure id={c.id} silent={silent} awake={top} picture={<img src={menuArt(`${artOf(c)}-fig`)} alt="" draggable={false} />} />
                </span></span></span></span>
              </div></div>
            </div>
          );
        })}
      </div></div>
      <div className="title-column">
        <h1 className="title-wordmark" id="main-menu-title">Curiosa</h1>
        <nav className="title-names" aria-label="Main menu"
          onKeyDown={(e) => {
            const by = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
            if (!by) return;
            e.preventDefault();
            names.current[(at + by + cards.length) % cards.length]?.focus({ preventScroll: true });
          }}>
          {cards.map((c, i) => (
            <button key={c.id} ref={(el) => { names.current[i] = el; }} type="button" style={{ '--i': i } as CSSProperties}
              className={`menu-item ${i === 0 ? 'is-lead' : ''} ${c.id === item.id ? 'is-active' : ''}`}
              // Only a mouse that moves chooses. The focus goes with it, so Enter always means the lit name.
              onPointerMove={(e) => { if (e.pointerType === 'mouse' && (e.movementX || e.movementY) && document.activeElement !== e.currentTarget) e.currentTarget.focus({ preventScroll: true }); }}
              onPointerDown={() => ready(c.id)} onFocus={() => pick(c.id)} onClick={() => press(c.id)}>
              <i className="dealt-stroke" aria-hidden="true" style={{ backgroundColor: c.deep }} />
              <span className="title-name">{c.name}<span className="title-lit" aria-hidden="true" style={{ '--pale': c.pale } as CSSProperties}>{c.name}</span></span>
            </button>
          ))}
        </nav>
      </div>
    </section>
  );
}
