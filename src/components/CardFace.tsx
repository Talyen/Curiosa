import { memo } from 'react';
import { getRankFull, getRankShort } from '../game/pokerEngine';
import { ELEMENT_LIST, ELEMENTS } from '../game/data';
import { isBoulder, worthOf } from '../game/treatments';
import type { CardSpec } from '../game/types';
import { ElementSvg, FaceEmblemSvg } from './FantasyArt';

// The art leaves its upper-left corner empty. The game draws every rank and element there.
const fronts = import.meta.glob<string>('../assets/cards/*.webp', {
  eager: true, query: '?url', import: 'default',
});

// Simple carved strokes, drawn in a 10 × 16 box. They read as runes without borrowing a script.
const RUNES = [
  'M5 1v14M5 4l4 3M5 8l4 3',
  'M2 1v14M2 1l6 5-6 4M2 10l6 5',
  'M2 15V1l6 6v8',
  'M5 1v14M1 5l8 6M9 5l-8 6',
  'M2 1v14M8 1v14M2 6l6 4',
  'M5 1v14M2 3l3 4 3-4',
];

const SHARDS = [
  { clip: 'polygon(0 0, 100% 10%, 30% 100%)', x: -60, y: -50, r: -40 },
  { clip: 'polygon(0 20%, 100% 0, 70% 100%)', x: 55, y: -60, r: 35 },
  { clip: 'polygon(10% 0, 100% 50%, 0 100%)', x: -70, y: 20, r: -70 },
  { clip: 'polygon(0 30%, 100% 0, 90% 100%)', x: 70, y: 30, r: 60 },
  { clip: 'polygon(20% 0, 100% 70%, 0 90%)', x: -30, y: 70, r: 25 },
  { clip: 'polygon(0 0, 100% 40%, 40% 100%)', x: 35, y: 75, r: -30 },
];

// An ammonite: a spiral that widens as it turns, with a rib across each step of the coil.
const AMMONITE = (() => {
  const at = (turn: number, scale = 1) => {
    const r = 3.2 * Math.exp(0.165 * turn) * scale;
    return `${(50 + r * Math.cos(turn)).toFixed(1)} ${(68 + r * Math.sin(turn)).toFixed(1)}`;
  };
  const TURNS = 14.4;
  const steps = Array.from({ length: 97 }, (_, i) => (i / 96) * TURNS);
  const ribs = Array.from({ length: 34 }, (_, i) => TURNS * (0.3 + (0.7 * i) / 33));
  return {
    coil: `M${steps.map((t) => at(t)).join('L')}`,
    // Each rib spans from the coil below to the one above it.
    ribs: ribs.map((t) => `M${at(t, 0.94)}L${at(t - 0.16, 0.44)}`).join(''),
  };
})();

/** The quarters of a Chimera. The first keeps the card's own corner index. */
const QUARTERS = ['inset(0 50% 50% 0)', 'inset(0 0 50% 50%)', 'inset(50% 0 0 50%)', 'inset(50% 50% 0 0)'];
const quartersOf = (card: CardSpec) => {
  const first = ELEMENT_LIST.indexOf(card.element);
  return QUARTERS.map((clip, i) => ({ clip, element: ELEMENT_LIST[(first + i) % 4]! }));
};

/** The pin head that mounts a card, at its top edge. Iconic silhouette + metal tell each apart at a glance. */
export function CardPin({ card }: { card: CardSpec }) {
  if (!card.pin) return null;
  return (
    <span className={`card-pin is-${card.pin}`} aria-hidden="true">
      <svg viewBox="0 0 24 24">
        {card.pin === 'brass' && (
          <>
            <circle className="pin-head" cx="10" cy="12" r="7.5" />
            <circle className="pin-head" cx="15" cy="12" r="7.5" />
            <circle className="pin-mark" cx="15" cy="12" r="3.2" />
            <path className="pin-shine" d="M6.5 8.5c1-1.4 2.2-2.1 3.6-2.2" />
          </>
        )}
        {card.pin === 'copper' && (
          <>
            <circle className="pin-head" cx="12" cy="12" r="10" />
            <rect className="pin-hole" x="8.8" y="8.8" width="6.4" height="6.4" rx="1" />
            <path className="pin-shine" d="M7.2 7.8c1.3-1.5 2.9-2.2 4.8-2.3" />
          </>
        )}
        {card.pin === 'iron' && (
          <>
            <path className="pin-head" d="M12 2.5a3 3 0 1 0 0 6 3 3 0 0 0 0-6zm-1.6 6v9.2c-2.6-.3-4.6-1.9-5.6-4.2l-2.3 1.2C4.1 19 7.6 21.5 12 21.5s7.9-2.5 9.5-6.8l-2.3-1.2c-1 2.3-3 3.9-5.6 4.2V8.5h-3.2z" />
            <path className="pin-mark" d="M7.5 11.2h9" />
          </>
        )}
        {card.pin === 'silver' && (
          <>
            <path className="pin-head" d="M12 1.8l7.5 10.5-3.2 8.9H7.7l-3.2-8.9z" />
            <path className="pin-mark" d="M12 3v9.2" />
            <circle className="pin-hole" cx="12" cy="13.8" r="2" />
            <path className="pin-shine" d="M8.4 10.8l2.2-5" />
          </>
        )}
      </svg>
    </span>
  );
}

/** A card's treatment, drawn over its face: the material it's made of. */
export function CardMarks({ card }: { card: CardSpec }) {
  switch (card.treatment) {
    case 'gilded':
      return <span className="card-mark is-gilded" aria-hidden="true" />;
    case 'etched':
      return <span className="card-mark is-etched" aria-hidden="true" />;
    case 'runed':
      return (
        <span className="card-mark is-runed" aria-hidden="true">
          {RUNES.map((d, i) => (
            <svg key={i} className="rune" viewBox="0 0 10 16" style={{ '--i': i } as React.CSSProperties}>
              <path d={d} />
            </svg>
          ))}
        </span>
      );
    case 'crystal':
      return (
        <span className={`card-mark is-crystal ${card.cracked ? 'is-cracked' : ''}`} aria-hidden="true">
          <svg className="crystal-crack" viewBox="0 0 100 133" preserveAspectRatio="none">
            <path pathLength={1} d="M58 0 L52 30 L64 46 L47 70 L56 92 L44 133 M52 30 L34 38 L22 34 M64 46 L82 52 M47 70 L28 82" />
          </svg>
          {SHARDS.map((s, i) => (
            <span key={i} className="crystal-shard"
              style={{ clipPath: s.clip, '--dx': `${s.x}px`, '--dy': `${s.y}px`, '--dr': `${s.r}deg`, '--i': i } as React.CSSProperties} />
          ))}
        </span>
      );
    case 'fossil':
      return (
        <span className="card-mark is-fossil" aria-hidden="true">
          <svg viewBox="0 0 100 133" preserveAspectRatio="none">
            <path className="fossil-cracks" d="M0 24 14 30 22 22 34 27M100 98 84 103 77 116 64 121M78 0 74 12 84 20" />
            <path className="fossil-cut" d={AMMONITE.ribs} />
            <path className="fossil-cut is-coil" d={AMMONITE.coil} />
          </svg>
          {Array.from({ length: 8 }, (_, i) => (
            <span key={i} className="fossil-dust" style={{ '--i': i } as React.CSSProperties} />
          ))}
        </span>
      );
    case 'chimera':
      return (
        <span className="card-mark is-chimera" aria-hidden="true">
          {quartersOf(card).map(({ clip, element }, i) => (
            <span key={element} className="chimera-flash"
              style={{ clipPath: clip, '--i': i, '--quarter': ELEMENTS[element].color } as React.CSSProperties} />
          ))}
          <svg viewBox="0 0 100 133" preserveAspectRatio="none">
            <path className="seam" d="M50 0V133M0 66.5H100" />
            <path className="stitch" d="M50 2V131M2 66.5H98" />
          </svg>
        </span>
      );
    case 'talisman':
      return (
        <span className="card-mark is-talisman" aria-hidden="true">
          <svg viewBox="0 0 100 133" preserveAspectRatio="none">
            <path className="thread-shadow" d="M-2 86C22 94 34 80 50 88S80 96 102 84M-2 93C20 88 36 98 50 90S82 84 102 92" />
            <path className="thread" pathLength={1} d="M-2 86C22 94 34 80 50 88S80 96 102 84" />
            <path className="thread" pathLength={1} d="M-2 93C20 88 36 98 50 90S82 84 102 92" />
          </svg>
          <svg className="charm" viewBox="0 0 40 60">
            <path className="charm-cord" d="M20 2C10-4 6 8 20 12 34 8 30-4 20 2zM20 12v8" />
            <path className="charm-disc" d="M20 19a12 12 0 1 1 0 24 12 12 0 0 1 0-24zm0 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z" />
            <path className="charm-cord" d="M20 43v5M16 59l1-10h6l1 10M20 49v10" />
          </svg>
        </span>
      );
    default:
      return null;
  }
}

/** The stone feathers of a broken wing, back to front: where each starts, how it leans and how long it is. */
const FEATHERS = [[80, 30, 6, 1], [64, 24, 13, 1.06], [48, 22, 20, 1], [33, 26, 28, 0.86], [66, 14, 10, 0.55], [48, 12, 18, 0.55], [30, 18, 27, 0.5]] as const;

/** A piece of the Cloister Statue's wing. It lies among the cards, and isn't one. */
function RubbleFace() {
  return (
    <svg className="rubble" viewBox="0 0 100 133" aria-hidden="true">
      {FEATHERS.map(([x, y, lean, length]) => (
        <g key={`${x}-${y}`} transform={`translate(${x} ${y}) rotate(${lean}) scale(1 ${length})`}>
          <path className="rubble-stone" d="M-13 2L-6 -7L2 -2L9 -9L14 0V66C14 84 6 96 0 101C-7 96 -13 84 -13 66Z" />
          <path className="rubble-dark" d="M2 -2L9 -9L14 0V66C14 84 6 96 0 101C3 70 3 30 2 -2Z" />
          <path className="rubble-cut" d="M0 8V88M-12 44L-5 38M-12 60L-5 54M13 52L6 46M13 68L6 62" />
        </g>
      ))}
    </svg>
  );
}

/** A card the Stone Idol has turned: a block of its own red rock, cut with its own marks. */
function CarvedFace() {
  return (
    <svg className="rubble is-carved" viewBox="0 0 100 133" aria-hidden="true">
      <path className="rubble-stone" d="M14 20L34 9L66 12L87 24L93 58L88 100L70 120L36 123L13 108L6 66Z" />
      <path className="rubble-dark" d="M87 24L93 58L88 100L70 120L36 123L13 108L38 106L68 100L78 66L74 30Z" />
      <path className="rubble-cut" d="M26 32H62V84H26ZM36 72V44H52V62H44M14 20L26 32M74 30L62 32M38 106L26 84" />
      <path className="rubble-moss" d="M14 20L34 9L56 11C54 18 46 16 42 21C36 27 28 20 23 26C18 30 15 27 14 20ZM88 100L70 120L52 121.5C56 114 64 117 68 110C74 104 80 108 88 100Z" />
    </svg>
  );
}

/** A boulder off the Titan's shoulder, wedged into the hand. It fills its place from edge to edge. */
function BoulderFace() {
  return (
    <svg className="rubble is-boulder" viewBox="0 0 100 133" aria-hidden="true">
      <path className="rubble-stone" d="M22 16L52 5L80 15L96 44L98 84L84 116L52 129L18 121L3 90L4 46Z" />
      <path className="rubble-dark" d="M80 15L96 44L98 84L84 116L52 129L18 121L3 90L30 98L62 92L78 62L70 34Z" />
      <path className="rubble-cut" d="M22 16L36 38L70 34L80 15M36 38L30 98L18 121M70 34L78 62L98 58M30 98L62 92L78 62M62 92L84 116M36 38L4 46M44 54L52 62L48 74" />
      <path className="rubble-moss" d="M22 16L52 5L72 12C70 20 60 17 55 23C48 30 40 22 34 28C28 32 22 26 22 16Z" />
    </svg>
  );
}

export const CardFace = memo(function CardFace({ card, preview = false }: { card: CardSpec; preview?: boolean }) {
  if (card.rubble) return card.uid === 'rubble' ? <RubbleFace /> : isBoulder(card) ? <BoulderFace /> : <CarvedFace />;
  return (
    <>
      <CardFront card={card} preview={preview} />
      <CardMarks card={card} />
      {/* A stone has no index, so its worth is cut where one would be. */}
      {card.treatment === 'fossil' && <span className="stone-index" aria-hidden="true"><span className="p-card-corner is-stone"><Worth card={card} /></span></span>}
      <CardPin card={card} />
    </>
  );
});

/** All four elements in one sigil, for a card that counts as any of them. */
const EveryElement = () => (
  <span className="p-card-suit chimera-sigil">
    {ELEMENT_LIST.map((element) => <span key={element} style={{ background: ELEMENTS[element].ink }} />)}
  </span>
);

/** What its treatment adds, under its index. */
function Worth({ card }: { card: CardSpec }) {
  const worth = worthOf(card);
  return worth && <span className={`p-card-worth is-${worth.kind}`}>{worth.text}</span>;
}

function CardFront({ card, preview }: { card: CardSpec; preview: boolean }) {
  // A 2 under a crown is still painted as what it is.
  const painted = card.crowned ? 2 : card.rank;
  const art = fronts[`../assets/cards/${card.element}-${painted}.webp`];
  const isFace = card.rank >= 11;
  const gray = card.pale ? 'is-pale' : '';

  if (card.treatment === 'fossil') {
    return <div className="p-card-front" />;
  }

  if (card.treatment === 'chimera') {
    return (
      <div className="p-card-front">
        {quartersOf(card).map(({ clip, element }) => (
          <img key={element} className="card-illustration" style={{ clipPath: clip }} alt="" decoding="sync" draggable={false}
            src={fronts[`../assets/cards/${element}-${painted}.webp`]} />
        ))}
        <span className={`p-card-corner is-chimera ${card.rank === 10 ? 'is-wide' : ''} ${card.crowned ? 'is-crowned' : ''}`} aria-hidden="true">
          <span className="p-card-rank">{getRankShort(card.rank)}</span>
          <EveryElement />
        </span>
      </div>
    );
  }

  return (
    <div className="p-card-front">
      {art ? (
        <>
          {/* A spread of small cards comes in at once, so its pictures can't hold up the frame. */}
          <img className={`card-illustration ${gray}`} src={art} alt="" decoding="sync" draggable={false} />
          <span className="p-card-glow" />
        </>
      ) : (
        <div className="p-card-inner">
          <div className="p-card-art">
            {isFace ? (
              <FaceEmblemSvg rank={card.rank} size={preview ? 46 : 50} />
            ) : (
              <ElementSvg element={card.element} size={preview ? 42 : 46} className="p-card-center-suit" />
            )}
          </div>
          {isFace && <span className="p-card-face-name">{getRankFull(card.rank)}</span>}
        </div>
      )}
      <span className={`p-card-corner ${gray} ${card.rank === 10 ? 'is-wide' : ''} ${card.crowned ? 'is-crowned' : ''}`} aria-hidden="true">
        <span className="p-card-rank">{getRankShort(card.rank)}</span>
        {card.lensed ? <EveryElement /> : !card.pale && <ElementSvg element={card.element} className="p-card-suit" />}
        <Worth card={card} />
      </span>
    </div>
  );
}
