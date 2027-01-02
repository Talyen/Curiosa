import { type CSSProperties, useEffect, useLayoutEffect, useRef, useState } from 'react';
import shopkeeperArt from '../assets/shop/shopkeeper.webp';
import { sfx } from '../audio';
import { deckWaits } from '../deal';
import { RELIC_POOL } from '../game/data';
import { haptic } from '../haptics';
import { ARRIVE, GLIDE, prefersReducedMotion, released } from '../motion';
import { crateRoom } from '../rooms';
import { CurioArt } from './CurioArt';
import { extractGlossary, RichEffectText } from './RichEffectText';
import { Tooltip } from './Tooltip';
import { Meanings, TooltipText } from './TooltipText';
import './opening.css';

/** The three drawers that stand open in the shopkeeper's painting, as shares of it. */
const DRAWERS = [{ x: 0.125, y: 0.12 }, { x: 0.2, y: 0.33 }, { x: 0.325, y: 0.51 }];
/** How long the drawers take to have the rest back before the table is cleared. */
const SHUT_MS = 380;

/**
 * Before the first fight the shopkeeper has unlocked three drawers. The first Curio is free, because whoever carries one
 * comes back for more. Each comes out of its own drawer, and those not wanted go back in.
 */
export function OpeningRoom({ offers, keeps, pace, onKeep }: {
  offers: string[];
  /** How many of them are the player's to keep. */
  keeps: number;
  pace: number;
  onKeep: (ids: string[]) => void;
}) {
  const [chosen, setChosen] = useState<string[]>([]);
  const room = useRef<HTMLElement>(null);
  const leaving = useRef(0);
  const done = chosen.length === keeps;
  const things = offers.flatMap((id) => RELIC_POOL.find((r) => r.id === id) ?? []);

  /** From a picture's place to the drawer it belongs in. */
  const drawerOf = (picture: Element, i: number) => {
    const shop = room.current!.querySelector('.opening-keeper')!.getBoundingClientRect();
    const at = picture.getBoundingClientRect();
    const drawer = DRAWERS[i]!;
    return `translate(${shop.left + shop.width * drawer.x - at.left - at.width / 2}px, ${shop.top + shop.height * drawer.y - at.top - at.height / 2}px)`;
  };

  useLayoutEffect(() => {
    if (prefersReducedMotion()) return;
    room.current!.querySelectorAll('.opening-picture').forEach((picture, i) => {
      const drawer = drawerOf(picture, i);
      released(picture.animate([
        { transform: `${drawer} rotate(-14deg) scale(0.12)`, opacity: 0, easing: 'ease-out' },
        { transform: `${drawer} translateY(-12%) rotate(-10deg) scale(0.2)`, opacity: 1, offset: 0.28, easing: GLIDE },
        { transform: 'none', opacity: 1 },
      ], { duration: 640 * pace, delay: (260 + i * 150) * pace, fill: 'backwards' }));
    });
    // They come out once, however the speed changes afterward.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    deckWaits();
    sfx.undone('lock');
    const timers = prefersReducedMotion() ? [] : offers.map((_, i) => window.setTimeout(() => sfx.goods(true), (300 + i * 150) * pace));
    return () => [...timers, leaving.current].forEach((timer) => window.clearTimeout(timer));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const press = (id: string) => {
    if (done) return;
    const next = chosen.includes(id) ? chosen.filter((other) => other !== id) : [...chosen, id];
    setChosen(next);
    haptic.press();
    sfx.goods(next.length > chosen.length);
    if (next.length < keeps) return;
    if (prefersReducedMotion()) return onKeep(next);
    room.current!.querySelectorAll('.opening-thing').forEach((thing, i) => {
      const picture = thing.querySelector('.opening-picture')!;
      // The one kept comes up to the player while the rest go back, and it leaves for the fight from there.
      if (next.includes(offers[i]!)) {
        picture.animate([
          { transform: 'none', easing: ARRIVE },
          { transform: 'scale(1.13)', offset: 0.7 },
          { transform: 'scale(1.1)' },
        ], { duration: SHUT_MS * pace, fill: 'forwards' });
        return;
      }
      const drawer = drawerOf(picture, i);
      picture.animate([
        { transform: 'none', opacity: 1, easing: GLIDE },
        { transform: `${drawer} scale(0.2)`, opacity: 1, offset: 0.85 },
        { transform: `${drawer} scale(0.12)`, opacity: 0 },
      ], { duration: SHUT_MS * pace, fill: 'forwards' });
    });
    leaving.current = window.setTimeout(() => {
      sfx.uiClick();
      onKeep(next);
    }, SHUT_MS * pace);
  };

  return (
    <section ref={room} className="opening-room" aria-labelledby="opening-name" data-done={done || undefined}
      style={{ '--beat': `${pace}ms` } as CSSProperties}>
      <img className="opening-back" src={crateRoom} alt="" aria-hidden="true" decoding="sync" draggable={false} />
      <img className="opening-keeper" src={shopkeeperArt} alt="" aria-hidden="true" decoding="sync" draggable={false} />
      <div className="opening-offer">
        <h1 className="opening-name" id="opening-name">{keeps > 1 ? 'The First Two Are Free' : 'The First One Is Free'}</h1>
        <div className="opening-things" role="group" aria-label={keeps > 1 ? 'Keep two Curios' : 'Keep one Curio'}>
          {things.map((relic, i) => (
            <Tooltip key={relic.id} triggerMode="long-press" preferred="top" disabled={!extractGlossary(relic.description).length}
              content={<TooltipText title={relic.name}><Meanings rule={relic.description} /></TooltipText>}>
              <button type="button" className="opening-thing" style={{ '--i': i, '--accent': relic.accent } as CSSProperties}
                aria-pressed={keeps > 1 ? chosen.includes(relic.id) : undefined} onClick={() => press(relic.id)}>
                <span className="opening-picture" data-keep={chosen.includes(relic.id) ? `curio-${relic.id}` : undefined}><CurioArt relic={relic} /></span>
                <span className="opening-thing-name">{relic.name}</span>
                <span className="opening-thing-rule"><RichEffectText text={relic.description} /></span>
              </button>
            </Tooltip>
          ))}
        </div>
      </div>
    </section>
  );
}
