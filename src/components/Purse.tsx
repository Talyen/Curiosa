import { type RefObject, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { sfx } from '../audio';
import { type CoinsFrom, handCoins, pourCoins, swell } from '../flight';
import type { Bounty } from '../game/run';
import { haptic } from '../haptics';
import { prefersReducedMotion } from '../motion';

/** When the first coin leaves, how far apart coins leave, and how long each takes, at normal speed. */
const FIRST_MS = 330;
const COIN_MS = 55;
const FALL_MS = 460;
/** The least time between one source and the next, so each is seen by itself. */
const TURN_MS = 330;
/** Beyond this many, each coin is worth more than a dollar. */
const MOST_COINS = 10;
const LINGER_MS = 1900;
const ROLL_MS = 650;
/** A deal across the counter: at most this many coins, how far apart they leave, and how long each takes. */
const DEAL = { most: 6, step: 48, fall: 400 };

interface Payment { name: string; worth: number; from: CoinsFrom; leaves: number[] }

/** What the last fight paid, source by source, and when each coin of it leaves. */
function paymentsOf(bounty: Bounty): Payment[] {
  let at = FIRST_MS;
  return ([
    ['bounty', bounty.reward, 'foe'],
    ['plays', bounty.unusedPlays, 'plays'],
    ['interest', bounty.interest, 'purse'],
    ['Coin Carp', bounty.mintingBonus, 'foe'],
  ] as const).filter(([, worth]) => worth > 0).map(([name, worth, from]) => {
    const leaves = Array.from({ length: Math.min(MOST_COINS, worth) }, (_, i) => at + i * COIN_MS);
    at += Math.max(TURN_MS, leaves.length * COIN_MS + 140);
    return { name, worth, from, leaves };
  });
}
const lastOf = (payments: Payment[]) => (payments.at(-1)?.leaves.at(-1) ?? 0) + FALL_MS;
const totalOf = (payments: Payment[]) => payments.reduce((sum, { worth }) => sum + worth, 0);

/** A fight pays once, on whichever screen comes after it first. */
const poured = new WeakSet<Bounty>();
/** Paid on the table, before the screen that follows. */
export const markPaid = (bounty: Bounty) => { poured.add(bounty); };
const isOwed = (bounty: Bounty | null): bounty is Bounty => Boolean(bounty && !poured.has(bounty));
/** How long the paying takes, at normal speed. */
export const payoutMs = (bounty: Bounty | null) => (isOwed(bounty) ? lastOf(paymentsOf(bounty)) : 0);

/**
 * The purse beside the act, and under it what the last fight paid. Each source is named as its own coins come in from
 * where they were earned, and the purse counts them as they land. It writes to its own text, so the screen around it
 * doesn't render again for every coin.
 */
export function Purse({ gold, bounty, seat, pace, purse }: {
  gold: number;
  bounty: Bounty | null;
  /** Where the purse is shown, as it is in a fight. */
  seat: HTMLElement | null;
  pace: number;
  purse?: RefObject<HTMLSpanElement | null>;
}) {
  const [due] = useState(() => (isOwed(bounty) ? bounty : null));
  const [payments] = useState(() => (due ? paymentsOf(due) : []));
  const [initial] = useState(due?.from ?? gold);
  const [told, setTold] = useState(Boolean(due));
  const shown = useRef(initial);
  const text = useRef<HTMLSpanElement>(null);
  const own = useRef<HTMLSpanElement>(null);
  const coins = purse ?? own;
  const ledger = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const from = shown.current;
    const show = (value: number) => {
      if (value !== shown.current && text.current) text.current.textContent = String(value);
      shown.current = value;
    };
    if (from === gold) return;
    const name = (i: number) => ledger.current?.children[i]?.setAttribute('data-paid', '');

    if (due && !poured.has(due) && from === due.from && gold === from + totalOf(payments)) {
      const timers: number[] = [];
      const after = (ms: number, act: () => void) => timers.push(window.setTimeout(act, ms * pace));
      after(lastOf(payments) + LINGER_MS, () => setTold(false));
      if (prefersReducedMotion()) {
        payments.forEach((_, i) => name(i));
        after(FIRST_MS, () => { poured.add(due); sfx.payout(); });
        show(gold);
        return () => timers.forEach(clearTimeout);
      }
      const flying: Animation[] = [];
      let paid = from;
      let extra = 0;
      payments.forEach(({ worth, from: where, leaves }, i) => {
        const before = paid;
        paid += worth;
        after(leaves[0]!, () => {
          poured.add(due);
          name(i);
          if (i === 0) sfx.payout();
          flying.push(...pourCoins(coins.current, where, leaves.map((ms) => (ms - leaves[0]!) * pace), FALL_MS * pace));
        });
        leaves.forEach((ms, n) => {
          const step = i === 0 ? 0 : ++extra;
          after(ms + FALL_MS, () => {
            show(before + Math.round((worth * (n + 1)) / leaves.length));
            haptic.tick(false);
            if (step) sfx.coinIn(step);
          });
        });
        after(leaves.at(-1)! + FALL_MS, () => swell(coins.current, 1.2));
      });
      return () => {
        timers.forEach(clearTimeout);
        flying.forEach((a) => a.cancel());
      };
    }

    // Spending, or a deal made before every coin was in.
    if (due) {
      poured.add(due);
      setTold(false);
    }
    swell(coins.current, gold > from ? 1.16 : 0.9);
    if (prefersReducedMotion()) return show(gold);
    const paid = gold < from;
    const moved = Math.min(DEAL.most, Math.abs(gold - from));
    const leaves = Array.from({ length: moved }, (_, i) => i * DEAL.step * pace);
    // Paid coins are out of the purse as they leave it, and coins coming back count as they land.
    if (handCoins(coins.current, paid, leaves, DEAL.fall * pace)) {
      const timers = leaves.flatMap((ms, i) => [
        window.setTimeout(() => show(from + Math.round((gold - from) * (i + 1) / moved)), paid ? ms : ms + DEAL.fall * pace),
        window.setTimeout(() => {
          sfx.coinOver(i, paid);
          haptic.tick(false);
        }, ms + DEAL.fall * pace),
      ]);
      return () => timers.forEach(clearTimeout);
    }
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.max(0, Math.min(1, (now - start) / ROLL_MS));
      show(Math.round(from + (gold - from) * (1 - Math.pow(1 - t, 3))));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gold]);

  const face = <span ref={coins} className="shop-gold">$<span ref={text}>{initial}</span></span>;
  return (
    <>
      {seat ? createPortal(face, seat) : face}
      {due && (
        <div ref={ledger} className={`shop-bounty meta-strip ${told ? 'is-visible' : ''}`} aria-hidden={!told}>
          {payments.map(({ name, worth }) => <span key={name}>+${worth} {name === 'plays' && <span className="is-spare">unused </span>}{name}</span>)}
        </div>
      )}
    </>
  );
}
