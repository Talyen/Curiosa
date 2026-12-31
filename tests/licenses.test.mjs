import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { licenseOf, licensesPage, packageOf } from '../scripts/licenses.mjs';

const shell = fs.readFileSync(new URL('../public/support.html', import.meta.url), 'utf8');

test('bundled files are traced to their packages', () => {
  assert.equal(packageOf('/a/node_modules/@fontsource-variable/fraunces/opsz.css?inline'), '@fontsource-variable/fraunces');
  assert.equal(packageOf('/a/node_modules/x/node_modules/react/index.js'), 'react');
  assert.equal(packageOf('/a/src/App.tsx'), undefined);
});

test('every library the game depends on has a license to ship', () => {
  const { dependencies } = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  for (const name of Object.keys(dependencies)) assert.match(licenseOf(name), /copyright/i, name);
  assert.throws(() => licenseOf('no-such-library'), /no license file/);
});

test('the page names each library once, with its notice, in the look of the support page', () => {
  const page = licensesPage(['react', 'react-dom', 'react', '@fontsource-variable/fraunces'], shell);
  assert.match(page, /<h2>react, react-dom<\/h2>/);
  assert.match(page, /The Fraunces Project Authors/);
  assert.match(page, /<title>Curiosa Licenses<\/title>/);
  assert.doesNotMatch(page, /Get help|aria-current="page"|mailto:rymcintire/);
});
