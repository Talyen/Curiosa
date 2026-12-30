import { closeLook, type CurioLayers } from '../cabinetArt';
import { ensureImages } from '../preload';
import type { CSSProperties, ReactNode } from 'react';
import { ROMAN } from '../game/rules';
import type { Relic } from '../game/types';
import { Tooltip } from './Tooltip';
import { TooltipText } from './TooltipText';

/** One thing in the Collection, on its page and held up close. */
export interface Piece {
  id: string;
  art: ReactNode;
  /** The picture it draws, to have ready before its page is turned to. */
  src?: string;
  /** Its painting in layers, which lets it step out of its card up close. */
  layers?: CurioLayers;
  /** The width of its picture over its height. */
  shape: number;
  name: string;
  rarity?: Relic['rarity'];
  /** A quiet tag beside the title (tier or Omen numeral). */
  tag?: string;
  /** How it has done across past runs. */
  about?: string;
  /** What it does. */
  rule: string;
  /** What finds it. */
  condition?: string;
  facts?: ReactNode;
  found: boolean;
  /** The highest Omen it has won with, or 0 for a win without one. */
  won?: number;
  /** A table can be played on. */
  use?: { active: boolean; lay: () => void };
}

/** Its whole picture. What isn't found yet has no color. */
export function PieceArt({ piece: p }: { piece: Piece }) {
  return (
    <span className="cabinet-curio-art" aria-hidden="true">
      <span className="cabinet-under">{p.art}</span>
      {p.won !== undefined && <span className={`cabinet-seal ${p.won > 0 ? '' : 'is-plain'}`}>{p.won > 0 ? ROMAN[p.won] : ''}</span>}
    </span>
  );
}

/** What there is to say about it. Until it is found, that is what earns it. */
function PieceWords({ piece: p }: { piece: Piece }) {
  return (
    <TooltipText title={p.name} rarity={p.found ? p.rarity : undefined} tag={pieceTag(p)} rule={pieceRule(p)}>
      {p.about && <p className="cabinet-tip-about">{p.about}</p>}
      {p.found && p.facts}
    </TooltipText>
  );
}
export const pieceTag = (p: Piece) => (p.found ? (p.use?.active ? 'In use' : p.tag) : 'Not yet found');
export const pieceRule = (p: Piece) => (p.found ? p.rule : p.condition) || undefined;

interface CabinetPieceProps {
  piece: Piece;
  index: number;
  held: boolean;
  onHold: () => void;
  /** When it is dealt out as a new find, in milliseconds. */
  at?: number;
}

/** One thing in its place. A press picks it up. */
export function CabinetPiece({ piece: p, index, held, onHold, at }: CabinetPieceProps) {
  return (
    <li
      className={`cabinet-item ${p.found ? '' : 'is-locked'} ${held ? 'is-held' : ''} ${at === undefined ? '' : 'is-new'}`}
      data-piece={p.id}
      style={{ '--i': Math.min(index, 34), '--shape': p.shape, '--at': at === undefined ? undefined : `${at}ms` } as CSSProperties}
    >
      <Tooltip preferred="top" content={<PieceWords piece={p} />}>
        <button
          type="button"
          className="cabinet-curio"
          aria-label={p.found ? `${p.name}${p.won === undefined ? '' : `, ${p.about}`}${p.use?.active ? ', in use' : ''}` : `${p.name}, not yet found. ${p.condition}`}
          data-active={p.use?.active || undefined}
          onClick={onHold}
          onPointerDown={p.layers && (() => { void ensureImages(closeLook(p.layers)); })}
        >
          <PieceArt piece={p} />
          {/* A find arrives as the Collection showed it until now, and its color comes in. */}
          {at !== undefined && <span className="cabinet-curio-art piece-before" aria-hidden="true"><span className="cabinet-under">{p.art}</span></span>}
          <span className="cabinet-tile-label" aria-hidden="true">{p.name}</span>
        </button>
      </Tooltip>
    </li>
  );
}
