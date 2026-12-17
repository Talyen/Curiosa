import { ELEMENTS } from '../game/data';
import { getRankFull, getRankShort } from '../game/pokerEngine';
import type { ArcanaCard } from '../game/types';
import { ElementSvg, FaceEmblemSvg } from './FantasyArt';

// The illustrated fronts already carry their own rank and suit.
const fronts = import.meta.glob<string>('../assets/cards/*.webp', {
  eager: true, query: '?url', import: 'default',
});

export function CardFace({ card, preview = false }: { card: ArcanaCard; preview?: boolean }) {
  const art = fronts[`../assets/cards/${card.element}-${card.rank}.webp`];
  const rank = getRankFull(card.rank);
  const isFace = card.rank >= 11;

  if (art) {
    return (
      <img className="card-illustration" src={art} draggable={false}
        alt={preview ? `${rank} of ${ELEMENTS[card.element].name}` : ''} />
    );
  }

  return (
    <div className="p-card-inner">
      <div className="p-card-corner top">
        <span className="p-card-rank">{getRankShort(card.rank)}</span>
        <ElementSvg element={card.element} size={14} className="p-card-suit" />
      </div>
      <div className="p-card-art">
        {isFace ? (
          <FaceEmblemSvg rank={card.rank} size={preview ? 46 : 50} />
        ) : (
          <ElementSvg element={card.element} size={preview ? 42 : 46} className="p-card-center-suit" />
        )}
      </div>
      {isFace && <span className="p-card-face-name">{rank}</span>}
    </div>
  );
}
