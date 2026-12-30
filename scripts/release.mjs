// Builds the Mac release on this Mac: signed, approved by Apple, then opened once to prove it runs.
// GitHub often has no Mac to lend, and building here keeps the signing certificate off it.
//   npm run release                    build and check the installer in release/
//   npm run release -- --unnotarized   the same without asking Apple, to test signing
//   npm run release -- --publish       then tag the version, which has GitHub add Windows and publish
import { execFileSync, spawnSync } from 'node:child_process';
import { X509Certificate } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const { version } = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
const { appId, productName } = JSON.parse(readFileSync(path.join(root, 'electron-builder.json'), 'utf8'));
const tag = `v${version}`;
// The name the Apple sign-in for notarizing was saved under, in this Mac's keychain.
const PROFILE = process.env.APPLE_KEYCHAIN_PROFILE || 'curiosa';
const DAY = 86_400_000;

const args = process.argv.slice(2);
const unknown = args.find((arg) => !['--publish', '--unnotarized'].includes(arg));
const publish = args.includes('--publish');
const notarize = !args.includes('--unnotarized');

function stop(message) {
  console.error(`\n${message}`);
  process.exit(1);
}

const step = (message) => console.log(`\n${message}`);
const run = (command, params, options = {}) => execFileSync(command, params, { cwd: root, stdio: 'inherit', ...options });
const read = (command, params) => execFileSync(command, params, { cwd: root, encoding: 'utf8' }).trim();

/** Runs a check whose answer may arrive on either stream, and stops the release if it fails. */
function check(command, params, failure, options = {}) {
  const result = spawnSync(command, params, { cwd: root, encoding: 'utf8', ...options });
  const output = `${result.stdout ?? ''}${result.stderr ?? ''}`.trim();
  if (result.status !== 0) stop(`${failure}\n${output || result.error?.message || ''}`);
  return output;
}

/** Picks the certificate that lasts longest, since a new one overlaps the one it replaces. Returns its fingerprint. */
function checkSigning() {
  const pem = check('security', ['find-certificate', '-a', '-c', 'Developer ID Application', '-p'], 'No Developer ID Application certificate in the keychain.');
  // Only certificates whose private key is here can sign.
  const usable = read('security', ['find-identity', '-v', '-p', 'codesigning']);
  const [newest] = (pem.match(/-----BEGIN[\s\S]+?END CERTIFICATE-----/g) ?? [])
    .map((text) => new X509Certificate(text))
    .map((cert) => ({ id: cert.fingerprint.replaceAll(':', ''), ends: Date.parse(cert.validTo) }))
    .filter(({ id }) => usable.includes(id))
    .sort((a, b) => b.ends - a.ends);
  if (!newest) stop('No usable Developer ID Application certificate. It has expired or its private key is missing. See the README.');
  const days = Math.floor((newest.ends - Date.now()) / DAY);
  if (days < 60) console.warn(`The Developer ID certificate expires in ${days} days. See the README to renew it.`);
  if (notarize) check('xcrun', ['notarytool', 'history', '--keychain-profile', PROFILE], `Apple did not accept the saved sign-in “${PROFILE}”. See the README.`);
  return newest.id;
}

/** Only a clean commit that is on main and passed CI may be published. */
function checkCommit() {
  run('git', ['fetch', '--quiet', '--tags', 'origin', 'main']);
  if (read('git', ['status', '--porcelain'])) stop('There are uncommitted changes.');
  const head = read('git', ['rev-parse', 'HEAD']);
  if (head !== read('git', ['rev-parse', 'origin/main'])) stop('This commit is not the latest on main.');
  if (read('git', ['tag', '--list', tag])) stop(`${tag} is already tagged. Raise the version in package.json and push that first.`);
  const runs = JSON.parse(read('gh', ['run', 'list', '--workflow=ci.yml', `--commit=${head}`, '--json=conclusion']));
  if (!runs.some((ci) => ci.conclusion === 'success')) stop('CI has not passed for this commit yet.');
  return head;
}

/** Checks the app as a player gets it, from inside the finished installer. */
function checkInstaller(installer) {
  const mount = mkdtempSync(path.join(tmpdir(), 'curiosa-dmg-'));
  let mounted = false;
  // `stop` leaves at once, so let go of the installer on the way out.
  const release = () => {
    if (mounted) spawnSync('hdiutil', ['detach', mount, '-quiet', '-force']);
    mounted = false;
    rmSync(mount, { recursive: true, force: true });
  };
  process.once('exit', release);
  check('hdiutil', ['attach', installer, '-nobrowse', '-readonly', '-mountpoint', mount], 'The installer does not open.');
  mounted = true;
  const app = path.join(mount, `${productName}.app`);
  check('codesign', ['--verify', '--deep', '--strict', app], 'The signature is broken.');
  const signature = check('codesign', ['--display', '--verbose=2', app], 'The app is not signed.');
  if (!signature.includes(`Identifier=${appId}`)) stop(`The app is not signed as ${appId}.`);
  if (!signature.includes('Authority=Developer ID Application')) stop('The app is not signed with a Developer ID certificate.');
  if (!/flags=.*\bruntime\b/.test(signature)) stop('The app is missing the hardened runtime that Apple requires.');
  if (notarize) {
    check('xcrun', ['stapler', 'validate', app], 'Apple’s approval is not attached to the app.');
    check('spctl', ['--assess', '--type', 'execute', '--verbose', app], 'macOS would refuse to open the app.');
  }
  step('Opening the app out of sight');
  check(path.join(app, 'Contents/MacOS', productName), ['--check'], 'The packaged app does not start.', { timeout: 60_000 });
  release();
}

if (unknown) stop(`Unknown option ${unknown}.`);
if (process.platform !== 'darwin') stop('The Mac release can only be built on a Mac.');
if (publish && !notarize) stop('A release that Apple has not approved cannot be published.');

step('Checking the certificate');
const identity = checkSigning();
const head = publish ? checkCommit() : null;

step(`Building ${tag}`);
const installer = path.join(root, 'release', `${productName}-${version}-${process.arch}.dmg`);
// An older copy of this version must not pass for the new one.
rmSync(installer, { force: true });
run('npm', ['run', 'build']);
const env = { ...process.env };
for (const name of ['APPLE_ID', 'APPLE_APP_SPECIFIC_PASSWORD', 'APPLE_TEAM_ID', 'APPLE_API_KEY', 'APPLE_API_KEY_ID', 'APPLE_API_ISSUER', 'APPLE_KEYCHAIN_PROFILE']) delete env[name];
if (notarize) env.APPLE_KEYCHAIN_PROFILE = PROFILE;
run('npm', ['run', 'package:installer', '--', '--mac', `-c.mac.identity=${identity}`, '-c.mac.sign=scripts/sign-mac.mjs', `-c.mac.notarize=${notarize}`, '-c.forceCodeSigning=true'], { env });

step('Checking the installer');
if (!existsSync(installer)) stop(`${path.relative(root, installer)} was not built.`);
checkInstaller(installer);
console.log(`${path.relative(root, installer)} is ${notarize ? 'signed, approved by Apple' : 'signed, not approved by Apple,'} and starts.`);

if (publish) {
  step(`Publishing ${tag}`);
  // The draft must hold the Mac installer before the tag goes up, because the tag has GitHub publish it.
  if (spawnSync('gh', ['release', 'view', tag], { cwd: root, stdio: 'ignore' }).status === 0) {
    run('gh', ['release', 'upload', tag, installer, '--clobber']);
  } else {
    run('gh', ['release', 'create', tag, installer, '--draft', `--target=${head}`, `--title=${productName} ${tag}`, '--generate-notes']);
  }
  run('git', ['tag', tag, head]);
  run('git', ['push', 'origin', `refs/tags/${tag}`]);
  console.log('GitHub is building the Windows installer and will publish both when it is done.');
}
