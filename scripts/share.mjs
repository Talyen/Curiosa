/**
 * Deals jobs into even piles and returns one of them. Longest first, so no pile ends waiting on one long job.
 * @template T
 * @param {T[]} jobs
 * @param {(job: T) => number} cost
 */
export function deal(jobs, cost, part = 1, parts = 1) {
  const piles = Array.from({ length: parts }, () => ({ total: 0, jobs: /** @type {T[]} */ ([]) }));
  for (const job of jobs.toSorted((a, b) => cost(b) - cost(a))) {
    const pile = piles.reduce((least, each) => (each.total < least.total ? each : least));
    pile.total += cost(job);
    pile.jobs.push(job);
  }
  return piles[part - 1].jobs;
}
