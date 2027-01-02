import type { CSSProperties } from 'react';
import { ELEMENTS } from '../game/data';
import { POKER_HAND_DEFS } from '../game/pokerEngine';
import type { ArcanaCard, CardRank, ElementType, HandKind, Relic } from '../game/types';
import canyonEmpty from '../assets/enemies/parts/canyon-wyrm-empty.webp';
import wyrmBody from '../assets/enemies/parts/canyon-wyrm-body.webp';
import wyrmRidge from '../assets/enemies/parts/canyon-wyrm-ridge.webp';
import sentinelUnarmed from '../assets/enemies/parts/jade-sentinel-unarmed.webp';
import embersA from '../assets/enemies/parts/wicker-sentinel-embers-a.webp';
import embersB from '../assets/enemies/parts/wicker-sentinel-embers-b.webp';
import { CardFace } from './CardFace';
import { CurioArt } from './CurioArt';
import { ElementSvg } from './FantasyArt';
import { AshDrift } from './CardEffect';
import './ailments.css';

/**
 * What belongs to one enemy alone: its own picture changing, and what it does to a Curio.
 * What enemies do to cards is shared, and lives in CardEffect.tsx.
 */

const blades = import.meta.glob<string>('../assets/enemies/parts/jade-sentinel-blade-*.webp', { eager: true, query: '?url', import: 'default' });

/** The card the Duelist has laid down at his feet. It falls over when the chosen cards would beat it. */
export function DuelCard({ rank, beaten }: { rank: number; beaten: boolean }) {
  const { color, ink, bg } = ELEMENTS.frost;
  return (
    <span className={`duel-card ${beaten ? 'is-beaten' : ''}`} style={{ '--el-color': color, '--el-ink': ink, '--el-bg': bg } as CSSProperties} aria-hidden="true">
      <span><CardFace card={{ uid: 'duel', element: 'frost', rank: rank as CardRank }} /></span>
    </span>
  );
}

/** Cards an opponent has with it, small enough to be told apart. */
const Carried = ({ cards }: { cards: ArcanaCard[] }) => cards.map((card, i) => {
  const { color, ink, bg } = ELEMENTS[card.element];
  return (
    <span key={card.id} style={{ '--seat': i - (cards.length - 1) / 2, '--el-color': color, '--el-ink': ink, '--el-bg': bg } as CSSProperties}>
      <span><CardFace card={card} /></span>
    </span>
  );
});

/** What the Mire Toad has swallowed, lying in the dark of its belly. */
export const ToadBelly = ({ cards }: { cards: ArcanaCard[] }) => <span className="toad-belly" aria-hidden="true"><Carried cards={cards} /></span>;

/** The cards the Ferryman has aboard, until he brings them back. */
export const BoatSeats = ({ cards }: { cards: ArcanaCard[] }) => <span className="boat-seats" aria-hidden="true"><Carried cards={cards} /></span>;

/** Embers in the cracks of the Wicker Sentinel's own wood, from the first Fire card to the end of the fight. */
export const WickerFire = () => (
  <span className="wicker-fire" aria-hidden="true">
    <img className="ember-glow" src={embersA} alt="" draggable={false} />
    <img className="ember-glow" src={embersB} alt="" draggable={false} />
    <AshDrift />
  </span>
);

/** The Blood Serpent, in the color of its Weakness. Each new skin comes out from under the last. */
export function SerpentSkin({ art, color }: { art: string; color: string }) {
  return (
    <span className="serpent">
      <img className="monster-full-art" src={art} alt="" decoding="sync" draggable={false} />
      <span className="serpent-skin" style={{ background: color }} />
      <span key={color} className="serpent-husk" />
    </span>
  );
}

/** The Tomb Knight falls dark, all but the eyes, and is there again. */
export function KnightRising() {
  return <span className="knight-rising" aria-hidden="true"><span /></span>;
}

/** The Log Reaver's two-man saw, going through a card. */
export function SawBlade() {
  const teeth = Array.from({ length: 16 }, (_, i) => `L${14 + i * 12 + 6} 25L${14 + (i + 1) * 12} 17`).join('');
  return (
    <svg className="saw-blade" viewBox="0 0 220 34" aria-hidden="true">
      <path className="saw-steel" d={`M14 17V7Q110 1 206 7V17${teeth.replace(/L([\d.]+)/g, (_, x) => `L${220 - Number(x)}`)}Z`} />
      <path className="saw-shine" d="M18 8.5Q110 3 202 8.5" />
      <path className="saw-grip" d="M9 -2V30M211 -2V30" />
    </svg>
  );
}

/** The coals in the Hearth Stalker's chest. They flare at whatever it is fed, and Frost ends them in steam. */
export function HearthFire({ fed, out }: { fed?: number; out: boolean }) {
  return out
    ? <span className="hearth is-out" aria-hidden="true"><span className="hearth-dark" />{[0, 1, 2, 3].map((i) => <span key={i} className="hearth-steam" style={{ '--i': i } as CSSProperties} />)}</span>
    : <span className="hearth" aria-hidden="true"><span className="hearth-glow" />{fed ? <span key={fed} className="hearth-flare" /> : null}</span>;
}

/** What the Toll-Keeper asks for a Curio he keeps in the dark. */
export function CurioLock({ price, open, onOpen }: { price: number; open: boolean; onOpen: () => void }) {
  return (
    <span
      className={`curio-lock ${open ? 'is-open' : ''}`}
      aria-hidden="true"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => { e.stopPropagation(); onOpen(); }}
    >
      <span className="lock-tag">${price}</span>
    </span>
  );
}

/** The hand the Veiled Cantor calls, on a ribbon across her robes. It lights up while the chosen cards would answer her. */
export function CantorCall({ hand, heeded }: { hand: HandKind; heeded: boolean }) {
  return (
    <>
      {[0, 1].map((i) => <span key={i} className="bell-ring" style={{ '--i': i } as CSSProperties} aria-hidden="true" />)}
      <span className={`cantor-call ${heeded ? 'is-heeded' : ''}`} aria-hidden="true">
        <span><span>{POKER_HAND_DEFS[hand].name}</span></span>
      </span>
    </>
  );
}

/** The player's own Curio, in the Archivist's box. */
export function BoxedCurio({ relic }: { relic: Relic }) {
  return <span className="boxed-curio" aria-hidden="true"><span className="box-light" /><span className="boxed-face"><CurioArt relic={relic} /></span></span>;
}

/** The Archivist's label, tied to the Curio she lends. */
export function LoanTag() {
  return (
    <svg className="loan-tag" viewBox="0 0 44 56" aria-hidden="true">
      <path className="tag-string" d="M4 2C10 14 16 10 22 20" />
      <path className="tag-card" d="M13 17H31L38 25V54H6V25Z" />
      <circle className="tag-hole" cx="22" cy="24" r="3" />
      <path className="tag-lines" d="M12 34H32M12 40H32M12 46H25" />
    </svg>
  );
}

/** Pieces of the Statue's broken wing, on their way down. */
export function WingFalls() {
  return (
    <span className="wing-falls" aria-hidden="true">
      {[0, 1, 2, 3].map((i) => <span key={i} style={{ '--i': i } as CSSProperties} />)}
    </span>
  );
}

/** The Canyon Wyrm. Under the sand it leaves the canyon empty, but for the ridge it pushes along. */
export function DivingWyrm({ under }: { under: boolean }) {
  return (
    <span className={`wyrm ${under ? 'is-under' : ''}`}>
      <img className="monster-full-art" src={canyonEmpty} alt="" decoding="sync" draggable={false} />
      <span className="wyrm-body"><img className="monster-full-art" src={wyrmBody} alt="" decoding="sync" draggable={false} /></span>
      <img className="wyrm-ridge" src={wyrmRidge} alt="" draggable={false} />
    </span>
  );
}

/** What the Idol wants, lit in the hollow of its brow. It brightens over the right card, and shuts its eyes, content, once it has one. */
export function HungryIdol({ art, element, pleased, fed }: { art: string; element?: ElementType; pleased: boolean; fed: boolean }) {
  return (
    <span className={`idol ${fed ? 'is-fed' : pleased ? 'is-pleased' : ''}`} style={element && { '--wants': ELEMENTS[element].color } as CSSProperties}>
      <img className="monster-full-art" src={art} alt="" decoding="sync" draggable={false} />
      {element && <span className="on-painting">
        <span className="idol-eyes" />
        <span key={element} className="idol-brow"><ElementSvg element={element} /></span>
        {fed && <svg className="idol-content" viewBox="0 0 400 300"><path className="is-shut" d="M130 121L188 113L190 137L132 142ZM212 113L270 121L268 142L210 137Z" /><path className="is-line" d="M136 130C148 142 172 142 184 130M216 130C228 142 252 142 264 130M150 181C172 212 226 212 248 181M142 178L156 183M256 178L242 183" /></svg>}
      </span>}
    </span>
  );
}

/** Light running down to the point of the Scorpion's tail as it strikes. */
export function TailStrike() {
  return <span className="on-painting" aria-hidden="true"><span className="tail-strike"><span /></span></span>;
}

/** Where each of the Sentinel's blades meets its hand, in the painting's own measure. */
const BLADES: { element: ElementType; gem: [number, number] }[] = [
  { element: 'fire', gem: [128, 262] }, { element: 'frost', gem: [592, 262] }, { element: 'nature', gem: [212, 372] }, { element: 'arcane', gem: [508, 372] },
];
/** The Jade Sentinel and her four blades, each in its element's color. One comes loose while the chosen cards would knock it away. */
export function FourBlades({ held, after }: { held: ElementType[]; after: ElementType[] }) {
  return (
    <span className="sentinel">
      <img className="monster-full-art" src={sentinelUnarmed} alt="" decoding="sync" draggable={false} />
      {BLADES.map(({ element, gem: [x, y] }) => (
        <span key={element} className={`sentinel-blade ${!held.includes(element) ? 'is-gone' : !after.includes(element) ? 'is-loose' : ''}`} style={{ transformOrigin: `${x / 7.2}% ${y / 5.4}%` }} aria-hidden="true">
          <img className="monster-full-art" src={blades[`../assets/enemies/parts/jade-sentinel-blade-${element}.webp`]} alt="" draggable={false} />
          <svg className="blade-mark" viewBox="0 0 720 540" preserveAspectRatio="xMidYMid slice"><svg x={x - 12} y={y - 12} width="24" height="24"><ElementSvg element={element} size={24} /></svg></svg>
        </span>
      ))}
    </span>
  );
}
