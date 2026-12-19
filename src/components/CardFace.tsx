import { getRankFull, getRankShort } from '../game/pokerEngine';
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

/** A card's treatment, drawn over its face: the material it's made of. */
export function CardMarks({ card }: { card: CardSpec }) {
  switch (card.treatment) {
    case 'gilded':
      return <span className="card-mark is-gilded" aria-hidden="true"><span className="gild-flecks" /></span>;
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
    default:
      return null;
  }
}

export function CardFace({ card, preview = false }: { card: CardSpec; preview?: boolean }) {
  return (
    <>
      <CardFront card={card} preview={preview} />
      <CardMarks card={card} />
    </>
  );
}

function CardFront({ card, preview }: { card: CardSpec; preview: boolean }) {
  const art = fronts[`../assets/cards/${card.element}-${card.rank}.webp`];
  const isFace = card.rank >= 11;

  return (
    <div className="p-card-front">
      {art ? (
        <>
          <img className="card-illustration" src={art} alt="" draggable={false} />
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
      <span className={`p-card-corner ${card.rank === 10 ? 'is-wide' : ''}`} aria-hidden="true">
        <span className="p-card-rank">{getRankShort(card.rank)}</span>
        <ElementSvg element={card.element} className="p-card-suit" />
      </span>
    </div>
  );
}
