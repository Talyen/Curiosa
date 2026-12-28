import { DatabaseSync } from 'node:sqlite';
import { setTimeout as delay } from 'node:timers/promises';
import path from 'node:path';
import os from 'node:os';

// An OS-backed SQLite write lock survives neither a crash nor SIGKILL. No
// stale PID cleanup, shared Chrome profile or daemon required across worktrees.
export async function acquireLayout(file = path.join(os.homedir(), '.curiosa-layout.sqlite'), waiting = console.log) {
  const db = new DatabaseSync(file);
  let queued = false;
  for (;;) {
    try {
      db.exec('BEGIN IMMEDIATE');
      return () => db.close();
    } catch (error) {
      if (error.errcode !== 5) {
        db.close();
        throw error;
      }
      if (!queued) waiting('Another layout run is using Chrome. Waiting for it to finish.');
      queued = true;
      await delay(300);
    }
  }
}
