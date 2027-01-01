// Color audit for the design tokens in src/styles/tokens.css.
// Checks text pairs against WCAG 2 and APCA, and checks that colors which must
// read as different stay apart under color blindness. Run: npm run audit:color
// Token and element colors are read from the source. Update PAIRS and DISTINCT when you add a token
// or use one on a new surface.

import { readFileSync } from 'node:fs';
import { ELEMENTS } from '../src/game/data.ts';

function loadTokens(highContrast) {
  const sheets = ['tokens.css', ...(highContrast ? ['sight.css'] : [])];
  return Object.fromEntries(sheets.flatMap((sheet) =>
    [...readFileSync(new URL(`../src/styles/${sheet}`, import.meta.url), 'utf8').matchAll(/^\s*(--[\w-]+):\s*(#[0-9a-f]{6});/gm)]
      .map(([, name, value]) => [name, value]),
  ));
}

/** The lit part of each act's cloth, where text sits. The cloths are gradients in room.css, so these are samples. */
const FELT = { 1: '#164435', 2: '#1e3355', 3: '#4a1d27', 4: '#292e39' };

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const lin = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);

function wcag(a, b) {
  const L = (c) => { const [r, g, bl] = hex(c).map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * bl; };
  const x = L(a), y = L(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

// APCA 0.0.98G-4g, returned as an absolute Lc value.
function apca(text, bg) {
  const Y = (c) => {
    const [r, g, b] = hex(c).map((v) => (v / 255) ** 2.4);
    const y = 0.2126729 * r + 0.7151522 * g + 0.072175 * b;
    return y < 0.022 ? y + (0.022 - y) ** 1.414 : y;
  };
  const t = Y(text), b = Y(bg);
  if (Math.abs(b - t) < 0.0005) return 0;
  if (b > t) { const s = (b ** 0.56 - t ** 0.57) * 1.14; return s < 0.1 ? 0 : (s - 0.027) * 100; }
  const s = (b ** 0.65 - t ** 0.62) * 1.14;
  return s > -0.1 ? 0 : -(s + 0.027) * 100;
}

// [label, text, background, kind]
const PAIRS = [
  ['Text on felt', '--text-light', FELT[1], 'body'],
  ['Text on HUD panel', '--text-light', '--hud-panel', 'body'],
  ['Muted on felt', '--text-muted', FELT[1], 'text'],
  ['Muted on HUD panel', '--text-muted', '--hud-panel', 'text'],
  ['Gold on felt', '--gold', FELT[1], 'text'],
  ['Gold on HUD inset', '--gold', '--hud-inset', 'text'],
  ['Ember text on HUD', '--ember-text', '--hud-panel', 'text'],
  ['Chip text on HUD', '--chip-text', '--hud-panel', 'text'],
  ['Mult text on HUD', '--mult-text', '--hud-panel', 'text'],
  ['Hand name on HUD', '--hand-text', '--hud-panel', 'text'],
  ['Hand name on felt', '--hand-text', FELT[1], 'text'],
  ['Hand name, act II felt', '--hand-text', FELT[2], 'text'],
  ['Hand name, act III felt', '--hand-text', FELT[3], 'text'],
  ['Hand name, slate felt', '--hand-text', FELT[4], 'text'],
  ['White on chip blue', '#ffffff', '--blue-chip', 'large'],
  ['White on mult red', '#ffffff', '--red-mult', 'large'],
  ['White on destructive red', '#ffffff', '--red-action', 'text'],
  ['Ink on card paper', '--card-ink', '--card-paper-face', 'text'],
  ['Fire rank on paper', ELEMENTS.fire.ink, '--card-paper-face', 'large'],
  ['Frost rank on paper', ELEMENTS.frost.ink, '--card-paper-face', 'large'],
  ['Nature rank on paper', ELEMENTS.nature.ink, '--card-paper-face', 'large'],
  ['Arcane rank on paper', ELEMENTS.arcane.ink, '--card-paper-face', 'large'],
  ['CTA ink on gold, top', '--cta-ink', '--cta-top', 'text'],
  ['CTA ink on gold, bottom', '--cta-ink', '--cta', 'text'],
  ['Discard ink on pewter, top', '--discard-ink', '--discard-top', 'text'],
  ['Discard ink on pewter, bottom', '--discard-ink', '--discard', 'text'],
  ['Curio title on paper', '--shop-ink', '--shop-paper', 'text'],
  ['Text on a sheet', '--paper-ink', '--paper', 'body'],
  ['Muted on a sheet', '--paper-muted', '--paper', 'text'],
  ['Gold on a sheet', '--paper-gold', '--paper', 'text'],
  ['Chip text on a sheet', '--paper-chip', '--paper', 'text'],
  ['Mult text on a sheet', '--paper-mult', '--paper', 'text'],
  ['Hand name on a sheet', '--paper-hand', '--paper', 'text'],
  ['Keyword on HUD', '--keyword-text', '--hud-bg', 'text'],
  ['Keyword on felt', '--keyword-text', FELT[1], 'text'],
  ['Keyword on a sheet', '--paper-keyword', '--paper', 'text'],
  ['Fire name on a sheet', ELEMENTS.fire.ink, '--paper', 'text'],
  ['Frost name on a sheet', ELEMENTS.frost.ink, '--paper', 'text'],
  ['Nature name on a sheet', ELEMENTS.nature.ink, '--paper', 'text'],
  ['Arcane name on a sheet', ELEMENTS.arcane.ink, '--paper', 'text'],
  ['Disabled Play label', '--gold-pale', '--hud-bg', 'text'],
  ['Disabled Discard label', '--discard-text', '--hud-bg', 'text'],
  ['Gold button vs felt', '--cta', FELT[1], 'ui'],
  ['Pewter button vs felt', '--discard', FELT[1], 'ui'],
  ['Control outline vs felt', '#919380', FELT[1], 'ui'],
  ['Available pip on felt', '#cbc9b0', FELT[1], 'ui'],
  ['Final play on felt', '--ember', FELT[1], 'ui'],
  ['Text on act II felt', '--text-light', FELT[2], 'body'],
  ['Muted on act II felt', '--text-muted', FELT[2], 'text'],
  ['Gold on act II felt', '--gold', FELT[2], 'text'],
  ['Gold button, act II felt', '--cta', FELT[2], 'ui'],
  ['Pewter button, act II felt', '--discard', FELT[2], 'ui'],
  ['Final play, act II felt', '--ember', FELT[2], 'ui'],
  ['Ember text, act II felt', '--ember-text', FELT[2], 'text'],
  ['Chip text, act II felt', '#bcc6ff', FELT[2], 'text'],
  ['Mult text, act II felt', '#ffb5cf', FELT[2], 'text'],
  ['Text on act III felt', '--text-light', FELT[3], 'body'],
  ['Muted on act III felt', '--text-muted', FELT[3], 'text'],
  ['Gold on act III felt', '--gold', FELT[3], 'text'],
  ['Gold button, act III felt', '--cta', FELT[3], 'ui'],
  ['Pewter button, act III felt', '--discard', FELT[3], 'ui'],
  ['Final play, act III felt', '--ember', FELT[3], 'ui'],
  ['Ember text, act III felt', '--ember-text', FELT[3], 'text'],
  ['Chip text, act III felt', '#bcc6ff', FELT[3], 'text'],
  ['Mult text, act III felt', '#ffb5cf', FELT[3], 'text'],
  ['Text on slate felt', '--text-light', FELT[4], 'body'],
  ['Muted on slate felt', '--text-muted', FELT[4], 'text'],
  ['Gold on slate felt', '--gold', FELT[4], 'text'],
  ['Gold button, slate felt', '--cta', FELT[4], 'ui'],
  ['Pewter button, slate felt', '--discard', FELT[4], 'ui'],
  ['Final play, slate felt', '--ember', FELT[4], 'ui'],
  ['Ember text, slate felt', '--ember-text', FELT[4], 'text'],
  ['Chip text, slate felt', '#bcc6ff', FELT[4], 'text'],
  ['Mult text, slate felt', '#ffb5cf', FELT[4], 'text'],
];
const NEED = { body: [4.5, 75], text: [4.5, 60], large: [3, 45], ui: [3, 30] };

// Machado et al. 2009, full severity.
const CVD = {
  protan: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deutan: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
  tritan: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.3039]],
};
const simulate = (c, m) => { const v = hex(c).map(lin); return m.map((r) => Math.min(1, Math.max(0, r[0] * v[0] + r[1] * v[1] + r[2] * v[2]))); };
const oklab = ([r, g, b]) => {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
};
const dist = (a, b) => Math.hypot(...a.map((v, i) => v - b[i])) * 100;

// [a, colorA, b, colorB, has a second cue besides color]
const DISTINCT = [
  ['chip blue', '--blue-chip', 'mult red', '--red-mult', false],
  // Said in the same sentences as the elements, with nothing but color between them.
  ['chip text', '--chip-text', 'mult text', '--mult-text', false],
  ['hand text', '--hand-text', 'chip text', '--chip-text', false],
  ['hand text', '--hand-text', 'mult text', '--mult-text', false],
  ['hand text', '--hand-text', 'nature', ELEMENTS.nature.color, false],
  // The palette has no room for another color this far from all the rest, so a keyword is underlined too.
  ['keyword', '--keyword-text', 'hand text', '--hand-text', false],
  ['keyword', '--keyword-text', 'chip text', '--chip-text', true],
  ['keyword', '--keyword-text', 'nature', ELEMENTS.nature.color, true],
  ['keyword', '--keyword-text', 'frost', ELEMENTS.frost.color, true],
  ['chip text', '--chip-text', 'frost', ELEMENTS.frost.color, true],
  ['mult text', '--mult-text', 'fire', ELEMENTS.fire.color, true],
  ['ember', '--ember', 'gold', '--gold', false],
  ['play gold', '--cta', 'discard pewter', '--discard', false],
  ['fire', ELEMENTS.fire.color, 'nature', ELEMENTS.nature.color, true],
  ['frost', ELEMENTS.frost.color, 'arcane', ELEMENTS.arcane.color, true],
  ['nature', ELEMENTS.nature.color, 'frost', ELEMENTS.frost.color, true],
];

// Passing pairs stay out of the output unless asked for with --all.
const all = process.argv.includes('--all');
const modes = process.argv.includes('--both') ? [false, true] : [process.argv.includes('--high-contrast')];

function auditPalette(highContrast) {
  const tokens = loadTokens(highContrast);
  const color = (c) => {
    const value = c.startsWith('--') ? tokens[c] : c;
    if (!value) throw new Error(`No hex color token named ${c} in tokens.css`);
    return value;
  };
  let failures = 0;
  console.log('Text and controls (WCAG 2 ratio / APCA Lc)');
  for (const [label, text, surface, kind] of PAIRS) {
    const t = color(text), b = color(surface);
    const w = wcag(t, b), a = Math.abs(apca(t, b)), [nw, na] = NEED[kind];
    const ok = w >= nw && a >= na;
    if (!ok) failures++;
    if (!ok || all) console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label.padEnd(26)} ${w.toFixed(1).padStart(4)}:1 (${nw})  Lc ${a.toFixed(0).padStart(3)} (${na})`);
  }
  console.log('\nMust look different (OKLab distance under color blindness; under 10 needs a second cue)');
  for (const [an, colorA, bn, colorB, cue] of DISTINCT) {
    const a = color(colorA), b = color(colorB);
    const worst = Math.min(...Object.values(CVD).map((m) => dist(oklab(simulate(a, m)), oklab(simulate(b, m)))));
    const ok = worst >= 10 || cue;
    if (!ok) failures++;
    if (!ok || all) console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${(an + ' / ' + bn).padEnd(26)} worst ${worst.toFixed(0).padStart(3)}${cue ? '  (icon)' : ''}`);
  }
  console.log(`\n${PAIRS.length + DISTINCT.length - failures} passed, ${failures} failed`);
  return failures;
}

const totalFailures = modes.reduce((sum, mode) => sum + auditPalette(mode), 0);
process.exit(totalFailures ? 1 : 0);
