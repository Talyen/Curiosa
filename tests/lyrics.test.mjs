import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { ENEMY_POOLS } from '../src/game/enemies.ts';
import { lyricAt, readRow } from '../src/lyrics.ts';

const music = new URL('../src/assets/music/', import.meta.url);

test('every boss has a song, and words timed to that very recording', () => {
  for (const { id } of ENEMY_POOLS.boss) {
    const song = readFileSync(new URL(`bosses/${id}.mp3`, music));
    const sheet = JSON.parse(readFileSync(new URL(`lyrics/${id}.json`, music), 'utf8'));
    assert.equal(sheet.audioSha256, createHash('sha256').update(song).digest('hex'), id);
    const words = sheet.lines.flatMap(readRow);
    for (const [i, word] of words.entries()) {
      if (i) assert.ok(word.start >= words[i - 1].end, `${id}: "${word.text}" at ${word.start}`);
    }
  }
});

test('words appear as they are sung and clear between lines', () => {
  const lines = [['one two', [1, 2, 3]], { text: 'three four', timings: [5, 6, 7, 8] }].map(readRow);
  assert.equal(lyricAt(lines, 0.5), null);
  assert.deepEqual(lyricAt(lines, 1), { line: 0, sung: 1, now: 0 });
  assert.deepEqual(lyricAt(lines, 2.5), { line: 0, sung: 2, now: 1 });
  assert.equal(lyricAt(lines, 3), null);
  const rest = lyricAt(lines, 6.5);
  assert.deepEqual(rest, { line: 1, sung: 1, now: -1 });
  assert.equal(lyricAt(lines, 6.8, rest), rest);
  assert.equal(lyricAt(lines, 8), null);
  assert.deepEqual(lyricAt(lines, 1), { line: 0, sung: 1, now: 0 });
});
