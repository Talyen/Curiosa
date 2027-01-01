import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';

const gate = new URL('../scripts/heavy-gate.mjs', import.meta.url).href;

function runNode(args, env) {
  return new Promise((resolve) => {
    execFile(process.execPath, args, { env, encoding: 'utf8' }, (error, stdout, stderr) => {
      resolve({ status: error?.code ?? 0, stdout, stderr });
    });
  });
}

async function play(t, env, { exit = 0, helper = true } = {}) {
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
  const { status, stdout } = await runNode([script, '--only=shop'], { ...clean, ...env });
  return { status, lines: stdout.trim().split('\n') };
}

test('heavy gate admission, bypasses, and local CI-refusal checks', async (t) => {
  const env = { ...process.env };
  for (const name of ['CI', 'RYAN_HEAVY_LANE_ACTIVE']) delete env[name];
  // With no Python to be found, anything that got as far as the gate would fail differently.
  const refused = async (script, ...args) => {
    const { status, stderr } = await runNode([new URL(`../scripts/${script}`, import.meta.url).pathname, ...args], { ...env, PATH: '' });
    assert.equal(status, 1, stderr);
    return stderr;
  };
  const [admitted, ciBypass, nestedBypass, noHelper, fullGate, balPaired, balCareer, perfMotion, perfPart] = await Promise.all([
    play(t, {}),
    play(t, { CI: '1' }),
    play(t, { RYAN_HEAVY_LANE_ACTIVE: '1' }),
    play(t, {}, { helper: false }),
    play(t, {}, { exit: 75 }),
    refused('balance.mjs', '--paired', '--careful'),
    refused('balance.mjs', '--runs=30', '--career=20'),
    refused('perf.mjs', '--motion'),
    refused('perf.mjs', '--motion', '--part=1/2'),
  ]);
  const alone = { status: 3, lines: ['ran --only=shop'] };
  assert.deepEqual(admitted, { status: 3, lines: ['admitted', 'ran --only=shop'] });
  assert.deepEqual(ciBypass, alone);
  assert.deepEqual(nestedBypass, alone);
  assert.deepEqual(noHelper, alone);
  assert.deepEqual(fullGate, { status: 75, lines: ['admitted'] });
  assert.match(balPaired, /gh workflow run balance\.yml --ref <branch> -f args='--paired --careful'/);
  assert.match(balCareer, /balance\.yml/);
  assert.match(perfMotion, /--only/);
  assert.match(perfPart, /--only/);
});
