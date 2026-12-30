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
await enterGate({ first: () => { console.log('locked'); return () => console.log('released'); }, env: { HELD: '1' } });
console.log('ran', process.argv[2], process.env.HELD ?? 'alone');
process.exit(3);
`);
  const clean = { ...process.env, CODEX_HEAVY_LANE_HELPER: stub };
  for (const name of ['CI', 'RYAN_HEAVY_LANE_ACTIVE']) delete clean[name];
  const { status, stdout } = spawnSync(process.execPath, [script, '--only=shop'], { env: { ...clean, ...env }, encoding: 'utf8' });
  return { status, lines: stdout.trim().split('\n') };
}

test('a heavy script runs once inside the shared gate, holding its own lock throughout', t => {
  assert.deepEqual(play(t, {}), { status: 3, lines: ['locked', 'admitted', 'ran --only=shop 1', 'released'] });
});

test('CI, a nested run and a computer without the gate start at once', t => {
  const alone = { status: 3, lines: ['ran --only=shop alone'] };
  assert.deepEqual(play(t, { CI: '1' }), alone);
  assert.deepEqual(play(t, { RYAN_HEAVY_LANE_ACTIVE: '1' }), alone);
  assert.deepEqual(play(t, {}, { helper: false }), alone);
});

test('a full gate starts nothing and says so in its exit code', t => {
  assert.deepEqual(play(t, {}, { exit: 75 }), { status: 75, lines: ['locked', 'admitted', 'released'] });
});
