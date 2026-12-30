// Stand-ins for the paintings, for checks that ask where things are and not how they look. Without a graphics card
// Chrome spends most of its time unpacking pictures nobody will see, over and over as they move.

/** The width and height a WebP file says it has, or null if it isn't one. */
export function webpSize(file) {
  if (file.length < 30 || file.toString('latin1', 0, 4) !== 'RIFF' || file.toString('latin1', 8, 12) !== 'WEBP') return null;
  switch (file.toString('latin1', 12, 16)) {
    case 'VP8 ': return [file.readUInt16LE(26) & 0x3fff, file.readUInt16LE(28) & 0x3fff];
    case 'VP8L': return [(file.readUInt32LE(21) & 0x3fff) + 1, ((file.readUInt32LE(21) >> 14) & 0x3fff) + 1];
    case 'VP8X': return [file.readUIntLE(24, 3) + 1, file.readUIntLE(27, 3) + 1];
    default: return null;
  }
}

/** A flat picture of the same size, so everything around it lands in the same place. A broken file is served as it is. */
export function plainArt(file) {
  const size = webpSize(file);
  if (!size) return null;
  const [width, height] = size;
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><path fill="#567" d="M0 0h${width}v${height}H0z"/></svg>`);
}
