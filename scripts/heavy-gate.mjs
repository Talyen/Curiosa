import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const HELPER = path.join(os.homedir(), 'Developer/.coordination/heavy_lane.py');
/** The longest wait and the longest run the gate allows. */
const LIMIT = '900';

/**
 * Runs this script again inside the gate every project on this Mac shares, which lets two heavy jobs run at once, then
 * exits with its result. The gate's locks belong to the system, so a crashed run frees its place. Returns at once in CI,
 * inside the gate already, or on a computer without the gate. `first` takes any other lock before a place in the gate,
 * so that a run waiting for that lock doesn't hold up everyone else.
 */
export async function enterGate({ first, env = {}, helper = process.env.CODEX_HEAVY_LANE_HELPER || HELPER } = {}) {
  if (process.env.CI || process.env.RYAN_HEAVY_LANE_ACTIVE || !fs.existsSync(helper)) return;
  const release = await first?.();
  const script = path.relative(process.cwd(), process.argv[1]);
  let state;
  try {
    state = JSON.parse(spawnSync('python3', [helper, '--status'], { encoding: 'utf8' }).stdout);
  } catch {}
  if (state?.state === 'busy') {
    console.log('Two heavy jobs are already running on this Mac. Waiting up to 15 minutes for a place:');
    for (const { owner } of state.slots) console.log(`  ${owner.owner ?? 'unknown'}: ${owner.command?.join(' ').slice(0, 120) ?? ''}`);
  }
  const child = spawn('python3', [
    helper, '--owner', `curiosa ${path.basename(script)} ${process.pid}`, '--wait', LIMIT, '--timeout', LIMIT,
    '--', process.execPath, ...process.execArgv, ...process.argv.slice(1),
  ], { stdio: 'inherit', env: { ...process.env, ...env } });
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => child.kill(signal === 'SIGHUP' ? 'SIGTERM' : signal));
  const code = await new Promise((resolve) => {
    child.once('error', (error) => { console.error(error.message); resolve(1); });
    child.once('exit', (status) => resolve(status ?? 1));
  });
  release?.();
  if (code === 75) console.error('No place came free, so nothing ran. That is not a fault in the game. Run it again later.');
  if (code === 124) console.error('Stopped after 15 minutes. Run a smaller part.');
  process.exit(code);
}
