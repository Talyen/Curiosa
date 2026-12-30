export type Show = 'all' | 'found' | 'missing';
export type Order = 'set' | 'name' | 'newest';
export interface Finding { words: string; show: Show; order: Order }
export const FIND_ALL: Finding = { words: '', show: 'all', order: 'set' };

interface Findable {
  name: string;
  found: boolean;
  /** Everything it can be looked for by. What it does stays unsaid until it is found. */
  says: string;
  /** How many of its kind have been found since, if that is known. */
  since?: number;
}

/** What was asked for, in the order asked for. Every word has to be somewhere in what a piece says. */
export function findPieces<T extends Findable>(pieces: readonly T[], { words, show, order }: Finding): T[] {
  const asked = words.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const kept = pieces.filter((p) => {
    const says = p.says.toLowerCase();
    return asked.every((word) => says.includes(word)) && (show === 'all' || p.found === (show === 'found'));
  });
  if (order === 'name') return kept.sort((a, b) => a.name.localeCompare(b.name));
  if (order === 'newest') return kept.sort((a, b) => (a.since ?? 1e6) - (b.since ?? 1e6));
  return kept;
}
