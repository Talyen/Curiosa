import { Component, type RefObject } from 'react';
import { copiesOf } from '../flight';
import { ARRIVE, GLIDE, prefersReducedMotion, released } from '../motion';

const SLIDE_MS = 320;
const ARRIVE_MS = 300;
const LEAVE_MS = 150;

interface SettleProps {
  /** Where to look. */
  host: RefObject<HTMLElement | null>;
  /** What to watch in it, as a selector. */
  things: string;
  /** Things among them that are brought in another way, so they only slide and fade. */
  brought?: string;
  /** Something that covers all the rest while it is up, so what goes from under it goes unseen. */
  over?: string;
  /** Let the host itself change height over time. For a sheet whose pages are of different lengths. */
  grow?: boolean;
  /** Off while something else moves the same things. */
  active?: boolean;
}

interface Before {
  height: number;
  lay: Map<HTMLElement, { at: DOMRect; parent: Element | null; scroll: number }>;
}

const slides = new WeakMap<Element, Animation>();
const away = (el: Element, among: Set<Element>) => {
  for (let up = el.parentElement; up; up = up.parentElement) if (among.has(up)) return up;
  return null;
};

/** Where something lies at its own size. What was just pressed is drawn a little small, and a copy that narrow would wrap its words. */
const place = (node: HTMLElement) => {
  const at = node.getBoundingClientRect();
  const [width, height] = [node.offsetWidth, node.offsetHeight];
  const off = Math.abs(width - at.width);
  if (off < 0.75 || off > width * 0.1) return at;
  return new DOMRect(at.left + (at.width - width) / 2, at.top + (at.height - height) / 2, width, height);
};

/**
 * Nothing blinks and nothing jumps. Put one beside the things it watches: whenever they are drawn again, what has a new
 * place slides to it, what is gone fades from where it lay, and what is new rises in. Things that bring their own
 * entrance keep it. It reads where everything is at the last moment before the page changes.
 */
export class Settle extends Component<SettleProps> {
  getSnapshotBeforeUpdate(earlier: SettleProps): Before | null {
    const host = this.props.host.current;
    if (!host || (earlier.active === false && this.props.active === false) || prefersReducedMotion() || !host.offsetWidth) return null;
    const lay: Before['lay'] = new Map();
    for (const node of host.querySelectorAll<HTMLElement>(this.props.things)) {
      const at = place(node);
      if (at.width && !node.closest('.is-ghost')) {
        lay.set(node, { at, parent: node.parentElement, scroll: node.scrollTop });
      }
    }
    return { height: host.offsetHeight, lay };
  }

  componentDidUpdate(_: SettleProps, __: unknown, before: Before | null) {
    const host = this.props.host.current;
    // Asking for the width also settles where the cards' own transitions start from. Skipped, a hurried hand jumps.
    if (!host || !before || !host.offsetWidth) return;

    const now = [...host.querySelectorAll<HTMLElement>(this.props.things)].filter((node) => !node.closest('.is-ghost'));
    // Everything is read before anything is set going, so one slide can't disturb where the next is thought to be.
    now.forEach((node) => slides.get(node)?.cancel());
    const moved = new Map<Element, { x: number; y: number }>();
    const fresh = new Set<Element>();
    for (const node of now) {
      const to = place(node);
      const was = before.lay.get(node);
      if (!to.width) continue;
      if (was) moved.set(node, { x: was.at.left - to.left, y: was.at.top - to.top });
      else fresh.add(node);
    }
    const carriers = new Set(moved.keys());
    moved.forEach(({ x, y }, node) => {
      const carrier = away(node, carriers);
      const by = carrier && moved.get(carrier);
      const [dx, dy] = [x - (by?.x ?? 0), y - (by?.y ?? 0)];
      if (Math.hypot(dx, dy) < 1.5) return;
      slides.set(node, released(node.animate([{ translate: `${dx}px ${dy}px` }, { translate: '0 0' }], { duration: SLIDE_MS, easing: GLIDE })));
    });

    // Copies are laid once the slides are set, for a box that slides becomes the frame they are measured from.
    const gone = new Set<Element>([...before.lay.keys()].filter((node) => !node.isConnected));
    const covered = this.props.over && host.querySelector(`${this.props.over}:not(.is-ghost)`);
    const left = covered ? [] : [...before.lay].filter(([node]) => gone.has(node) && !away(node, gone));
    copiesOf(left.map(([source, { at, parent }]) => ({ source, from: at, host: parent?.isConnected ? parent : host }))).forEach((ghost, i) => {
      const { scroll } = left[i]![1];
      // Setting this lays the page out again, and few of them scroll.
      if (scroll) ghost.scrollTop = scroll;
      const leave = ghost.animate(
        [{ opacity: 1 }, { opacity: 0 }],
        { duration: LEAVE_MS, easing: GLIDE, fill: 'forwards' }
      );
      leave.onfinish = leave.oncancel = () => ghost.remove();
    });

    for (const node of fresh) {
      // Its own entrance, or that of the parts it is made of, is enough.
      if (this.props.brought && node.matches(this.props.brought)) continue;
      if (away(node, fresh) || [node, ...node.children].some((el) => el.getAnimations().length)) continue;
      slides.set(node, released(node.animate([{ opacity: 0, translate: '0 8px' }, { opacity: 1, translate: '0 0' }], { duration: ARRIVE_MS, delay: 100, easing: ARRIVE, fill: 'backwards' })));
    }
  }

  render() {
    return null;
  }
}
