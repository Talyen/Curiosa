const suffixes = ['', 'k', 'm', 'b', 't'];

/** Keep up to three significant digits on the felt. Only the displayed factors are rounded. */
export function formatScoreFactor(value: number, whole = Number.isInteger(value)): string {
  let n = whole ? Math.round(value) : Math.round(value * 10) / 10;
  let unit = 0;
  while (n >= 1000 && unit < suffixes.length - 1) {
    n /= 1000;
    unit++;
  }
  if (!unit) return n.toLocaleString();
  const rounded = Number(n.toPrecision(3));
  if (rounded === 1000 && unit < suffixes.length - 1) return '1' + suffixes[unit + 1];
  return rounded.toLocaleString() + suffixes[unit];
}
