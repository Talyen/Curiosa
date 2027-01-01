import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const gate = new URL('../scripts/heavy-gate.mjs', import.meta.url).href;

function play(t, env, { exit = 0, helper = true } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'curiosa-gate-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  // Stands in for the shared helper: free when asked, then runs what follows "--" as if admitted.
  const stub = path.join(dir, 'lane.py');
  if (helper) fs.writeFileSync(stub, `import os, subprocess, sys
if '--status' in sys.argv: print('{"state": "free", "slots": []}'); sys.exit()
print('admitted', flush=True)
code = ${exit} or subprocess.call(sys.argv[sys.argv.index('--') + 1:], env=dict(os.environ, RYAN_HEAVY_LANE_ACTIVE='1'))
sys.exit(code)
`);
  const script = path.join(dir, 'job.mjs');
  fs.writeFileSync(script, `import { enterGate } from ${JSON.stringify(gate)};
await enterGate();
console.log('ran', process.argv[2]);
process.exit(3);
`);
  const clean = { ...process.env, CODEX_HEAVY_LANE_HELPER: stub };
  for (const name of ['CI', 'RYAN_HEAVY_LANE_ACTIVE']) delete clean[name];
  const { status, stdout } = spawnSync(process.execPath, [script, '--only=shop'], { env: { ...clean, ...env }, encoding: 'utf8' });
  return { status, lines: stdout.trim().split('\n') };
}

test('a heavy script runs once inside the shared gate and passes on its result', t => {
  assert.deepEqual(play(t, {}), { status: 3, lines: ['admitted', 'ran --only=shop'] });
});

test('CI, a nested run and a computer without the gate start at once', t => {
  const alone = { status: 3, lines: ['ran --only=shop'] };
  assert.deepEqual(play(t, { CI: '1' }), alone);
  assert.deepEqual(play(t, { RYAN_HEAVY_LANE_ACTIVE: '1' }), alone);
  assert.deepEqual(play(t, {}, { helper: false }), alone);
});

test('reports and motion passes meant for CI are refused here before they wait for a place', () => {
  const env = { ...process.env };
  for (const name of ['CI', 'RYAN_HEAVY_LANE_ACTIVE']) delete env[name];
  // With no Python to be found, anything that got as far as the gate would fail differently.
  const refused = (script, ...args) => {
    const { status, stderr } = spawnSync(process.execPath, [new URL(`../scripts/${script}`, import.meta.url).pathname, ...args], { env: { ...env, PATH: '' }, encoding: 'utf8' });
    assert.equal(status, 1, stderr);
    return stderr;
  };
  assert.match(refused('balance.mjs', '--paired', '--careful'), /gh workflow run balance\.yml --ref <branch> -f args='--paired --careful'/);
  assert.match(refused('balance.mjs', '--runs=30', '--career=20'), /balance\.yml/);
  assert.match(refused('perf.mjs', '--motion'), /--only/);
  assert.match(refused('perf.mjs', '--motion', '--part=1/2'), /--only/);
});

test('a full gate starts nothing and says so in its exit code', t => {
  assert.deepEqual(play(t, {}, { exit: 75 }), { status: 75, lines: ['admitted'] });
});
