import './styles/layers.css';
import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { Launch } from './components/Launch';
import { installFoucGuard } from './foucGuard';
import { listenForInput } from './input';
import { ensureImages, titleAssets } from './preload';
import { loadPreferences } from './preferences';
import { loadProfile, loadRun } from './storage';
import { listenForTilt } from './tilt';
import { fitSmallScreens } from './viewport';
import '@fontsource-variable/fraunces/opsz.css';
import '@fontsource-variable/fraunces/opsz-italic.css';
import '@fontsource-variable/work-sans';
import './index.css';

// Keep native focus and dialog restoration. Only deliberate navigation shows rings.
document.addEventListener('keydown', event => {
  if (event.key === 'Tab') document.documentElement.dataset.keyboard = 'true';
}, true);
document.addEventListener('pointerdown', () => {
  delete document.documentElement.dataset.keyboard;
}, true);

listenForInput();
listenForTilt();
fitSmallScreens();

// In development, /?specimens shows every card treatment and reagent effect for review, and /?collection
// tries out a way to browse the Curios (/?collection=many with far more of them).
const asked = new URLSearchParams(location.search);
const Specimens = import.meta.env.DEV && asked.has('specimens')
  ? lazy(() => import('./components/SpecimenSheet').then((m) => ({ default: m.SpecimenSheet })))
  : import.meta.env.DEV && asked.has('collection')
    ? lazy(() => import('./prototypes/CollectionLab').then((m) => ({ default: m.CollectionLab })))
    : null;

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

const rootEl = document.getElementById('root')!;

const loadFonts = () => {
  if (!document.fonts) return Promise.resolve();
  return Promise.all([
    document.fonts.load('600 16px "Fraunces Variable"'),
    document.fonts.load('700 16px "Fraunces Variable"'),
    document.fonts.load('italic 400 16px "Fraunces Variable"'),
    document.fonts.load('400 16px "Work Sans Variable"'),
    document.fonts.load('600 16px "Work Sans Variable"'),
  ]).then(() => document.fonts.ready, () => undefined);
};

/** Wait for fonts and initial title artwork to decode before first paint (capped at 800ms). */
const bootReady = Specimens
  ? Promise.resolve()
  : Promise.race([
      Promise.all([
        loadFonts(),
        ensureImages(titleAssets(loadRun(loadPreferences().unlockAll), loadProfile().table), 800),
      ]),
      new Promise<void>((resolve) => window.setTimeout(resolve, 800)),
    ]);

void bootReady.then(() => {
  if (import.meta.env.DEV && !Specimens) installFoucGuard(rootEl);
  rootEl.dataset.ready = 'true';
  createRoot(rootEl).render(
    <StrictMode>
      {Specimens ? <Suspense><Specimens /></Suspense> : <Launch><App /></Launch>}
    </StrictMode>
  );
});
