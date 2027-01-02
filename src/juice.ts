import { prefersReducedMotion, released } from './motion';

export const middle = (el: Element): [number, number] => {
  const r = el.getBoundingClientRect();
  return [r.left + r.width / 2, r.top + r.height / 2];
};

/* ---- The table feels a hit: what lies around the opponent is pushed away from it, nearest first ---- */
export function shockTable(struck: Element | null, weight: number, pace: number) {
  if (!struck?.closest('.felt-arena') || prefersReducedMotion() || weight < 0.12) return;
  const [cx, cy] = middle(struck);
  const reach = 9 + 30 * Math.min(1.3, weight);
  const around = struck.closest('.felt-arena')!.querySelectorAll<HTMLElement>('.curio-seat:not(.is-free), .card-flip-slot.is-unplayed');
  for (const el of around) {
    const [x, y] = middle(el);
    const [dx, dy] = [x - cx, y - cy];
    const far = Math.hypot(dx, dy) || 1;
    const push = reach * Math.max(0.3, 1 - far / 1300);
    const to = (k: number) => `${((dx / far) * push * k).toFixed(1)}px ${((dy / far) * push * k * 0.8).toFixed(1)}px`;
    const turn = Math.sign(dx || 1) * push * 0.2;
    released(el.animate([
      { translate: '0px 0px', rotate: '0deg', easing: 'cubic-bezier(0.1, 0.7, 0.3, 1)' },
      { translate: to(1), rotate: `${turn.toFixed(2)}deg`, offset: 0.2, easing: 'cubic-bezier(0.5, 0, 0.5, 1)' },
      { translate: to(-0.22), rotate: `${(-turn * 0.35).toFixed(2)}deg`, offset: 0.58, easing: 'ease-in-out' },
      { translate: to(0.06), rotate: '0deg', offset: 0.82, easing: 'ease-in-out' },
      { translate: '0px 0px', rotate: '0deg' },
    ], { duration: 520 * pace, delay: far * 0.14 * pace }));
  }
}
