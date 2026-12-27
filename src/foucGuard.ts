/**
 * Development-time FOUC detector.
 * Watches `#root` for any `<img>` mounted into the live game UI before its bitmap
 * is decoded, so missing entries in `preload.ts` are surfaced immediately.
 */

export function installFoucGuard(root: Element) {
  if (typeof MutationObserver === 'undefined') return;

  const inspect = (img: HTMLImageElement) => {
    if (!img.getAttribute('src')) return;
    if (img.closest('.rehearsal')) return;
    // Check right before first paint so Blink's ImageLoader has attached any memory-cached resource.
    requestAnimationFrame(() => {
      if (!img.isConnected) return;
      if (!img.complete || img.naturalWidth === 0) {
        console.error(
          `[FOUC guard] Unloaded image painted: ${img.src} (${img.className || 'img'}). Add it to src/preload.ts.`
        );
      }
    });
  };

  const checkNode = (node: Node) => {
    if (!(node instanceof Element)) return;
    if (node instanceof HTMLImageElement) inspect(node);
    for (const img of node.querySelectorAll('img')) inspect(img);
  };

  const observer = new MutationObserver((records) => {
    for (const record of records) {
      for (const node of record.addedNodes) checkNode(node);
    }
  });

  observer.observe(root, { childList: true, subtree: true });
}
