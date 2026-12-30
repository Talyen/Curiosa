// Style audit for Curiosa source files.
// Bans common AI-generated UI/copy tells: middle dots, em dashes, inline bullets,
// pipe-separated metadata, raw Unicode symbol hacks, Sparkles CTA icons, and LLM cliché prose.
// Run: npm run audit:style

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const GLOBAL_RULES = [
  {
    name: 'middle dot (U+00B7)',
    re: /\u00B7/,
    hint: 'use layout gap, a CSS divider, or natural phrasing',
  },
  {
    name: 'em dash (U+2014)',
    re: /\u2014/,
    hint: 'use a comma, colon, parentheses, or separate sentence',
  },
  {
    name: 'bullet dot (U+2022)',
    re: /\u2022/,
    hint: 'use semantic list markup or CSS layout spacing',
  },
];

const TSX_RULES = [
  {
    name: 'pipe separator in UI copy',
    re: /(['"`])(?:(?!\1)[^\\\n])*\w \| \w(?:(?!\1)[^\\\n])*\1|>\s*\|\s*</,
    hint: 'use flex/grid gap or a CSS border instead of a literal pipe',
  },
  {
    name: 'Unicode symbol or emoji hack in UI',
    re: /[\u25C6\u25CF\u2728\u2605\u2192\u2190\u25B6]|\u{1F525}|\u{26A1}|\u{1F3AF}|\u{1F680}|\u{1F48E}|\u{1F3C6}/u,
    hint: 'use CSS geometry or a proper icon/SVG instead of raw Unicode glyphs',
  },
  {
    name: 'Sparkles icon cliché in UI chrome',
    re: /<Sparkles\b/,
    hint: 'avoid the AI-app Sparkles icon in menus/buttons; use a domain-specific glyph',
    allowFiles: ['src/components/RelicIcon.tsx'],
  },
  {
    name: 'LLM cliché copy',
    re: /\b(awaits|delve|tapestry|unleash|embark|elevate|seamless|synergy|harness)\b/i,
    hint: 'write direct, plain game copy instead of AI marketing filler',
  },
];

const EXTENSIONS = /\.(ts|tsx|css|html|js|mjs)$/;

export function scanDir(rootDir) {
  const violations = [];
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (EXTENSIONS.test(entry.name)) {
        const rel = path.relative(process.cwd(), fullPath).replace(/\\/g, '/');
        const isTsx = entry.name.endsWith('.tsx');
        const rules = isTsx ? [...GLOBAL_RULES, ...TSX_RULES] : GLOBAL_RULES;
        const lines = fs.readFileSync(fullPath, 'utf8').split('\n');
        lines.forEach((line, idx) => {
          for (const rule of rules) {
            if (rule.allowFiles?.includes(rel)) continue;
            if (rule.re.test(line)) {
              violations.push({
                file: rel,
                line: idx + 1,
                rule: rule.name,
                hint: rule.hint,
                text: line.trim(),
              });
            }
          }
        });
      }
    }
  }
  walk(rootDir);
  return violations;
}

export function auditPreloadCoverage(assetsDir = path.resolve('src/assets'), preloadPath = path.resolve('src/preload.ts')) {
  const preloadSrc = fs.readFileSync(preloadPath, 'utf8');
  const missing = [];
  for (const entry of fs.readdirSync(assetsDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const files = fs.readdirSync(path.join(assetsDir, entry.name));
    if (!files.some((f) => f.endsWith('.webp'))) continue;
    const expected = `./assets/${entry.name}/*.webp`;
    if (!preloadSrc.includes(expected)) {
      missing.push(entry.name);
    }
  }
  return missing;
}

/** Variables a style reads that nothing sets. The browser drops the whole declaration without a word. One with a fallback is fine. */
export function undefinedVariables(rootDir) {
  const files = fs.readdirSync(rootDir, { recursive: true, encoding: 'utf8' }).filter((f) => /\.(tsx?|css)$/.test(f))
    .map((f) => [f, fs.readFileSync(path.join(rootDir, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')]);
  // Set in a stylesheet, or named in quotes by a component that sets it.
  const set = new Set(files.flatMap(([, text]) => [...text.matchAll(/(--[\w-]+)(?:\s*:|['"`])/g)].map((m) => m[1])));
  return files.flatMap(([file, text]) =>
    [...text.matchAll(/var\((--[\w-]+)\)/g)].map((m) => String(m[1])).filter((name) => !set.has(name)).map((name) => `${file}: ${name}`));
}

// Compare real paths. A file:// string built by hand never matches on Windows or in a folder with a space.
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const violations = scanDir(path.resolve('src'));
  const missingPreload = auditPreloadCoverage();
  const unset = undefinedVariables(path.resolve('src'));
  if (violations.length > 0 || missingPreload.length > 0 || unset.length > 0) {
    if (violations.length > 0) {
      console.error(`Style audit failed with ${violations.length} violation(s):\n`);
      for (const v of violations) {
        console.error(`  ${v.file}:${v.line}  banned ${v.rule} (${v.hint})`);
        console.error(`    ${v.text}`);
      }
    }
    if (missingPreload.length > 0) {
      console.error(
        `Preload coverage audit failed: src/preload.ts does not glob ./assets/<dir>/*.webp for: ${missingPreload.join(', ')}`
      );
    }
    if (unset.length > 0) console.error(`CSS variables that nothing sets:\n  ${unset.join('\n  ')}`);
    process.exit(1);
  }
  console.log('Style audit passed (no banned punctuation, symbols, or cliché copy in src/, all WebP asset directories are preloaded, and every CSS variable is set).');
}
