// Makes licenses.html, the notices that the libraries and fonts in the game ask to have shipped with it.
// The build makes it from what it really bundled, so a new library can't be forgotten. One without a license fails the build.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const modules = path.join(root, 'node_modules');

const escape = (text) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

/** Which package a bundled file came from, if any. */
export function packageOf(id) {
  const [, name] = /.*[\\/]node_modules[\\/]((?:@[^\\/]+[\\/])?[^\\/]+)/.exec(id) ?? [];
  return name?.replace('\\', '/');
}

export function licenseOf(name) {
  const folder = path.join(modules, name);
  const file = fs.existsSync(folder) && fs.readdirSync(folder).find((f) => /^licen[cs]e(\.(txt|md))?$/i.test(f));
  if (!file) throw new Error(`${name} is in the game but has no license file to ship with it.`);
  return fs.readFileSync(path.join(folder, file), 'utf8').trim();
}

/** Licenses come wrapped for a terminal. Long lines are joined again, so they fit a phone. */
const paragraphs = (text) => text.split(/\n\s*\n/)
  .map((part) => `<p>${part.split('\n').map((line) => escape(line.trim())).reduce((all, line, i, lines) =>
    (i ? `${all}${lines[i - 1].length > 55 ? ' ' : '<br />'}${line}` : line), '')}</p>`).join('\n      ');

/** `names` is every package bundled. `shell` is the support page, whose look this one shares. */
export function licensesPage(names, shell) {
  const byText = new Map();
  for (const name of new Set(names)) {
    const text = licenseOf(name);
    byText.set(text, [...(byText.get(text) ?? []), name]);
  }
  const notices = [...byText].map(([text, who]) => [who.toSorted((a, b) => a.localeCompare(b)).join(', '), text])
    .toSorted(([a], [b]) => a.localeCompare(b));
  // Part of @capacitor/ios, under terms of its own. TypeScript's license is the same one, word for word.
  notices.push(['Apache Cordova, in the iPhone and iPad app', licenseOf('typescript')]);
  const main = `<main>
      <h1>Licenses</h1>
      <p>Curiosa is built with the work of others, used under these licenses. They cover only the software and fonts named here, not Curiosa itself.</p>
      ${notices.map(([who, text]) => `<h2>${escape(who)}</h2>\n      ${paragraphs(text)}`).join('\n      ')}
    </main>`;
  return shell
    .replace('<title>Curiosa Support</title>', '<title>Curiosa Licenses</title>')
    .replace('content="Get help with Curiosa."', 'content="Licenses of the software and fonts in Curiosa."')
    .replace('/support.html" />', '/licenses.html" />')
    .replace(' aria-current="page"', '')
    .replace('</style>', '  p, h2 { overflow-wrap: anywhere; }\n    </style>')
    .replace(/<main>[^]*<\/main>/, () => main);
}

/** For Vite. */
export const licenses = () => ({
  name: 'curiosa-licenses',
  apply: 'build',
  generateBundle() {
    const names = [...this.getModuleIds()].map(packageOf).filter(Boolean);
    const shell = fs.readFileSync(path.join(root, 'public/support.html'), 'utf8');
    this.emitFile({ type: 'asset', fileName: 'licenses.html', source: licensesPage([...names, '@capacitor/ios'], shell) });
  },
});
