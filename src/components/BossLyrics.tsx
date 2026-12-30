import { useEffect, useState } from 'react';
import { lyricAt, type LyricFrame, type LyricRow, type LyricWord, readRow } from '../lyrics';
import { songTime } from '../music';

const sheets = import.meta.glob<{ lines: LyricRow[] }>('../assets/music/lyrics/*.json', { import: 'default' });

/** The words of a boss's song along the foot of its portrait, as they are sung. With no song to hear there are no words. */
export function BossLyrics({ bossId }: { bossId: string }) {
  const [lines, setLines] = useState<LyricWord[][]>([]);
  const [frame, setFrame] = useState<LyricFrame | null>(null);

  useEffect(() => {
    let gone = false;
    void sheets[`../assets/music/lyrics/${bossId}.json`]?.().then((sheet) => {
      if (!gone) setLines(sheet.lines.map(readRow));
    }).catch(() => {});
    return () => { gone = true; };
  }, [bossId]);

  // It follows the recording itself, so a pause, a hidden window or a slow start can't put them out of step.
  useEffect(() => {
    if (!lines.length) return;
    let last: LyricFrame | null = null;
    let next = 0;
    const follow = () => {
      const time = songTime(bossId);
      const frame = time === null ? null : lyricAt(lines, time, last);
      if (frame !== last) setFrame(last = frame);
      next = requestAnimationFrame(follow);
    };
    follow();
    return () => cancelAnimationFrame(next);
  }, [bossId, lines]);

  const words = frame && lines[frame.line];
  if (!words) return null;
  // The whole line takes its place at once, so no word moves as the next arrives.
  return (
    <span className="boss-lyrics" aria-hidden="true">
      <span key={frame.line} className="boss-lyric-line">
        {words.map((word, i) => (
          <span key={i}>
            <span className={`boss-lyric ${i < frame.sung ? 'is-sung' : ''} ${i === frame.now ? 'is-now' : ''}`}>{word.text}</span>{' '}
          </span>
        ))}
      </span>
    </span>
  );
}
