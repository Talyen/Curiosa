import { prefersReducedMotion } from './motion';

/** A Curio acts this long before the count changes, so what it sends arrives with the new number. */
export const LEAD_MS = 330;

/** What a Curio adds is read under it, then thrown into the number it changes, so the eye arrives there with it. */
export function sendToCount(relicId: string, kind: 'power' | 'mult' | 'xmult', pace: number, badge: string): void {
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
  const tag = document.createElement('span');
  tag.className = `thrown-tag is-${kind}`;
  tag.setAttribute('aria-hidden', 'true');
  tag.textContent = badge;
  table.append(tag);
  const foot = { x: from.x, y: from.y + seat.getBoundingClientRect().height * 0.5 };
  const lie = (x: number, y: number) => `${(x - tag.offsetWidth / 2).toFixed(1)}px ${(y - tag.offsetHeight / 2).toFixed(1)}px`;
  const big = kind === 'xmult' ? 1.3 : 1;
  // It is read where it was earned, draws back, and is thrown into the number it changes.
  const thrown = tag.animate([
    { translate: lie(foot.x, foot.y - 12), scale: '0.5', opacity: 0, easing: 'cubic-bezier(0.2, 1.4, 0.4, 1)' },
    { translate: lie(foot.x, foot.y), scale: String(big), opacity: 1, offset: 0.24, easing: 'linear' },
    { translate: lie(foot.x, foot.y), scale: String(big), rotate: '0deg', offset: 0.5, easing: 'cubic-bezier(0.5, 0, 0.9, 0.6)' },
    { translate: lie(to.x, to.y), scale: String(big * 0.8), rotate: `${to.x > from.x ? 8 : -8}deg`, opacity: 1, offset: 0.97 },
    { translate: lie(to.x, to.y), scale: '0.4', opacity: 0 },
  ], { duration: LEAD_MS * 1.06 * pace, fill: 'both' });
  thrown.onfinish = thrown.oncancel = () => tag.remove();
}

/** A Stagger's Discard drops out of the broken notch, is read, and lands on the count it adds to. */
export const DISCARD_MS = 760;
export function sendDiscard(pace: number): void {
  if (prefersReducedMotion()) return;
  const table = document.querySelector<HTMLElement>('.felt-table');
  const bar = table?.querySelector('.monster-embedded-hp');
  const count = table?.querySelector('.is-discard .dock-count');
  if (!table || !bar || !count) return;
  const notch = table.querySelector('.hp-notch.is-broken')?.getBoundingClientRect();
  const [felt, under, to] = [table.getBoundingClientRect(), bar.getBoundingClientRect(), count.getBoundingClientRect()];
  const tag = document.createElement('span');
  tag.className = 'won-discard';
  tag.setAttribute('aria-hidden', 'true');
  tag.textContent = '+1';
  table.append(tag);
  const lie = (x: number, y: number) => `${(x - felt.left - tag.offsetWidth / 2).toFixed(1)}px ${(y - felt.top - tag.offsetHeight / 2).toFixed(1)}px`;
  const x = notch ? notch.left + notch.width / 2 : under.left + under.width / 2;
  const read = lie(x, under.bottom + tag.offsetHeight * 1.2);
  const fall = tag.animate([
    { translate: lie(x, under.bottom), scale: '0.3', opacity: 0, easing: 'cubic-bezier(0.2, 1.5, 0.4, 1)' },
    { translate: read, scale: '1.35', opacity: 1, offset: 0.3, easing: 'linear' },
    { translate: read, scale: '1.35', offset: 0.56, easing: 'cubic-bezier(0.5, 0, 0.9, 0.6)' },
    { translate: lie(to.left + to.width / 2, to.top + to.height / 2), scale: '0.85', opacity: 1, offset: 0.96 },
    { translate: lie(to.left + to.width / 2, to.top + to.height / 2), scale: '0.6', opacity: 0 },
  ], { duration: DISCARD_MS * 1.03 * pace, fill: 'both' });
  fall.onfinish = fall.oncancel = () => tag.remove();
}
