import { DatabaseSync } from 'node:sqlite';
import timers from 'node:timers/promises';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

/** Takes a file's write lock, or returns nothing if someone has it. */
function take(file) {
  const db = new DatabaseSync(file);
  try {
    db.exec('BEGIN IMMEDIATE');
    return db;
  } catch (error) {
    db.close();
    if (error.errcode !== 5) throw error;
  }
}

/** Whether a run that is still waiting came first. A ticket nobody holds was left by a crash, so it goes. */
function behind(queue, mine) {
  for (const name of fs.readdirSync(queue).filter((name) => name.endsWith('.ticket')).sort()) {
    if (name >= mine) return false;
    const file = path.join(queue, name);
    // It may have left since the list was read, and opening it would make it again.
    if (!fs.existsSync(file)) continue;
    const left = take(file);
    if (!left) return true;
    left.close();
    fs.rmSync(file, { force: true });
    fs.rmSync(`${file}.new-journal`, { force: true });
  }
  return false;
}

// An OS-backed SQLite write lock survives neither a crash nor SIGKILL. No
// stale PID cleanup, shared Chrome profile or daemon required across worktrees.
// Each run holds a dated ticket the same way while it waits, so they go in order.
export async function acquireLayout(file = path.join(os.homedir(), '.curiosa-layout.sqlite'), waiting = console.log) {
  const queue = `${file}.queue`;
  fs.mkdirSync(queue, { recursive: true });
  const mine = `${String(Date.now()).padStart(15, '0')}-${process.hrtime.bigint()}-${process.pid}.ticket`;
  // Locked under another name first, so no one finds it unheld and clears it away.
  const draft = path.join(queue, `${mine}.new`);
  const ticket = take(draft);
  fs.renameSync(draft, path.join(queue, mine));
  let queued = false;
  try {
    for (;;) {
      const db = !behind(queue, mine) && take(file);
      if (db) return () => db.close();
      if (!queued) waiting('Another layout run is using Chrome. Waiting for it to finish.');
      queued = true;
      await timers.setTimeout(300);
    }
  } finally {
    fs.rmSync(path.join(queue, mine), { force: true });
    ticket.close();
  }
}
