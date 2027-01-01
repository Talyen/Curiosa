/** The only places that may scroll, which way, below what width if it matters, and why. Everything else has to fit. */
export const MAY_SCROLL = {
  '.coll-shelves': 'y', // every collection and what is in the open one
  '.guide-body': 'y', // sheets the player reads: rules, options, the deck
  '.end-earned[data-more]': 'y', // a first win can add two dozen things, more than a phone has room for
  '.shop-detail': 'y', // a picked-out thing's choices, on a phone
  '.dialog-tabs': 'x', // section names, on a phone
};

// These functions execute in the page, once per operation rather than one round trip per frame.
export async function locate({ selector, text, count, press, timeout }) {
  const deadline = performance.now() + timeout;
  let last;
  for (;;) {
    const matches = [...document.querySelectorAll(selector)].filter(el =>
      (!press || !el.disabled) && el.checkVisibility({ visibilityProperty: true }) && el.textContent.includes(text));
    if (count === undefined ? matches.length > 0 : matches.length === count) {
      if (!press) return true;
      const el = matches[0];
      // The first shop press is guarded against input from the previous screen.
      const ready = Number(el.closest('[data-accepts-at]')?.dataset.acceptsAt);
      if (performance.now() < ready) {
        if (ready > deadline) throw new Error(`${selector} not ready for input`);
        await new Promise(requestAnimationFrame);
        continue;
      }
      el.scrollIntoView({ block: el.closest('.end-earned') ? 'center' : 'nearest', inline: 'nearest', behavior: 'instant' });
      const r = el.getBoundingClientRect();
      const x = r.left + r.width / 2;
      const y = r.top + r.height / 2;
      // A screen that has just opened can still be finding its places, and would move out from under the press.
      const moved = timeout && (!last || Math.hypot(x - last.x, y - last.y) > 1);
      last = { x, y };
      if (moved && performance.now() < deadline) {
        await new Promise(requestAnimationFrame);
        continue;
      }
      const hit = document.elementFromPoint(x, y);
      if (el.contains(hit)) return { x, y };
      if (performance.now() >= deadline) throw new Error(`${selector} blocked by ${hit?.outerHTML.slice(0, 120)}`);
    }
    if (!timeout) return null;
    if (performance.now() >= deadline) {
      throw new Error(`expected ${count ?? 'a visible'} ${selector} ${text}, found ${matches.length}`);
    }
    await new Promise(requestAnimationFrame);
  }
}

// A newly mounted screen can retain the previous screen's geometry for several
// frames on a busy renderer. Require quiet time on entry, not on every press.
// Without a graphics card a wide screen can take a second to draw, so running out of
// time only counts once there were enough frames to see it move. A layout that really
// keeps moving uses those up at once on any machine that draws them.
// The hand is put away below the edge while a play is counted, and lies still there for a
// moment afterwards. A hand that never comes back runs out of time, which is a fault too.
export async function stable() {
  const screen = document.querySelector('.new-run, .felt-arena, .shop-felt, .event-felt, .end-overlay');
  const entering = screen && screen !== window.lastLayoutScreen;
  window.lastLayoutScreen = screen;
  let since = performance.now();
  const began = performance.now();
  let last, frames = 0, drawn = 0, waited;
  const putAway = () => {
    const card = document.querySelector('.card-fan:not(.is-casting) .p-card');
    return card && card.getBoundingClientRect().top >= window.innerHeight;
  };
  // A slow machine can draw a card in the same place twice on its way into the hand.
  const gliding = () => document.getAnimations().some(({ effect, playState }) =>
    playState === 'running' && Number.isFinite(effect?.getComputedTiming().endTime) && effect.target?.closest('.card-fan')
    && effect.getKeyframes().some((frame) => 'translate' in frame || 'transform' in frame));
  do {
    await new Promise(requestAnimationFrame);
    drawn++;
    const boxes = [...document.querySelectorAll('button, h1, h2, input')].map(el => {
      const { x, y, width, height } = el.getBoundingClientRect();
      return [x, y, width, height].map(Math.round).join();
    }).join(';');
    if (boxes !== last || document.fonts.status === 'loading' || document.querySelector('.is-leaving, [data-closing]') || putAway() || gliding()) {
      since = performance.now();
      frames = 0;
    } else if (++frames >= 2 && (!entering || performance.now() - since >= 100)) {
      return true;
    }
    last = boxes;
    waited = performance.now() - began;
  } while (waited < 3000 || (drawn < 30 && waited < 20000));
  throw new Error(`layout never settled in ${drawn} frames over ${Math.round(waited)}ms`);
}

/* ---- What must hold. This runs in the page. ---- */

export function inspect(allowed, [above, aside, below] = [0, 0, 0]) {
  const problems = [];
  const W = window.innerWidth;
  const H = window.innerHeight;
  const name = (el) => {
    const words = (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 32);
    return `${el.tagName.toLowerCase()}${[...el.classList].slice(0, 2).map((c) => `.${c}`).join('')}${words ? ` "${words}"` : ''}`;
  };
  const root = document.scrollingElement;
  if (root.scrollHeight > H + 0.5) problems.push(`the page is ${root.scrollHeight - H}px too tall`);
  if (root.scrollWidth > W + 0.5) problems.push(`the page is ${root.scrollWidth - W}px too wide`);
  if (window.scrollY || window.scrollX) problems.push('the page has scrolled');

  const dialogs = [...document.querySelectorAll('dialog[open]')];
  const top = dialogs.at(-1) ?? document.querySelector('.game-viewport');
  const mayScroll = (el, axis) => Object.entries(allowed).some(([selector, on]) => on[0] === axis && W < (Number(on.slice(2)) || Infinity) && el.matches(selector));
  const scrolls = (style) => /auto|scroll/.test(style);
  const boxes = new Map();
  const styles = new Map();
  const styleOf = (el) => {
    let s = styles.get(el);
    if (!s) { s = getComputedStyle(el); styles.set(el, s); }
    return s;
  };
  for (const el of [top, ...top.querySelectorAll('*')]) {
    const style = styleOf(el);
    const x = scrolls(style.overflowX) && el.scrollWidth > el.clientWidth + 1;
    const y = scrolls(style.overflowY) && el.scrollHeight > el.clientHeight + 1;
    if (el instanceof HTMLImageElement && el.complete && !el.naturalWidth && el.checkVisibility()) {
      problems.push(`missing image ${el.getAttribute('src')}`);
    }
    if (x && !mayScroll(el, 'x')) problems.push(`${name(el)} scrolls sideways by ${el.scrollWidth - el.clientWidth}px`);
    if (y && !mayScroll(el, 'y')) problems.push(`${name(el)} scrolls by ${el.scrollHeight - el.clientHeight}px`);
    if (x || y) boxes.set(el, true);
    // A box that hides its overflow can still be moved, by focus for one, and then nothing brings it back.
    else if ((el.scrollTop || el.scrollLeft) && el.tagName !== 'INPUT') problems.push(`${name(el)} was moved out of place`);
  }
  /** These rise over the table on purpose, and leave when they are put back. */
  const risen = (el) => el.closest('.shop-detail, .shop-bounty, .finder-slip, .hand-level');
  const inScroller = (el) => { for (let p = el.parentElement; p; p = p.parentElement) if (boxes.has(p)) return true; return false; };
  /** The shop behind an open crate. What is carried stays in front, so the crate must still keep clear of that. */
  const behind = (el) => el.closest('[data-unpacking] > :is(.shop-display, .shop-keeper, .shop-next, .shop-header)');
  const seen = (el) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && !behind(el) && !el.closest('[aria-hidden=true]:not(.hand-level-all), .sr-only, .curiosa-tooltip') && styleOf(el).clipPath === 'none';
  // Words over a picture cover nothing that is pressed, so an overfull crate has to be measured.
  const [held, room] = ['.crate-things', '.crate-room'].map((what) => document.querySelector(what)?.getBoundingClientRect());
  if (held && (held.bottom > room.bottom + 1 || held.right > room.right + 1)) problems.push(`the crate holds ${Math.round(held.bottom - room.bottom)}px more than there is room for`);
  /** The home bar is a thin line at the very foot of the room kept for it. */
  const foot = H - Math.min(below, 16);
  const outside = (r) => r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1;

  /** Rounding aside, and measured from the middle, since a control's reach may be wider than what is drawn. */
  const hidden = (r) => (r.top + r.bottom) / 2 < above + 4 || (r.left + r.right) / 2 < aside + 4 || (r.left + r.right) / 2 > W - aside - 4;

  /** What the player carries in the shop lies in a closed pile, one thing over the next, until the pointer comes to it. */
  const piled = (el, hit) => { const pile = el.closest('.shop-carried > :not([data-spread])'); return pile?.contains(hit) ?? false; };

  for (const el of top.querySelectorAll('button, summary, input, a, [role=button]')) {
    if (inScroller(el)) continue;
    const r = el.getBoundingClientRect();
    if (!r.width || !seen(el)) continue;
    if (outside(r)) {
      problems.push(`${name(el)} is cut off at ${[r.left, r.top, r.right, r.bottom].map(Math.round).join(' ')}`);
      continue;
    }
    if (hidden(r)) problems.push(`${name(el)} is under the camera or clock at ${[r.left, r.top].map(Math.round).join(' ')}`);
    if (el.disabled || styleOf(el).pointerEvents === 'none') continue;
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    if (hit && !el.contains(hit) && !hit.contains(el) && !el.closest('label')?.contains(hit) && !hit.closest('.card-fan') && !piled(el, hit) && (!risen(hit) || risen(el))) problems.push(`${name(el)} is covered by ${name(hit)}`);
  }
  const words = document.createTreeWalker(top, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  const lines = [];
  while (words.nextNode()) {
    const el = words.currentNode.parentElement;
    if (!words.currentNode.data.trim() || inScroller(el) || el.closest('.p-card') || !seen(el)) continue;
    range.selectNodeContents(words.currentNode);
    const r = range.getBoundingClientRect();
    if (!r.width) continue;
    if (outside(r) && !el.closest('button')) problems.push(`the words ${name(el)} are cut off at ${[r.left, r.top, r.right, r.bottom].map(Math.round).join(' ')}`);
    if (r.top < above - 3 || r.left < aside - 3 || r.right > W - aside + 3 || (r.bottom > foot && !outside(r))) problems.push(`the words ${name(el)} are under the camera, clock or home bar at ${[r.left, r.top].map(Math.round).join(' ')}`);
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    if (hit && styleOf(el).pointerEvents !== 'none' && !el.contains(hit) && !hit.contains(el) && (!risen(hit) || risen(el))) problems.push(`the words ${name(el)} are covered by ${name(hit)}`);
    lines.push({ el, r });
  }
  // Both motifs fit inside the square reserved on the more crowded side.
  const weave = top.querySelector('.felt-cloth [data-weave]');
  if (weave && getComputedStyle(weave).borderImageSource !== 'none') {
    const side = weave.parentElement.getBoundingClientRect().width;
    for (const el of top.querySelectorAll('.satchel-slot, .card-fan .p-card, .dock-buttons')) {
      const r = el.getBoundingClientRect();
      if (seen(el) && innerHeight - r.bottom < side && Math.min(r.left, innerWidth - r.right) < side) {
        problems.push(`${name(el)} covers a table corner`);
      }
    }
  }
  // The opponent's introduction floats beside the controls, so one can hide the end of a word and leave its middle clear.
  const controls = [...top.querySelectorAll('.satchel-slot, .curio-seat')].filter(seen).map((el) => ({ el, r: el.getBoundingClientRect() }));
  for (const { el, r } of lines.filter((line) => line.el.closest('.enemy-intro'))) {
    for (const c of controls) {
      const across = Math.min(r.right, c.r.right) - Math.max(r.left, c.r.left);
      const down = Math.min(r.bottom, c.r.bottom) - Math.max(r.top, c.r.top);
      if (across > 3 && down > 5) problems.push(`the words ${name(el)} run into ${name(c.el)}`);
    }
  }
  lines.sort((a, b) => a.r.top - b.r.top);
  for (const [i, a] of lines.entries()) {
    for (let j = i + 1; j < lines.length; j++) {
      const b = lines[j];
      if (b.r.top >= a.r.bottom - 5) break;
      const across = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
      const down = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
      if (across > 3 && down > 5 && !a.el.contains(b.el) && !b.el.contains(a.el) && Boolean(risen(a.el)) === Boolean(risen(b.el))) problems.push(`the words ${name(a.el)} run into ${name(b.el)}`);
    }
  }
  return [...new Set(problems)];
}
