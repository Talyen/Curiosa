import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { Launch } from './components/Launch';
import { listenForInput } from './input';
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

// In development, /?specimens shows every card treatment and reagent effect for review.
const Specimens = import.meta.env.DEV && new URLSearchParams(location.search).has('specimens')
  ? lazy(() => import('./components/SpecimenSheet').then((m) => ({ default: m.SpecimenSheet })))
  : null;

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {Specimens ? <Suspense><Specimens /></Suspense> : <Launch><App /></Launch>}
  </StrictMode>
);
