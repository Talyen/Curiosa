// Builds the iPhone and iPad app on this Mac, and opens it in a simulator to prove it runs. Nothing else builds it:
// GitHub often has no Mac to lend, so iOS is only looked at when a release is being made.
//   npm run release:ios                   check it in a simulator, then sign it for the App Store into release/
//   npm run release:ios -- --unsigned     only the simulator check, which needs no Apple account
//   npm run release:ios -- --publish      the same as the first, then send it to App Store Connect for TestFlight
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { appId, certificates, check, checkCommit, productName, read, root, run, step, stop, version } from './release-tools.mjs';

const args = process.argv.slice(2);
const unknown = args.find((arg) => !['--publish', '--unsigned'].includes(arg));
const publish = args.includes('--publish');
const signed = !args.includes('--unsigned');

const out = path.join(root, 'release/ios');
const archive = path.join(out, `${productName}.xcarchive`);

if (unknown) stop(`Unknown option ${unknown}.`);
if (process.platform !== 'darwin') stop('The iOS app can only be built on a Mac.');
if (publish && !signed) stop('An unsigned app cannot be sent to Apple.');

/** The Apple team that signs. Every certificate names its team, so it needn't be written down here. */
function findTeam() {
  const team = process.env.APPLE_TEAM_ID
    || ['Apple Distribution', 'Apple Development', 'Developer ID Application'].map((kind) => certificates(kind)[0]?.team).find(Boolean);
  if (!team) stop('No Apple certificate on this Mac says which team to sign for. Set APPLE_TEAM_ID. See the README.');
  return team;
}

/** App Store Connect takes each build number once. A count of commits always rises. */
const build = read('git', ['rev-list', '--count', 'HEAD']);
const numbers = [`MARKETING_VERSION=${version}`, `CURRENT_PROJECT_VERSION=${build}`];

function xcodebuild(params, failure) {
  const result = spawnSync('xcodebuild', params, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28 });
  if (result.status === 0) return;
  const log = `${result.stdout ?? ''}${result.stderr ?? ''}`;
  writeFileSync(path.join(out, 'xcodebuild.log'), log);
  const errors = [...new Set(log.split('\n').filter((line) => /error:/i.test(line)))].join('\n');
  stop(`${failure}\n${errors || log.slice(-2000)}\nThe whole log is in release/ios/xcodebuild.log.`);
}

const project = [
  '-project', 'ios/App/App.xcodeproj', '-scheme', 'App', '-configuration', 'Release', '-derivedDataPath', path.join(out, 'build'),
  // Xcode's own settings can send every build somewhere else, whatever folder it is given.
  '-IDEBuildLocationStyle=Unique',
];

/** Opens the app in a new, hidden iPhone with nothing saved on it, and waits for the title. */
function checkInSimulator() {
  xcodebuild([...project, '-destination', 'generic/platform=iOS Simulator', 'ARCHS=arm64', 'CODE_SIGNING_ALLOWED=NO', ...numbers, 'build'], 'The app does not build.');
  const app = path.join(out, 'build/Build/Products/Release-iphonesimulator/App.app');
  // The newest iOS may only run on the newest device, so take the newest one that has an ordinary Pro.
  const newest = (list, name) => list.toSorted((a, b) => name(b).localeCompare(name(a), 'en', { numeric: true }));
  const pros = ({ supportedDeviceTypes }) => supportedDeviceTypes.filter(({ name }) => /^iPhone \d+ Pro$/.test(name));
  const runtimes = JSON.parse(read('xcrun', ['simctl', 'list', 'runtimes', '-j'])).runtimes
    .filter((r) => r.isAvailable && r.platform === 'iOS' && pros(r).length);
  const [runtime] = newest(runtimes, (r) => r.version);
  const [phone] = runtime ? newest(pros(runtime), (type) => type.name) : [];
  if (!phone) stop('Xcode has no iPhone simulator. Add one in its settings, under Components.');
  const device = read('xcrun', ['simctl', 'create', `${productName} Check`, phone.identifier, runtime.identifier]);
  // `stop` leaves at once, so the simulator is cleared away on the way out.
  const clear = () => {
    spawnSync('xcrun', ['simctl', 'shutdown', device]);
    spawnSync('xcrun', ['simctl', 'delete', device]);
  };
  process.once('exit', clear);
  check('xcrun', ['simctl', 'bootstatus', device, '-b'], 'The simulator does not start.', { timeout: 300_000 });
  check('xcrun', ['simctl', 'install', device, app], 'The app does not install.');
  const said = check('xcrun', ['simctl', 'launch', '--console', device, appId, '--check'], 'The app does not start.', { timeout: 120_000 });
  if (!said.includes('CURIOSA DRAWN')) stop(`The app opens, but the game never appears.\n${said}`);
  process.off('exit', clear);
  clear();
  console.log(`It opens on ${phone.name} with iOS ${runtime.version}.`);
}

function sign(team) {
  xcodebuild([...project, '-destination', 'generic/platform=iOS', '-archivePath', archive, '-allowProvisioningUpdates',
    `DEVELOPMENT_TEAM=${team}`, ...numbers, 'archive'], 'The app could not be signed. Sign in to Xcode, under Settings, Accounts. See the README.');
}

/** Packs the signed app into a folder, or hands it to App Store Connect. */
function send(team, destination) {
  const folder = path.join(out, destination);
  const options = path.join(out, `${destination}.plist`);
  rmSync(folder, { recursive: true, force: true });
  writeFileSync(options, JSON.stringify({
    method: 'app-store-connect', destination, teamID: team, signingStyle: 'automatic', manageAppVersionAndBuildNumber: false,
  }));
  execFileSync('plutil', ['-convert', 'xml1', options]);
  xcodebuild(['-exportArchive', '-archivePath', archive, '-exportPath', folder, '-exportOptionsPlist', options, '-allowProvisioningUpdates'],
    destination === 'upload' ? 'App Store Connect did not take the app.' : 'The app could not be packed for the App Store. See the README.');
  return folder;
}

const team = signed ? findTeam() : null;
if (publish) checkCommit();

step(`Building ${version} (${build})`);
mkdirSync(out, { recursive: true });
rmSync(archive, { recursive: true, force: true });
run('npm', ['run', 'build']);
run('npx', ['--no-install', 'cap', 'sync', 'ios']);
if (publish && read('git', ['status', '--porcelain'])) stop('Building changed the iOS project. Look at the changes and commit them first.');

step('Opening the app out of sight');
checkInSimulator();

if (signed) {
  step('Signing it');
  sign(team);
  const folder = send(team, 'export');
  const packed = readdirSync(folder).find((file) => file.endsWith('.ipa'));
  if (!packed) stop('Xcode did not leave an app behind.');
  const ipa = path.join(root, 'release', `${productName}-${version}-${build}.ipa`);
  copyFileSync(path.join(folder, packed), ipa);
  console.log(`${path.relative(root, ipa)} is signed for the App Store.`);
}
if (publish) {
  step('Sending it to App Store Connect');
  send(team, 'upload');
  console.log('It will show in TestFlight once Apple has processed it, usually within the hour.');
}
