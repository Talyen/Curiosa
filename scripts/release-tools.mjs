// What the Mac and iOS releases share.
import { execFileSync, spawnSync } from 'node:child_process';
import { X509Certificate } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = fileURLToPath(new URL('..', import.meta.url));
export const { version } = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
export const { appId, productName } = JSON.parse(readFileSync(path.join(root, 'electron-builder.json'), 'utf8'));

export function stop(message) {
  console.error(`\n${message}`);
  process.exit(1);
}

export const step = (message) => console.log(`\n${message}`);
export const run = (command, params, options = {}) => execFileSync(command, params, { cwd: root, stdio: 'inherit', ...options });
export const read = (command, params) => execFileSync(command, params, { cwd: root, encoding: 'utf8' }).trim();

/** Runs a check whose answer may arrive on either stream, and stops the release if it fails. */
export function check(command, params, failure, options = {}) {
  const result = spawnSync(command, params, { cwd: root, encoding: 'utf8', ...options });
  const output = `${result.stdout ?? ''}${result.stderr ?? ''}`.trim();
  if (result.status !== 0) stop(`${failure}\n${output || result.error?.message || ''}`);
  return output;
}

/** The certificates of a kind whose private key is on this Mac, the one that lasts longest first. */
export function certificates(kind) {
  const found = spawnSync('security', ['find-certificate', '-a', '-c', kind, '-p'], { encoding: 'utf8' }).stdout ?? '';
  // Only certificates whose private key is here can sign.
  const usable = read('security', ['find-identity', '-v', '-p', 'codesigning']);
  return (found.match(/-----BEGIN[\s\S]+?END CERTIFICATE-----/g) ?? [])
    .map((text) => new X509Certificate(text))
    .map((cert) => ({ id: cert.fingerprint.replaceAll(':', ''), ends: Date.parse(cert.validTo), team: cert.subject.match(/^OU=(\w+)$/m)?.[1] }))
    .filter(({ id }) => usable.includes(id))
    .sort((a, b) => b.ends - a.ends);
}

/** Only a clean commit that is on main and passed CI may be published. Returns it. */
export function checkCommit() {
  run('git', ['fetch', '--quiet', '--tags', 'origin', 'main']);
  if (read('git', ['status', '--porcelain'])) stop('There are uncommitted changes.');
  const head = read('git', ['rev-parse', 'HEAD']);
  if (head !== read('git', ['rev-parse', 'origin/main'])) stop('This commit is not the latest on main.');
  const runs = JSON.parse(read('gh', ['run', 'list', '--workflow=ci.yml', `--commit=${head}`, '--json=conclusion']));
  if (!runs.some((ci) => ci.conclusion === 'success')) stop('CI has not passed for this commit yet.');
  return head;
}
