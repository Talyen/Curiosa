import { prefersReducedMotion } from './motion';

/** A Curio acts this long before the count changes, so what it sends arrives with the new number. */
export const LEAD_MS = 130;

/** What a Curio adds crosses the felt to the number it changes, so the eye arrives there with it. A multiplier sends more. */
export function sendToCount(relicId: string, kind: 'power' | 'mult' | 'xmult', pace: number): void {
  if (prefersReducedMotion()) return;
  const table = document.querySelector<HTMLElement>('.felt-table');
  const seat = table?.querySelector(`[data-curio="${relicId}"]`);
  const number = table?.querySelector(`.spell-equation .${kind === 'power' ? 'is-power' : 'is-mult'}`);
  if (!table || !seat || !number) return;
  const felt = table.getBoundingClientRect();
  const middle = (el: Element) => {
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2 - felt.left, y: r.top + r.height / 2 - felt.top };
  };
  const [from, to] = [middle(seat), middle(number)];
  const turn = Math.atan2(to.y - from.y, to.x - from.x).toFixed(3);
  const at = (share: number, long: number) =>
    `translate(${(from.x + (to.x - from.x) * share).toFixed(1)}px, ${(from.y + (to.y - from.y) * share).toFixed(1)}px) rotate(${turn}rad) scaleX(${long})`;
  const streak = document.createElement('i');
  streak.className = `curio-streak is-${kind}`;
  streak.setAttribute('aria-hidden', 'true');
  table.append(streak);
  const trip = streak.animate(
    [
      { transform: at(0, 0.2), opacity: 0, easing: 'cubic-bezier(0.5, 0, 0.9, 0.6)' },
      { transform: at(0.3, 0.8), opacity: 1, offset: 0.4, easing: 'linear' },
      { transform: at(0.95, 1), opacity: 1, offset: 0.88, easing: 'linear' },
      { transform: at(1, 0.2), opacity: 0 },
    ],
    { duration: LEAD_MS * 1.12 * pace, fill: 'both' }
  );
  trip.onfinish = trip.oncancel = () => streak.remove();
}
