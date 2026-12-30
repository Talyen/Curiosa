/** The size of the open album on this screen. Lengths are in pixels. */
export interface AlbumSize {
  /** Two pages lie open side by side, or one on a narrow screen. */
  two: boolean;
  page: { width: number; height: number };
  /** Around what is on a page. */
  pad: number;
  /** The foot of a page, with its number. */
  foot: number;
  /** The strip of painting over a chapter's first page, where it has no page of its own. */
  band: number;
  rem: number;
}

const between = (least: number, value: number, most: number) => Math.max(least, Math.min(most, value));

/** As large as the window allows, keeping the shape of a book and room around it for the tabs and bookmarks. */
export function albumSize(width: number, height: number, rem: number): AlbumSize {
  const touch = Math.max(44, 2.15 * rem);
  const two = width > height * 1.1;
  const low = height < 28 * rem;
  const above = two ? (low ? touch + 0.5 * rem : 4.6 * rem) : 2 * touch + 0.9 * rem;
  const below = two ? (low ? 0.75 * rem : 1.75 * rem) : touch + 1.1 * rem;
  const beside = two ? (low ? 3.4 * rem : 4.5 * rem) : Math.max(1.1 * rem, width * 0.045);
  const tall = height - above - below;
  const wide = (width - 2 * beside) / (two ? 2 : 1);
  const page = { width: Math.floor(Math.min(wide, tall * (two ? 0.92 : 0.8))), height: Math.floor(Math.min(tall, wide * (two ? 1.62 : 1.95))) };
  return {
    two, page, rem,
    pad: between(0.8 * rem, page.width * 0.065, 2.6 * rem),
    foot: touch,
    band: two ? 0 : between(6.5 * rem, page.height * 0.27, 17 * rem),
  };
}

export interface PageFit { columns: number; rows: number; piece: number }

interface PageGoods {
  /** How many the fullest chapter has. */
  count: number;
  /** Width over height. */
  shape: number;
  label: number;
  gap: number;
  least: number;
  most: number;
}

/** The most on a page. More of them can't be told apart at a glance. */
const FULL_PAGE = 9;

/** As many as fit without going below the least size, and then as large as they go. */
export function fitPage(room: { width: number; height: number }, goods: PageGoods): PageFit {
  const { count, shape, label, gap, least, most } = goods;
  let best: (PageFit & { shown: number }) | undefined;
  let largest: PageFit = { columns: 1, rows: 1, piece: 0 };
  for (let columns = 1; columns <= 6; columns++) {
    for (let rows = 1; rows <= 4; rows++) {
      const piece = Math.floor(Math.min(most, (room.width - gap * (columns - 1)) / columns, ((room.height - gap * (rows - 1)) / rows - label) * shape));
      if (piece > largest.piece) largest = { columns, rows, piece };
      if (piece < least || columns * rows > Math.max(FULL_PAGE, columns)) continue;
      const shown = Math.min(columns * rows, count);
      if (!best || shown > best.shown || (shown === best.shown && piece > best.piece)) best = { columns, rows, piece, shown };
    }
  }
  return best ? { columns: best.columns, rows: best.rows, piece: best.piece } : largest;
}

/** Where each page of a chapter starts, when its first page holds one number and the rest another. */
export function dealPages(count: number, first: number, rest: number): { from: number; to: number }[] {
  const pages = [{ from: 0, to: Math.min(count, first) }];
  for (let from = first; from < count; from += rest) pages.push({ from, to: Math.min(count, from + rest) });
  return pages;
}
