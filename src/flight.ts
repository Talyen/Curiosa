import { prefersReducedMotion } from './motion';

/** How long something takes to cross the table, at normal speed. */
export const FLIGHT_MS = 380;

const LIFT = 'cubic-bezier(0.3, 0, 0.2, 1)';

const between = (from: DOMRect, to: DOMRect) =>
  `${from.left + from.width / 2 - to.left - to.width / 2}px ${from.top + from.height / 2 - to.top - to.height / 2}px`;

/** Something has a new place on the table. It travels there from where it lay. */
export function arriveFrom(el: Element, from: DOMRect, speedScale: number) {
  if (prefersReducedMotion()) return;
  const to = el.getBoundingClientRect();
  if (!from.width || !to.width) return;
  el.animate(
    [
      { translate: between(from, to), scale: String(from.width / to.width), zIndex: 40 },
      { translate: '0 0', scale: '1', zIndex: 40 },
    ],
    { duration: FLIGHT_MS * speedScale, easing: LIFT }
  );
}

/** Something leaves the table for a place that doesn't show it, so a copy makes the trip and sinks in. */
export function sendTo(source: Element, target: Element | null, speedScale: number) {
  const table = document.querySelector('main');
  if (!table || !target || prefersReducedMotion()) return;
  const from = source.getBoundingClientRect();
  const to = target.getBoundingClientRect();
  if (!from.width || !to.width) return;
  const ghost = source.cloneNode(true) as HTMLElement;
  ghost.removeAttribute('id');
  ghost.querySelectorAll('[id]').forEach((node) => node.removeAttribute('id'));
  ghost.setAttribute('aria-hidden', 'true');
  ghost.inert = true;
  Object.assign(ghost.style, {
    position: 'fixed', inset: 'auto', left: `${from.left}px`, top: `${from.top}px`,
    width: `${from.width}px`, height: `${from.height}px`, margin: '0', zIndex: '60', pointerEvents: 'none',
    borderRadius: getComputedStyle(source).borderRadius,
  });
  table.append(ghost);
  const smaller = Math.min(0.6, Math.max(to.width / from.width, 0.2));
  const trip = ghost.animate(
    [
      { translate: '0 0', scale: '1', opacity: 1 },
      { opacity: 1, offset: 0.7 },
      { translate: between(to, from), scale: String(smaller), opacity: 0 },
    ],
    { duration: FLIGHT_MS * speedScale, easing: LIFT, fill: 'forwards' }
  );
  trip.onfinish = () => ghost.remove();
  trip.oncancel = () => ghost.remove();
}

/** A place takes something in, or gives it up. */
export function swell(el: Element | null | undefined, to = 1.14, delay = 0) {
  if (!el || prefersReducedMotion()) return;
  el.animate(
    [{ scale: '1' }, { scale: String(to), offset: 0.35 }, { scale: '1' }],
    { duration: 300, delay, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
  );
}
