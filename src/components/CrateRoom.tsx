import { type CSSProperties, type ReactNode, useLayoutEffect, useRef } from 'react';
import { sfx } from '../audio';
import { arriveFrom } from '../flight';
import { haptic } from '../haptics';
import { prefersReducedMotion } from '../motion';
import { crateRoom } from '../rooms';
import type { CrateKind } from '../game/run';
import { RichEffectText } from './RichEffectText';
import { CrateArt } from './ShopArt';
import './crate-room.css';

/** When the lid gives, after the crate has been set down and has rattled. Matches crate-room.css. */
const BURST_MS = 600;

/** One thing that was in it. The picture is what is taken, and its rule stands beside it. */
export interface CrateThing {
  id: string;
  name: string;
  rule: string;
  picture: ReactNode;
  /** It has a finish, so it comes out after the rest. */
  find?: boolean;
}

interface CrateRoomProps {
  name: string;
  kind: CrateKind;
  things: CrateThing[];
  /** Where the crate stood in the shop. Without it, it was opened before this screen was. */
  from: DOMRect | null;
  /** Once it is over: what was taken, or an empty name for nothing. */
  taken: string | null;
  pace: number;
  onLeave: () => void;
}

/** An opened crate has the table to itself above what is carried, which stays in reach to make room for more. */
export function CrateRoom({ name, kind, things, from, taken, pace, onLeave }: CrateRoomProps) {
  const crate = useRef<HTMLDivElement>(null);
  const bursts = Boolean(from) && !prefersReducedMotion();

  useLayoutEffect(() => {
    if (!from || !crate.current) {
      if (from) sfx.crate();
      return;
    }
    arriveFrom(crate.current, from, pace);
    sfx.goods(true);
    const burst = window.setTimeout(() => { sfx.crate(); haptic.hit(0.2, false); }, BURST_MS * pace);
    return () => window.clearTimeout(burst);
    // It is brought in once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** When each comes out, in turns. What is finished waits for the rest to lie still. */
  const turnOf = (i: number) => (things[i]!.find ? things.length + 2 + things.slice(0, i).filter((t) => t.find).length * 4 : i);
  const over = { 'data-done': taken !== null || undefined, inert: taken !== null, style: { '--beat': `${pace}ms`, '--burst': bursts ? BURST_MS : 80 } as CSSProperties };

  return (
    <>
      <img className="crate-back" {...over} src={crateRoom} alt="" aria-hidden="true" decoding="sync" draggable={false} />
      <div className="crate-room" {...over}>
        <h2 className="crate-name">{name}</h2>
        <div className="crate-things" role="group" aria-label="From the crate, take one">
          {things.map((thing, i) => (
            <div key={thing.id} className={`crate-thing ${thing.id === taken ? 'is-taken' : ''}`} style={{ '--i': turnOf(i), '--from': i - (things.length - 1) / 2 } as CSSProperties}>
              {thing.picture}
              <h3><RichEffectText text={thing.name} /></h3>
              <p><RichEffectText text={thing.rule} /></p>
            </div>
          ))}
          {bursts && (
            <div ref={crate} className="crate-lands" aria-hidden="true">
              <i className="crate-light" />
              <div className="crate-rattle">
                {['is-lid', 'is-left', 'is-right', 'is-foot'].map((part) => <span key={part} className={part}><CrateArt kind={kind} /></span>)}
              </div>
            </div>
          )}
        </div>
      </div>
      {/* It stands where the way forward does, which waits until this is settled. */}
      <button type="button" className="crate-leave" {...over} onClick={onLeave}>Take Nothing</button>
    </>
  );
}
