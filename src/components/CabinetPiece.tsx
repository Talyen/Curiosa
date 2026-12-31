import { closeLook, type CurioLayers } from '../cabinetArt';
import { ensureImages } from '../preload';
import type { CSSProperties, ReactNode } from 'react';
import { ROMAN } from '../game/rules';
import type { DeckId } from '../game/types';
import { Tooltip } from './Tooltip';
import { TooltipText } from './TooltipText';

/** One thing in the Collection, on its page and held up close. */
export interface Piece {
  id: string;
  art: ReactNode;
  /** The picture it draws, to have ready before its page is turned to. */
  src?: string;
  /** A lighter copy of that picture, for where it is small. */
  small?: string;
  /** Its painting in layers, which lets it step out of its card up close. */
  layers?: CurioLayers;
  /** The width of its picture over its height. */
  shape: number;
  name: string;
  /** What stands beneath it, where that isn't its name. */
  label?: string;
  /** Changes how a run is played or looks, so finding it is a larger moment. */
  major?: boolean;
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
  /** The challenge that opens it, once challenges can be played. */
  challenge?: { name: string; rule: string; ends?: string; begin: () => void };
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
    <TooltipText title={p.name} tag={pieceTag(p)} rule={pieceRule(p)}>
      {p.about && <p className="cabinet-tip-about">{p.about}</p>}
      {p.found && p.facts}
    </TooltipText>
  );
}
export const pieceTag = (p: Piece) => (p.found ? p.tag : 'Not yet found');
export const pieceRule = (p: Piece) => (p.found ? p.rule : p.condition) || undefined;

interface CabinetPieceProps {
  piece: Piece;
  index: number;
  held: boolean;
  onHold: () => void;
  /** When it is dealt out as a new find, in milliseconds. */
  at?: number;
  /** The back it lies on until then. */
  back?: DeckId;
}

/** One thing in its place. A press picks it up. */
export function CabinetPiece({ piece: p, index, held, onHold, at, back }: CabinetPieceProps) {
  return (
    <li
      className={`cabinet-item ${p.found ? '' : 'is-locked'} ${held ? 'is-held' : ''} ${at === undefined ? '' : 'is-new'} ${p.major ? 'is-major' : ''}`}
      data-piece={p.id}
      style={{ '--i': Math.min(index, 34), '--shape': p.shape, '--at': at === undefined ? undefined : `${at}ms` } as CSSProperties}
    >
      <Tooltip preferred="top" content={<PieceWords piece={p} />}>
        <button
          type="button"
          className="cabinet-curio"
          aria-label={p.found ? `${p.name}${p.won === undefined ? '' : `, ${p.about}`}` : `${p.name}, not yet found. ${p.condition}`}
          onClick={onHold}
          onPointerDown={p.layers && (() => { void ensureImages(closeLook(p.layers)); })}
        >
          <PieceArt piece={p} />
          {/* A find is dealt face down and turned over. */}
          {at !== undefined && <span className="cabinet-curio-art piece-before" aria-hidden="true"><span className="cabinet-under"><span className={`deck-back is-${back}`} /></span></span>}
          <span className="cabinet-tile-label" aria-hidden="true">{p.label ?? p.name}</span>
        </button>
      </Tooltip>
    </li>
  );
}
