import { type RefObject, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { sfx } from './audio';
import { hushTooltips } from './components/Tooltip';
import { haptic } from './haptics';
import { GLIDE, prefersReducedMotion, released } from './motion';

/** How far a press travels before it carries something and is no longer a press. A finger is less steady. */
const CARRY_START = { mouse: 6, touch: 10 };
/** The player's side of the table begins at least this far above their own things. */
const EDGE = 24;
/** A deal that never came through gives the thing back. */
const GIVE_UP_MS = 700;

export interface ShopDrag {
  /** Follows what is being carried. Its price lights while letting go would make the deal. */
  aim: (carried: HTMLElement, y: number) => boolean;
  /** Lets go of it. True if that made the deal, and otherwise it has to go back where it lay. */
  release: (carried: HTMLElement, y: number) => boolean;
  /** Nothing is carried any more. */
  rest: () => void;
  /** The deal just asked for went through. */
  accept: () => void;
}

/** Where the player's own side begins, wherever the window has put their things: halfway across any open felt above them. */
const edgeOf = (host: HTMLElement) => {
  const boxes = (what: string) => [...host.querySelectorAll(what)].map((el) => el.getBoundingClientRect());
  const mineBoxes = boxes('.curio-shelf, .satchel');
  const goodsBoxes = boxes(host.querySelector('.crate-room') ? '.crate-things' : '.goods-spot');
  if (!mineBoxes.length || !goodsBoxes.length) return Number.NaN;
  const mine = Math.min(...mineBoxes.map((r) => r.top));
  const goods = Math.max(...goodsBoxes.map((r) => r.bottom));
  return Math.min(mine - EDGE, (goods + mine) / 2);
};

const isGoods = (el: HTMLElement) => el.matches('.shop-offer');

/**
 * Goods can be carried to the player's side of the table to buy them, and the player's things to the shop's side to
 * sell them. This only moves what lies there and then presses its own button, so a drag and a press make the same deal.
 * `traded` is whatever a deal changes. The Curio shelf moves its own, since they are also put in order there.
 */
export function useShopDrag(shop: RefObject<HTMLElement | null>, traded: unknown[]): ShopDrag {
  const accepted = useRef(false);
  /** Puts back what was let go into a deal, once the table has changed or the deal has come to nothing. */
  const parting = useRef<(() => void) | null>(null);
  const giveUp = useRef(0);

  const drag = useMemo<ShopDrag>(() => {
    let cachedEdge: number | null = null;
    const currentEdge = (host: HTMLElement) => {
      if (cachedEdge === null) cachedEdge = edgeOf(host);
      return cachedEdge;
    };
    const lands = (carried: HTMLElement, y: number) => {
      const host = shop.current;
      if (!host) return false;
      const edge = currentEdge(host);
      if (Number.isNaN(edge)) return false;
      return isGoods(carried) ? y > edge : y < edge && Boolean(carried.querySelector('button.sell-tag'));
    };
    const light = (on: boolean) => {
      const host = shop.current;
      if (!host || on === host.hasAttribute('data-deal')) return;
      host.toggleAttribute('data-deal', on);
      if (!on) return;
      sfx.uiTab();
      haptic.tap();
    };
    return {
      aim: (carried, y) => {
        const made = lands(carried, y);
        light(made && !carried.dataset.short);
        return made;
      },
      release: (carried, y) => {
        light(false);
        const made = lands(carried, y);
        cachedEdge = null;
        if (!made) return false;
        accepted.current = false;
        (isGoods(carried) ? carried : carried.querySelector<HTMLElement>('.sell-tag'))?.click();
        if (!accepted.current) return false;
        parting.current?.();
        const sold = !isGoods(carried);
        // What is sold leaves by its own copy. Goods stay where they were let go until they turn up among the player's things.
        if (sold) carried.style.visibility = 'hidden';
        parting.current = () => {
          window.clearTimeout(giveUp.current);
          parting.current = null;
          carried.style.transition = 'none';
          carried.style.translate = carried.style.visibility = '';
          // Read, so the browser puts it back before it may glide again.
          carried.getBoundingClientRect();
          carried.style.transition = '';
          carried.classList.remove('is-held');
        };
        giveUp.current = window.setTimeout(() => parting.current?.(), GIVE_UP_MS);
        return true;
      },
      rest: () => {
        cachedEdge = null;
        light(false);
        hushTooltips(false);
      },
      accept: () => { accepted.current = true; },
    };
  }, [shop]);

  useLayoutEffect(() => {
    parting.current?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, traded);

  useEffect(() => {
    const host = shop.current;
    if (!host) return;
    let now: { el: HTMLElement; pointer: number; x: number; y: number; far: number; live: boolean } | null = null;
    let swallow = false;

    /** Ends the carry, and answers with what was carried if it had begun to move. */
    const end = () => {
      const el = now?.live ? now.el : null;
      now = null;
      if (!el) return null;
      delete host.dataset.carry;
      swallow = true;
      window.setTimeout(() => { swallow = false; }, 0);
      return el;
    };
    const home = (el: HTMLElement) => {
      const from = el.style.translate;
      el.style.transition = 'none';
      el.style.translate = '';
      el.classList.remove('is-held');
      // Read, so its own transition doesn't carry it home as well.
      el.getBoundingClientRect();
      el.style.transition = '';
      sfx.goods(false);
      if (prefersReducedMotion() || !el.isConnected) return;
      released(el.animate([{ translate: from }, { translate: '0 0' }], { duration: 280, easing: GLIDE }));
    };
    const cancel = () => {
      const el = end();
      if (!el) return;
      drag.rest();
      home(el);
    };

    const down = (e: PointerEvent) => {
      if (!e.isPrimary || e.button !== 0 || now || parting.current) return;
      const at = e.target instanceof Element ? e.target : e.target instanceof Node ? e.target.parentElement : null;
      const el = at?.closest<HTMLElement>('.shop-offer:enabled') ?? at?.closest('.satchel-slot:enabled')?.closest<HTMLElement>('.carried-spot');
      if (!el) return;
      now = { el, pointer: e.pointerId, x: e.clientX, y: e.clientY, far: e.pointerType === 'mouse' ? CARRY_START.mouse : CARRY_START.touch, live: false };
    };
    const move = (e: PointerEvent) => {
      if (!now || e.pointerId !== now.pointer) return;
      // A press let go beyond the window never reported back.
      if (!e.buttons || !now.el.isConnected) {
        cancel();
        now = null;
        return;
      }
      const [x, y] = [e.clientX - now.x, e.clientY - now.y];
      if (!now.live) {
        if (Math.hypot(x, y) < now.far) return;
        now.live = true;
        // The press is over for whatever was timing it.
        (now.el.querySelector('.satchel-slot') ?? now.el).dispatchEvent(new PointerEvent('pointercancel', { bubbles: true, pointerId: e.pointerId }));
        hushTooltips(true);
        now.el.classList.add('is-held');
        host.dataset.carry = isGoods(now.el) ? 'goods' : 'things';
        sfx.goods(true);
      }
      now.el.style.translate = `${x}px ${y}px`;
      drag.aim(now.el, e.clientY);
    };
    const up = (e: PointerEvent) => {
      if (!now || e.pointerId !== now.pointer) return;
      const el = end();
      if (!el) return;
      const made = drag.release(el, e.clientY);
      drag.rest();
      if (!made) home(el);
    };
    const canceled = (e: PointerEvent) => {
      if (e.isTrusted && e.pointerId === now?.pointer) cancel();
    };
    // Letting go over the thing itself would press it as well.
    const click = (e: MouseEvent) => {
      if (!swallow || !e.isTrusted) return;
      e.preventDefault();
      e.stopPropagation();
    };

    host.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', canceled);
    window.addEventListener('blur', cancel);
    window.addEventListener('click', click, true);
    return () => {
      cancel();
      parting.current?.();
      window.clearTimeout(giveUp.current);
      host.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', canceled);
      window.removeEventListener('blur', cancel);
      window.removeEventListener('click', click, true);
    };
  }, [shop, drag]);

  return drag;
}
