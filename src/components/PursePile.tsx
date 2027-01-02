import { type CSSProperties, useEffect, useState } from 'react';
import coinSheet from '../assets/effects/coin.webp';
import { MAX_INTEREST } from '../game/run';
import './purse-pile.css';

/** Where the table has room for it. Elsewhere the purse stays a number beside the act. */
export const PILE_ROOM = '(min-width: 1101px) and (min-height: 701px)';

const FIVE = 5;
const TEN = 10;
/** What earns interest stands in front. */
const FRONT = MAX_INTEREST * FIVE;
/** The rest stands behind in stacks twice as tall, so the pile never grows wider. Past four of those, the number says it. */
const MOST = FRONT + MAX_INTEREST * TEN;
/** How far one stack stands from the next, how far behind the second row is, and how thick a coin is, in coins. */
const APART = 1.1;
const BEHIND = 0.5;
const THICK = 0.15;
/** Loose coins lie nearest the player, in front of the stacks. */
const LOOSE = [[0.5, 0.74], [1.42, 0.86], [2.3, 0.7], [3.1, 0.84]] as const;

/** Where a coin lies, in coin widths from the foot of the first stack. */
function lay(i: number, stacked: number): { x: number; y: number; z: number; back?: boolean; cell: number } {
  if (i >= stacked) {
    const [x, y] = LOOSE[i - stacked]!;
    return { x, y, z: 300 + i, cell: 24 + ((i * 7 + 3) % 24) };
  }
  if (i < FRONT) {
    const stack = Math.floor(i / FIVE);
    return { x: stack * APART, y: (stack % 2) * 0.1 - (i % FIVE) * THICK, z: 100 + i, cell: 0 };
  }
  const over = i - FRONT;
  const stack = Math.floor(over / TEN);
  return { x: (stack + 0.5) * APART, y: -BEHIND - (stack % 2) * 0.08 - (over % TEN) * THICK, z: over, back: true, cell: 0 };
}

/** The player's gold, lying by what they own. Reading something for sale draws out the coins it would take. */
export function PursePile({ gold, seat }: { gold: number; seat: (el: HTMLElement | null) => void }) {
  const [cost, setCost] = useState(0);
  useEffect(() => {
    const read = (event: Event) => setCost(Number((event.target as Element | null)?.closest?.<HTMLElement>('[data-cost]')?.dataset.cost ?? 0));
    document.addEventListener('pointerover', read);
    document.addEventListener('focusin', read);
    return () => {
      document.removeEventListener('pointerover', read);
      document.removeEventListener('focusin', read);
    };
  }, []);
  const loose = gold % FIVE;
  const stacked = Math.min(gold - loose, MOST);
  const shown = stacked + loose;
  const drawn = cost <= gold ? Math.min(cost, shown) : 0;
  return (
    <div className="purse-pile" aria-hidden="true">
      <span className="purse-coins" style={{ '--coins': `url(${coinSheet})` } as CSSProperties}>
        {Array.from({ length: shown }, (_, i) => {
          const { x, y, z, back, cell } = lay(i, stacked);
          return (
            <i key={i} className={`purse-coin ${back ? 'is-back' : ''}`} data-drawn={i >= shown - drawn || undefined}
              style={{ zIndex: z, '--x': x, '--y': y, '--col': cell % 24, '--row': Math.floor(cell / 24), '--n': shown - i } as CSSProperties}><b /></i>
          );
        })}
      </span>
      <span ref={seat} className="purse-sum" />
    </div>
  );
}
