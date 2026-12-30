/** A song's words against its own clock. Lines and words are in order and never overlap. */
export interface LyricWord {
  text: string;
  start: number;
  end: number;
}

/** Words that run together share a boundary, so there is one more time than there are words. A line with rests gives each word its own pair. */
export type LyricRow = [text: string, times: number[]] | { text: string; timings: number[] };

export function readRow(row: LyricRow): LyricWord[] {
  const shared = Array.isArray(row);
  const [text, times] = shared ? row : [row.text, row.timings];
  const words = text.trim().split(/\s+/u);
  if (!text.trim() || times.length !== (shared ? words.length + 1 : words.length * 2)) {
    throw new Error(`Words and times disagree in "${text}"`);
  }
  return words.map((word, i) => {
    const at = shared ? i : i * 2;
    const start = times[at]!;
    const end = times[at + 1]!;
    if (!(end > start)) throw new Error(`"${word}" ends before it starts in "${text}"`);
    return { text: word, start, end };
  });
}

export interface LyricFrame {
  line: number;
  /** How many of the line's words have been sung or begun. */
  sung: number;
  /** The word being sung, or -1 in a rest. */
  now: number;
}

/** What is being sung at a moment, or null between lines. It returns `last` itself while nothing has changed. */
export function lyricAt(lines: readonly LyricWord[][], time: number, last: LyricFrame | null = null): LyricFrame | null {
  const ahead = lines.findIndex((words) => words[0]!.start > time);
  const line = (ahead < 0 ? lines.length : ahead) - 1;
  const words = lines[line];
  if (!words || time >= words.at(-1)!.end) return null;
  const sung = words.filter((word) => word.start <= time).length;
  const now = time < words[sung - 1]!.end ? sung - 1 : -1;
  return last?.line === line && last.sung === sung && last.now === now ? last : { line, sung, now };
}
