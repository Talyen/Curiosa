/** One run of things of the same shape. */
export interface PieceGroup {
  count: number;
  /** Width over height. */
  shape: number;
  /** Room for a heading over it. */
  head?: number;
}

interface Room {
  width: number;
  height: number;
  gap: number;
  rowGap: number;
  /** What stands beneath each picture. */
  label: number;
  least: number;
  most: number;
}

/**
 * The largest pieces that all fit in the room at once. When even the least size doesn't fit, as many as the width takes
 * go side by side and the rest are reached by scrolling.
 */
export function fitPieces(groups: PieceGroup[], room: Room): { columns: number; piece: number; fits: boolean } {
  const across = (piece: number) => Math.max(1, Math.floor((room.width + room.gap) / (piece + room.gap)));
  const widest = (columns: number) => (room.width - room.gap * (columns - 1)) / columns;
  const tall = (piece: number, columns: number) => groups.reduce((sum, g) => {
    const rows = Math.ceil(g.count / columns);
    return sum + (g.head ?? 0) + rows * (piece / g.shape + room.label) + Math.max(0, rows - 1) * room.rowGap;
  }, 0);
  for (let piece = Math.floor(Math.min(room.most, room.width)); piece >= room.least; piece -= 2) {
    const columns = across(piece);
    if (tall(piece, columns) > room.height) continue;
    // Rows as even as they go, so seven lie four and three rather than five and two.
    const most = Math.max(1, ...groups.map((g) => g.count));
    let even = Math.min(columns, most);
    while (even > 1 && tall(piece, even - 1) <= tall(piece, columns)) even--;
    return { columns: even, piece, fits: true };
  }
  const columns = across(room.least);
  return { columns, piece: Math.floor(widest(columns)), fits: false };
}
