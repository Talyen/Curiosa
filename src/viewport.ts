/**
 * The least room the layouts are drawn for, in CSS pixels. A phone whose browser leaves less shows the whole table a
 * little smaller, so nothing is cut off and nothing has to scroll. scripts/layout.mjs checks that this holds.
 */
const UPRIGHT = { width: 360, height: 600 };
const SIDEWAYS = { width: 667, height: 375 };

/** Only phones and tablets follow the viewport tag, so a desktop window is left alone. */
export function fitSmallScreens() {
  const tag = document.querySelector<HTMLMetaElement>('meta[name=viewport]');
  const view = window.visualViewport;
  if (!tag || !view) return;
  const usual = tag.content;
  const fit = () => {
    // The keyboard takes room only while something is typed.
    if (document.activeElement instanceof HTMLInputElement || document.activeElement instanceof HTMLTextAreaElement) return;
    const page = document.documentElement;
    if (!page.clientWidth || !page.clientHeight || !view.width || !view.scale) return;
    const shrunk = page.clientWidth / (view.width * view.scale);
    const width = page.clientWidth / shrunk;
    const height = page.clientHeight / shrunk;
    const least = width > height ? SIDEWAYS : UPRIGHT;
    const by = Math.max(1, least.width / width, least.height / height);
    const scale = (1 / by).toFixed(4);
    const content = by > 1.001 ? `width=${Math.ceil(width * by)}, initial-scale=${scale}, minimum-scale=${scale}, viewport-fit=cover` : usual;
    if (tag.content !== content) tag.content = content;
  };
  fit();
  window.addEventListener('resize', fit);
  document.addEventListener('focusout', () => window.setTimeout(fit));
}
