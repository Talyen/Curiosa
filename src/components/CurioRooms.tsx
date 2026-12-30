import { useEffect, useRef, useState } from 'react';
import { curioLayers } from '../cabinetArt';
import { whenReady } from '../preload';

interface CurioRoomsProps {
  id: string;
  /** Nothing is known yet of what is being looked at. */
  dark: boolean;
  /** Which way the last one gave way, or 0 when only the light changes. */
  side: number;
}

/**
 * The place around the collection, which is wherever the Curio being looked at was painted. A new one is drawn across
 * the last at a slant. Its frame and its picture move against each other, so the picture holds still as the edge crosses.
 */
export function CurioRooms({ id, dark, side }: CurioRoomsProps) {
  const [rooms, setRooms] = useState([{ key: 0, id, dark, side: 0 }]);
  const how = useRef(side);
  how.current = side;
  useEffect(() => whenReady([curioLayers(id)?.room ?? ''].filter(Boolean), () => {
    setRooms((was) => {
      const top = was[was.length - 1]!;
      if (top.id === id && top.dark === dark) return was;
      return [...was.slice(-3), { key: top.key + 1, id, dark, side: how.current }];
    });
  }), [id, dark]);
  return (
    <div className="curio-rooms" aria-hidden="true">
      {rooms.map((r) => (
        <div key={r.key} className={`curio-room ${r.key === 0 ? 'is-first' : r.side ? 'is-swept' : ''} ${r.side < 0 ? 'is-back' : ''} ${r.dark ? 'is-dark' : ''}`}>
          <div><img src={curioLayers(r.id)?.room} alt="" decoding="sync" draggable={false} /></div>
        </div>
      ))}
    </div>
  );
}
