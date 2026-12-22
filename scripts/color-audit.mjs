// Color audit for the design tokens in src/index.css.
// Checks text pairs against WCAG 2 and APCA, and checks that colors which must
// read as different stay apart under color blindness. Run: npm run audit:color
// Update PAIRS and DISTINCT when you add or change a color token.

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
  ['Text on felt', '#f6f2e9', '#164435', 'body'],
  ['Text on HUD panel', '#f6f2e9', '#13221e', 'body'],
  ['Muted on felt', '#bbc5bd', '#164435', 'text'],
  ['Muted on HUD panel', '#bbc5bd', '#13221e', 'text'],
  ['Gold on felt', '#f5b841', '#164435', 'text'],
  ['Gold on HUD inset', '#f5b841', '#08110f', 'text'],
  ['Ember text on HUD', '#ffb27d', '#13221e', 'text'],
  ['Chip text on HUD', '#7ebbff', '#13221e', 'text'],
  ['Mult text on HUD', '#ffa090', '#13221e', 'text'],
  ['White on chip blue', '#ffffff', '#2b82f6', 'large'],
  ['White on mult red', '#ffffff', '#e64545', 'large'],
  ['White on destructive red', '#ffffff', '#c93636', 'text'],
  ['Ink on card paper', '#1a2124', '#fdf7e3', 'text'],
  ['Fire rank on paper', '#b82914', '#fdf7e3', 'large'],
  ['Frost rank on paper', '#0d5fa1', '#fdf7e3', 'large'],
  ['Nature rank on paper', '#137049', '#fdf7e3', 'large'],
  ['Arcane rank on paper', '#5f2bb0', '#fdf7e3', 'large'],
  ['CTA ink on gold, top', '#1c1305', '#f6c85a', 'text'],
  ['CTA ink on gold, bottom', '#1c1305', '#e4ad38', 'text'],
  ['Curio title on paper', '#31221b', '#f3e5c4', 'text'],
  ['Text on a sheet', '#2b1e17', '#f0e4c8', 'body'],
  ['Muted on a sheet', '#665142', '#f0e4c8', 'text'],
  ['Gold on a sheet', '#7a4e00', '#f0e4c8', 'text'],
  ['Chip text on a sheet', '#1a4f9c', '#f0e4c8', 'text'],
  ['Mult text on a sheet', '#a32626', '#f0e4c8', 'text'],
  ['Fire name on a sheet', '#b82914', '#f0e4c8', 'text'],
  ['Frost name on a sheet', '#0d5fa1', '#f0e4c8', 'text'],
  ['Nature name on a sheet', '#137049', '#f0e4c8', 'text'],
  ['Arcane name on a sheet', '#5f2bb0', '#f0e4c8', 'text'],
  ['Foil on wine leather', '#ecd08a', '#732f39', 'text'],
  ['Foil on blue leather', '#ecd08a', '#354572', 'text'],
  ['Disabled Play label', '#ffe08a', '#0c1714', 'text'],
  ['Gold button vs felt', '#e4ad38', '#164435', 'ui'],
  ['Control outline vs felt', '#919380', '#164435', 'ui'],
  ['Available pip on felt', '#cbc9b0', '#164435', 'ui'],
  ['Final play on felt', '#e8743b', '#164435', 'ui'],
  ['Text on act II felt', '#f6f2e9', '#1e3355', 'body'],
  ['Muted on act II felt', '#bbc5bd', '#1e3355', 'text'],
  ['Gold on act II felt', '#f5b841', '#1e3355', 'text'],
  ['Gold button, act II felt', '#e4ad38', '#1e3355', 'ui'],
  ['Final play, act II felt', '#e8743b', '#1e3355', 'ui'],
  ['Ember text, act II felt', '#ffb27d', '#1e3355', 'text'],
  ['Chip text, act II felt', '#9acaff', '#1e3355', 'text'],
  ['Mult text, act II felt', '#ffb3a5', '#1e3355', 'text'],
  ['Text on act III felt', '#f6f2e9', '#4a1d27', 'body'],
  ['Muted on act III felt', '#bbc5bd', '#4a1d27', 'text'],
  ['Gold on act III felt', '#f5b841', '#4a1d27', 'text'],
  ['Gold button, act III felt', '#e4ad38', '#4a1d27', 'ui'],
  ['Final play, act III felt', '#e8743b', '#4a1d27', 'ui'],
  ['Ember text, act III felt', '#ffb27d', '#4a1d27', 'text'],
  ['Chip text, act III felt', '#9acaff', '#4a1d27', 'text'],
  ['Mult text, act III felt', '#ffb3a5', '#4a1d27', 'text'],
  ['Text on slate felt', '#f6f2e9', '#292e39', 'body'],
  ['Muted on slate felt', '#bbc5bd', '#292e39', 'text'],
  ['Gold on slate felt', '#f5b841', '#292e39', 'text'],
  ['Gold button, slate felt', '#e4ad38', '#292e39', 'ui'],
  ['Final play, slate felt', '#e8743b', '#292e39', 'ui'],
  ['Ember text, slate felt', '#ffb27d', '#292e39', 'text'],
  ['Chip text, slate felt', '#9acaff', '#292e39', 'text'],
  ['Mult text, slate felt', '#ffb3a5', '#292e39', 'text'],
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
  ['chip blue', '#2b82f6', 'mult red', '#e64545', false],
  ['ember', '#e8743b', 'gold', '#f5b841', false],
  ['fire', '#ff5e42', 'nature', '#34d399', true],
  ['frost', '#38bdf8', 'arcane', '#c084fc', true],
  ['nature', '#34d399', 'frost', '#38bdf8', true],
];

let failures = 0;
console.log('Text and controls (WCAG 2 ratio / APCA Lc)');
for (const [label, t, b, kind] of PAIRS) {
  const w = wcag(t, b), a = Math.abs(apca(t, b)), [nw, na] = NEED[kind];
  const ok = w >= nw && a >= na;
  if (!ok) failures++;
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label.padEnd(26)} ${w.toFixed(1).padStart(4)}:1 (${nw})  Lc ${a.toFixed(0).padStart(3)} (${na})`);
}
console.log('\nMust look different (OKLab distance under color blindness; under 10 needs a second cue)');
for (const [an, a, bn, b, cue] of DISTINCT) {
  const worst = Math.min(...Object.values(CVD).map((m) => dist(oklab(simulate(a, m)), oklab(simulate(b, m)))));
  const ok = worst >= 10 || cue;
  if (!ok) failures++;
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${(an + ' / ' + bn).padEnd(26)} worst ${worst.toFixed(0).padStart(3)}${cue ? '  (icon)' : ''}`);
}
process.exit(failures ? 1 : 0);
