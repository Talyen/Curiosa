import { useId, type CSSProperties } from 'react';
import { ELEMENTS } from '../game/data';
import { POKER_HAND_DEFS } from '../game/pokerEngine';
import type { ArcanaCard, CardRank, ElementType, HandKind, Relic } from '../game/types';
import canyonEmpty from '../assets/enemies/parts/canyon-wyrm-empty.webp';
import wyrmBody from '../assets/enemies/parts/canyon-wyrm-body.webp';
import sentinelUnarmed from '../assets/enemies/parts/jade-sentinel-unarmed.webp';
import { CardFace } from './CardFace';
import { CurioArt } from './CurioArt';
import { ElementSvg } from './FantasyArt';
import './ailments.css';

/**
 * What belongs to one enemy alone: its own picture changing, the fog, and what it does to a Curio.
 * What enemies do to cards is shared, and lives in CardEffect.tsx.
 */

const FLAMES = 'M-5.0 142.0C-12.5 118.4 15.2 111.0 7.6 96.1C5.8 88.7 11.4 84.3 17.0 80.0C14.9 89.9 21.2 97.4 24.2 111.0C30.2 123.4 28.0 134.6 25.0 142.0ZM23.0 142.0C16.0 126.0 41.9 121.0 39.1 110.9C40.6 105.9 35.8 102.9 31.0 100.0C32.8 106.7 47.5 111.8 50.3 121.0C55.9 129.4 53.8 137.0 51.0 142.0ZM47.0 142.0C39.0 115.4 68.6 107.0 60.2 90.2C58.2 81.8 64.6 76.9 71.0 72.0C68.6 83.2 75.0 91.6 78.2 107.0C84.6 121.0 82.2 133.6 79.0 142.0ZM75.0 142.0C67.5 123.0 95.2 117.0 92.5 105.0C94.2 99.0 88.6 95.5 83.0 92.0C85.1 100.0 101.2 106.0 104.2 117.0C110.2 127.0 108.0 136.0 105.0 142.0Z';
const EMBERS = 'M4.0 142.0C0.0 129.1 14.8 125.0 10.6 116.8C9.6 112.8 12.8 110.4 16.0 108.0C14.8 113.4 18.0 117.5 19.6 125.0C22.8 131.8 21.6 137.9 20.0 142.0ZM30.0 142.0C26.0 132.9 40.8 130.0 39.4 124.2C40.4 121.4 37.2 119.7 34.0 118.0C35.2 121.8 44.0 124.7 45.6 130.0C48.8 134.8 47.6 139.1 46.0 142.0ZM56.0 142.0C51.5 126.8 68.2 122.0 63.2 112.4C62.0 107.6 66.0 104.8 70.0 102.0C68.5 108.4 71.8 113.2 73.5 122.0C77.2 130.0 75.8 137.2 74.0 142.0ZM82.0 142.0C78.0 131.4 92.8 128.0 91.4 121.3C92.4 117.9 89.2 116.0 86.0 114.0C87.2 118.5 96.0 121.8 97.6 128.0C100.8 133.6 99.6 138.6 98.0 142.0Z';
const FOG_BANKS = ['M-60 150V40H-41c15 -16 33 -16 54 -0c15 -13 32 -13 52 -1c15 -14 32 -14 52 1c11 -11 25 -11 41 -1V150Z', 'M-60 150V68H-42c16 -14 35 -14 56 -1c11 -11 24 -11 38 -0c17 -14 38 -14 61 0c15 -14 33 -14 54 -1V150Z', 'M-60 150V94H-36c16 -14 35 -14 57 1c12 -10 27 -10 43 -1c12 -15 27 -15 44 -1c15 -10 33 -10 53 -0V150Z', 'M-60 150V118H-33c16 -14 36 -14 58 1c13 -10 28 -10 46 0c16 -11 35 -11 56 0c14 -15 30 -15 49 -1V150Z'];

const FireInk = () => (
  <defs>
    <linearGradient id="ail-fire" x1="0" y1="0" x2="0" y2="1">
      <stop className="fire-tip" offset="0" /><stop className="fire-body" offset="0.45" /><stop className="fire-base" offset="1" />
    </linearGradient>
    <linearGradient id="ail-ember" x1="0" y1="0" x2="0" y2="1">
      <stop className="ember-tip" offset="0" /><stop className="ember-base" offset="1" />
    </linearGradient>
  </defs>
);

/** The one thing allowed to cover a whole card, because hiding it is the point. */
export function CardFog() {
  const mistId = `ail-mist-${useId()}`;
  return (
    <svg className="card-fog" viewBox="0 0 100 140" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        {/* Each bank is bright along its crest and thins out below, as mist does. */}
        <linearGradient id={mistId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f2f6f4" stopOpacity="0.95" />
          <stop offset="0.3" stopColor="#b9c8c9" stopOpacity="0.6" />
          <stop offset="0.75" stopColor="#6d8590" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width="100" height="140" />
      {FOG_BANKS.map((d) => <path key={d} d={d} fill={`url(#${mistId})`} />)}
    </svg>
  );
}

/** The card the Duelist has laid down at his feet. It falls over when the chosen cards would beat it. */
export function DuelCard({ rank, beaten }: { rank: number; beaten: boolean }) {
  const { color, ink, bg } = ELEMENTS.frost;
  return (
    <span className={`duel-card ${beaten ? 'is-beaten' : ''}`} style={{ '--el-color': color, '--el-ink': ink, '--el-bg': bg } as CSSProperties} aria-hidden="true">
      <span><CardFace card={{ uid: 'duel', element: 'frost', rank: rank as CardRank }} /></span>
    </span>
  );
}

/** What the Mire Toad has swallowed, lying in the dark of its belly. */
export function ToadBelly({ cards }: { cards: ArcanaCard[] }) {
  return (
    <span className="toad-belly" aria-hidden="true">
      {cards.map((card, i) => {
        const { color, ink, bg } = ELEMENTS[card.element];
        return (
          <span key={card.id} style={{ '--seat': i - (cards.length - 1) / 2, '--el-color': color, '--el-ink': ink, '--el-bg': bg } as CSSProperties}>
            <span><CardFace card={card} /></span>
          </span>
        );
      })}
    </span>
  );
}

/** Fire climbing the Wicker Sentinel, from the first Fire card to the end of the fight. */
export function WickerFire() {
  return (
    <svg className="wicker-fire" viewBox="0 30 200 110" preserveAspectRatio="none" aria-hidden="true">
      <FireInk />
      {['translate(-4 0)', 'translate(204 0) scale(-1 1)'].map((half) => (
        <g key={half} transform={half}>
          <path className="ail-flame" d={FLAMES} fill="url(#ail-fire)" />
          <path className="ail-ember" d={EMBERS} fill="url(#ail-ember)" />
        </g>
      ))}
    </svg>
  );
}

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

const TONGUE = 'M30 78C12 78 5 63 11 48C15 38 22 33 20 18C30 25 35 33 33 42C38 36 40 27 36 10C50 24 59 43 53 60C49 72 43 78 30 78Z';

/** The flame over the Inquisitor's book, in the color it accuses. */
export function AccusingFlame({ element }: { element: ElementType }) {
  return (
    <span className="accusing-flame" style={{ '--accused': ELEMENTS[element].color } as CSSProperties} aria-hidden="true">
      <svg viewBox="0 0 64 80"><path className="flame-tongue" d={TONGUE} /></svg>
      <ElementSvg element={element} />
    </span>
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
      <svg className="wyrm-ridge" viewBox="0 0 300 80" aria-hidden="true">
        <path className="ridge-sand" d="M0 80C40 78 62 70 86 52C104 38 118 22 142 20C168 18 180 34 198 50C222 70 258 78 300 80Z" />
        <path className="ridge-shade" d="M142 20C168 18 180 34 198 50C222 70 258 78 300 80H176C184 60 166 34 142 20Z" />
        <path className="ridge-line" d="M96 52C112 38 126 28 142 27M110 62C124 50 136 42 150 40M126 72C138 62 148 56 160 54" />
      </svg>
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
const BLADES: { element: ElementType; d: string; shine: string; icon: [number, number] }[] = [
  { element: 'fire', d: 'M45 84C40 132 50 186 74 226C88 248 104 260 120 262L136 244C110 224 86 194 70 160C58 134 50 108 45 84Z', shine: 'M50 124C58 172 84 222 122 252', icon: [128, 262] },
  { element: 'frost', d: 'M675 84C680 132 670 186 646 226C632 248 616 260 600 262L584 244C610 224 634 194 650 160C662 134 670 108 675 84Z', shine: 'M670 124C662 172 636 222 598 252', icon: [592, 262] },
  { element: 'nature', d: 'M70 482C104 486 142 472 170 446C190 426 204 402 216 382L200 370C178 398 156 418 130 434C108 448 88 462 70 482Z', shine: 'M92 476C136 462 172 430 206 382', icon: [212, 372] },
  { element: 'arcane', d: 'M650 482C616 486 578 472 550 446C530 426 516 402 504 382L520 370C542 398 564 418 590 434C612 448 632 462 650 482Z', shine: 'M628 476C584 462 548 430 514 382', icon: [508, 372] },
];
/** The Jade Sentinel and her four blades, each in its element's color. One comes loose while the chosen cards would knock it away. */
export function FourBlades({ held, after }: { held: ElementType[]; after: ElementType[] }) {
  return (
    <span className="sentinel">
      <img className="monster-full-art" src={sentinelUnarmed} alt="" decoding="sync" draggable={false} />
      <svg className="sentinel-blades" viewBox="0 0 720 540" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        {BLADES.map(({ element, d, shine, icon: [x, y] }) => (
          <g key={element} className={`sentinel-blade ${!held.includes(element) ? 'is-gone' : !after.includes(element) ? 'is-loose' : ''}`} style={{ '--blade': ELEMENTS[element].color, '--ink': ELEMENTS[element].ink, transformOrigin: `${x}px ${y}px` } as CSSProperties}>
            <path className="blade-steel" d={d} /><path className="blade-shine" d={shine} />
            <circle className="blade-boss" cx={x} cy={y} r="25" />
            <svg x={x - 16} y={y - 16} width="32" height="32"><ElementSvg element={element} size={32} /></svg>
          </g>
        ))}
      </svg>
    </span>
  );
}
