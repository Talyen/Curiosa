import { closeLook, type CurioLayers } from '../cabinetArt';
import { ensureImages } from '../preload';
import type { CSSProperties, ReactNode } from 'react';
import type { Covered } from '../game/progress';
import { ROMAN } from '../game/rules';
import type { Relic } from '../game/types';
import { CabinetCover } from './CabinetCover';
import { Tooltip } from './Tooltip';
import { TooltipText } from './TooltipText';
import { WaxMark } from './WaxMark';

/** One thing in the Cabinet, on the table and held up close. */
export interface Piece {
  /** What it is kept under until it is found and opened. A treatment or pin is never covered. */
  kind?: Covered['kind'];
  id: string;
  art: ReactNode;
  /** Its painting in layers, which lets it stand free of any frame. */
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
  /** Found, but not opened yet. */
  covered?: boolean;
  /** The highest Omen it has won with, or 0 for a win without one. */
  won?: number;
  /** A table can be played on. */
  use?: { active: boolean; lay: () => void };
}

export const isOpened = (p: Piece) => p.found && !p.covered;
export const pieceState = (p: Piece) => `cabinet-thing ${p.found ? '' : 'is-locked'} ${p.covered ? 'is-covered' : ''}`;

/** The thing itself, out of its painting. Until it is opened there is only its outline. */
export function PieceObject({ layers }: { layers: CurioLayers }) {
  return <span className="cabinet-object" aria-hidden="true"><img src={layers.obj} alt="" decoding="sync" draggable={false} /></span>;
}

/** Its picture, or the cover it is under. While the cover comes off, both. */
export function PieceArt({ piece: p, lifting = false }: { piece: Piece; lifting?: boolean }) {
  const opened = isOpened(p);
  return (
    <span className="cabinet-curio-art" aria-hidden="true">
      {lifting && <span className="cabinet-glow" />}
      {opened && <span className="cabinet-under">{p.art}</span>}
      {(!opened || lifting) && <CabinetCover kind={p.kind ?? 'curio'} lifting={lifting} />}
      {opened && p.won !== undefined && <span className={`cabinet-seal ${p.won > 0 ? '' : 'is-plain'}`}>{p.won > 0 ? ROMAN[p.won] : ''}</span>}
    </span>
  );
}

/** What there is to say about it. Until its cover is off, it tells only what earns it, and keeps its effect to itself. */
export function PieceWords({ piece: p, sealed = !isOpened(p) }: { piece: Piece; sealed?: boolean }) {
  return (
    <TooltipText
      title={p.name}
      rarity={sealed ? undefined : p.rarity}
      tag={sealed ? (p.found ? 'Ready to open' : 'Not yet found') : p.use?.active ? 'In use' : p.tag}
      rule={(sealed ? p.condition : p.rule) || undefined}
    >
      {!sealed && p.about && <p className="cabinet-tip-about">{p.about}</p>}
      {!sealed && p.facts}
    </TooltipText>
  );
}

/** One thing lying on the table. A press picks it up. */
export function CabinetPiece({ piece: p, index, held, onHold, onLook }: { piece: Piece; index: number; held: boolean; onHold: () => void; onLook?: (looking: boolean) => void }) {
  const opened = isOpened(p);
  return (
    <li
      className={`cabinet-item ${pieceState(p)} ${held ? 'is-held' : ''}`}
      data-piece={p.id}
      style={{ '--i': Math.min(index, 34), '--shape': p.shape } as CSSProperties}
    >
      <Tooltip preferred="top" content={<PieceWords piece={p} />}>
        <button
          type="button"
          className="cabinet-curio"
          aria-label={opened ? `${p.name}${p.won === undefined ? '' : `, ${p.about}`}${p.use?.active ? ', in use' : ''}` : `${p.name}, ${p.covered ? 'ready to open' : 'not yet found'}. ${p.condition}`}
          data-active={p.use?.active || undefined}
          onClick={onHold}
          onPointerMove={onLook && ((e) => { if (e.pointerType === 'mouse' && (e.movementX || e.movementY)) onLook(true); })}
          onPointerLeave={onLook && (() => onLook(false))}
          onPointerDown={onLook && (() => { void ensureImages(closeLook(p.layers)); })}
        >
          {p.layers ? <PieceObject layers={p.layers} /> : (
            <>
              <PieceArt piece={p} />
              <span className="cabinet-tile-label" aria-hidden="true">{p.name}</span>
            </>
          )}
          {p.covered && <WaxMark />}
        </button>
      </Tooltip>
    </li>
  );
}
