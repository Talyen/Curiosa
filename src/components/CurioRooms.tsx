import { useEffect, useRef, useState } from 'react';
import { whenReady } from '../preload';

interface CurioRoomsProps {
  /** The picture of the place, or nothing for a bare wall. */
  room?: string;
  /** What is held isn't found yet, so its place has no color either. */
  dark: boolean;
  /** Which way the last one gave way. */
  side: number;
}

/**
 * The place around the Curio in hand, which is wherever it was painted. A new one is drawn across the last at a slant.
 * Its frame and its picture move against each other, so the picture holds still as the edge crosses.
 */
export function CurioRooms({ room, dark, side }: CurioRoomsProps) {
  const [rooms, setRooms] = useState([{ key: 0, room, dark, side: 0 }]);
  const how = useRef(side);
  how.current = side;
  useEffect(() => whenReady([room], () => {
    setRooms((was) => {
      const top = was[was.length - 1]!;
      if (top.room === room && top.dark === dark) return was;
      return [...was.slice(-3), { key: top.key + 1, room, dark, side: how.current }];
    });
  }), [room, dark]);
  return (
    <div className="curio-rooms" aria-hidden="true">
      {rooms.map((r) => (
        <div key={r.key} className={`curio-room ${r.key === 0 ? '' : 'is-swept'} ${r.side < 0 ? 'is-back' : ''} ${r.dark ? 'is-dark' : ''}`}>
          <div>{r.room && <img src={r.room} alt="" decoding="sync" draggable={false} />}</div>
        </div>
      ))}
    </div>
  );
}
