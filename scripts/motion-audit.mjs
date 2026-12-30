// Static motion & compositor audit for Curiosa.
// Enforces compositor-only animation properties and flags multi-stop keyframes
// that use decelerating easing across segments (which causes mid-flight stalls).
// Run: npm run audit:motion

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** Properties that force layout or expensive per-frame repaints on the main thread. */
const BANNED_ANIMATED_PROPS = new Set([
  // Layout
  'width', 'height', 'top', 'left', 'right', 'bottom', 'inset',
  'margin', 'margin-top', 'margin-right', 'margin-bottom', 'margin-left',
  'padding', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left',
  'font-size', 'border-width',
  // Heavy paint
  'box-shadow', 'filter', 'backdrop-filter',
  'background-position', 'background-position-x', 'background-position-y',
  'mask-position',
]);

const BANNED_WAAPI_PROPS = new Set([
  'width', 'height', 'top', 'left', 'right', 'bottom', 'inset',
  'margin', 'padding', 'fontSize', 'borderWidth',
  'boxShadow', 'filter', 'backdropFilter',
  'backgroundPosition', 'backgroundPositionX', 'backgroundPositionY',
  'maskPosition',
]);

const ALLOW_RE = /motion-audit:\s*allow\b/;

/** Strip CSS comments while preserving line numbers. */
function stripComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '));
}

/** Find the matching closing brace for an opening brace at `openIdx`. */
function findMatchingBrace(text, openIdx) {
  let depth = 0;
  for (let i = openIdx; i < text.length; i++) {
    if (text[i] === '{') depth++;
    else if (text[i] === '}') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function lineOf(text, idx) {
  return text.slice(0, idx).split('\n').length;
}

export function scanCssFile(fullPath, raw) {
  const rel = path.relative(process.cwd(), fullPath).replace(/\\/g, '/');
  const lines = raw.split('\n');
  const clean = stripComments(raw);
  const violations = [];
  const multiStopKeyframes = new Map();

  // 1. Scan @keyframes blocks for banned properties and multi-stop structure.
  const kfRe = /@keyframes\s+([\w-]+)\s*\{/g;
  let match;
  while ((match = kfRe.exec(clean)) !== null) {
    const name = match[1];
    const openIdx = match.index + match[0].length - 1;
    const closeIdx = findMatchingBrace(clean, openIdx);
    if (closeIdx < 0) continue;
    const body = clean.slice(openIdx + 1, closeIdx);
    const kfLine = lineOf(clean, match.index);
    if (ALLOW_RE.test(lines[kfLine - 1] ?? '') || ALLOW_RE.test(lines[kfLine - 2] ?? '')) continue;

    // Count stops & check if per-stop animation-timing-function is defined.
    const stops = [];
    const stopRe = /([^{}]+)\{([^{}]*)\}/g;
    let stop;
    let hasPerStopTiming = false;
    while ((stop = stopRe.exec(body)) !== null) {
      const selector = stop[1].trim();
      const decls = stop[2];
      stops.push(selector);
      if (/animation-timing-function\s*:/.test(decls)) hasPerStopTiming = true;
      const declOffset = openIdx + 1 + stop.index + stop[1].length + 1;

      // Check each property inside this keyframe stop.
      const propRe = /([\w-]+)\s*:/g;
      let prop;
      while ((prop = propRe.exec(decls)) !== null) {
        const propName = prop[1].toLowerCase();
        if (!BANNED_ANIMATED_PROPS.has(propName)) continue;
        const propLine = lineOf(clean, declOffset + prop.index);
        if (ALLOW_RE.test(lines[propLine - 1] ?? '')) continue;
        violations.push({
          file: rel,
          line: propLine,
          rule: `non-composited keyframe property \`${propName}\` in @keyframes ${name}`,
          hint: 'animate transform/translate/scale/rotate and opacity on a composited layer or pseudo-element instead',
          text: (lines[propLine - 1] ?? '').trim(),
        });
      }
    }

    // Detect intermediate stops (e.g. 42%, 82%) that are not just from/to or 0%/100%.
    const hasIntermediate = stops.some((s) => /\b([1-9]|[1-9]\d)%/.test(s) && !/^(0%|100%|from|to)(\s*,\s*(0%|100%|from|to))*$/.test(s));
    if (hasIntermediate && stops.length >= 3 && !hasPerStopTiming) {
      multiStopKeyframes.set(name, { line: kfLine, stops: stops.length });
    }
  }

  // 2. Scan transition declarations for banned properties.
  // The last declaration in a rule often has no semicolon.
  const transRe = /\btransition(?:-property)?\s*:([^;{}]+)(?=[;}])/g;
  while ((match = transRe.exec(clean)) !== null) {
    const ln = lineOf(clean, match.index);
    if (ALLOW_RE.test(lines[ln - 1] ?? '') || ALLOW_RE.test(lines[ln - 2] ?? '')) continue;
    const value = match[1];
    // Split top-level commas (ignore commas inside var() / cubic-bezier())
    let depth = 0;
    let cur = '';
    const parts = [];
    for (const ch of value) {
      if (ch === '(') depth++;
      else if (ch === ')') depth--;
      if (ch === ',' && depth === 0) {
        parts.push(cur);
        cur = '';
      } else cur += ch;
    }
    parts.push(cur);
    for (const part of parts) {
      const prop = part.trim().split(/\s+/)[0]?.toLowerCase();
      if (!prop || !BANNED_ANIMATED_PROPS.has(prop)) continue;
      violations.push({
        file: rel,
        line: ln,
        rule: `non-composited transition property \`${prop}\``,
        hint: 'transition transform/opacity (e.g. fade a pre-styled pseudo-element ring/glow) instead',
        text: (lines[ln - 1] ?? '').trim(),
      });
    }
  }

  // 3. Flag multi-stop keyframes driven by an ease-out timing function (causes mid-flight stalls).
  const animRe = /\banimation\s*:([^;{}]+)(?=[;}])/g;
  while ((match = animRe.exec(clean)) !== null) {
    const ln = lineOf(clean, match.index);
    if (ALLOW_RE.test(lines[ln - 1] ?? '') || ALLOW_RE.test(lines[ln - 2] ?? '')) continue;
    const value = match[1];
    for (const [kfName] of multiStopKeyframes) {
      const usesKf = new RegExp(`\\b${kfName}\\b`).test(value);
      const usesDecel = /\b(var\(--ease-out\)|ease-out|cubic-bezier\(\s*0\.22\s*,\s*1\s*,\s*0\.36\s*,\s*1\s*\))/.test(value);
      if (usesKf && usesDecel) {
        violations.push({
          file: rel,
          line: ln,
          rule: `multi-stop @keyframes \`${kfName}\` uses ease-out across segments`,
          hint: 'set per-keyframe animation-timing-function or split rotation/lift into separate curves so motion never stalls mid-flight',
          text: (lines[ln - 1] ?? '').trim(),
        });
      }
    }
  }

  return violations;
}

export function scanTsFile(fullPath, raw) {
  const rel = path.relative(process.cwd(), fullPath).replace(/\\/g, '/');
  const lines = raw.split('\n');
  const violations = [];
  // A finished animation still counts as moving its element, which keeps the next CSS animation there off the compositor.
  const callRe = /\.animate\s*\(/g;
  let match;
  while ((match = callRe.exec(raw)) !== null) {
    if (/\b(released|thenGone)\([^;{}]*$/.test(raw.slice(Math.max(0, match.index - 200), match.index))) continue;
    const openIdx = match.index + match[0].length - 1;
    let depth = 0;
    let endIdx = openIdx;
    for (; endIdx < raw.length; endIdx++) {
      if (raw[endIdx] === '(') depth++;
      else if (raw[endIdx] === ')' && --depth === 0) break;
    }
    if (/\bfill:\s*['"](forwards|both)['"]/.test(raw.slice(openIdx, endIdx))) continue;
    const ln = lineOf(raw, match.index);
    if (ALLOW_RE.test(lines[ln - 1] ?? '') || ALLOW_RE.test(lines[ln - 2] ?? '')) continue;
    violations.push({
      file: rel,
      line: ln,
      rule: 'script animation is never released',
      hint: 'wrap it in released() from src/motion.ts, or give it a forwards fill if it has to hold its last frame',
      text: (lines[ln - 1] ?? '').trim(),
    });
  }
  const animateRe = /\.animate\s*\(\s*\[/g;
  while ((match = animateRe.exec(raw)) !== null) {
    const startIdx = match.index + match[0].length - 1;
    let depth = 0;
    let endIdx = -1;
    for (let i = startIdx; i < raw.length; i++) {
      if (raw[i] === '[') depth++;
      else if (raw[i] === ']') {
        depth--;
        if (depth === 0) { endIdx = i; break; }
      }
    }
    if (endIdx < 0) continue;
    const block = raw.slice(startIdx, endIdx + 1);
    const keyRe = /([{,]\s*)([a-zA-Z]+)\s*:/g;
    let k;
    while ((k = keyRe.exec(block)) !== null) {
      const prop = k[2];
      if (!BANNED_WAAPI_PROPS.has(prop)) continue;
      const ln = lineOf(raw, startIdx + k.index + k[1].length);
      if (ALLOW_RE.test(lines[ln - 1] ?? '') || ALLOW_RE.test(lines[ln - 2] ?? '')) continue;
      violations.push({
        file: rel,
        line: ln,
        rule: `non-composited WAAPI property \`${prop}\``,
        hint: 'animate transform/translate/scale/rotate and opacity instead',
        text: (lines[ln - 1] ?? '').trim(),
      });
    }
  }
  return violations;
}

export function auditMotion(rootDir = path.resolve('src')) {
  const violations = [];
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(fullPath);
      else if (entry.name.endsWith('.css')) {
        violations.push(...scanCssFile(fullPath, fs.readFileSync(fullPath, 'utf8')));
      } else if (/\.(ts|tsx)$/.test(entry.name)) {
        violations.push(...scanTsFile(fullPath, fs.readFileSync(fullPath, 'utf8')));
      }
    }
  }
  walk(rootDir);
  return violations;
}

// Compare real paths. A file:// string built by hand never matches on Windows or in a folder with a space.
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const violations = auditMotion();
  if (violations.length > 0) {
    console.error(`Motion audit failed with ${violations.length} violation(s):\n`);
    for (const v of violations) {
      console.error(`  ${v.file}:${v.line}  ${v.rule}`);
      console.error(`    ${v.text}`);
      console.error(`    fix: ${v.hint}`);
    }
    process.exit(1);
  }
  console.log('Motion audit passed (all CSS & WAAPI animations stay on compositor properties without mid-flight stalls).');
}
