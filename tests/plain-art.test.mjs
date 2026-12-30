import assert from 'node:assert/strict';
import test from 'node:test';
import { plainArt, webpSize } from '../scripts/plain-art.mjs';

/** The start of a WebP file of this kind, with its size where that kind keeps it. */
function webp(kind, write) {
  const file = Buffer.alloc(30);
  file.write('RIFF', 0);
  file.write('WEBP' + kind, 8);
  write(file);
  return file;
}

test('a stand-in picture has the size of the painting it replaces, whichever way the file was saved', () => {
  const lossy = webp('VP8 ', (f) => { f.writeUInt16LE(1024, 26); f.writeUInt16LE(1434, 28); });
  const lossless = webp('VP8L', (f) => f.writeUInt32LE((640 - 1) | ((480 - 1) << 14), 21));
  const extended = webp('VP8X', (f) => { f.writeUIntLE(2048 - 1, 24, 3); f.writeUIntLE(1152 - 1, 27, 3); });
  assert.deepEqual([lossy, lossless, extended].map(webpSize), [[1024, 1434], [640, 480], [2048, 1152]]);
  assert.match(plainArt(lossy).toString(), /^<svg [^>]*width="1024" height="1434" viewBox="0 0 1024 1434"/);
});

test('a broken picture gets no stand-in, so the check still sees it is broken', () => {
  for (const file of [Buffer.alloc(0), Buffer.from('<!doctype html><title>Not a picture at all</title>'), webp('JUNK', () => {})]) {
    assert.equal(plainArt(file), null);
  }
});
