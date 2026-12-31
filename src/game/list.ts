/** What a list holds at a place that must exist. Fails there, instead of somewhere later with nothing in hand. */
export function at<T>(list: readonly T[], index: number): T {
  if (index in list) return list[index] as T;
  throw new RangeError(`Nothing at ${index} in a list of ${list.length}`);
}

/** Whether something is the one named, or among those named. */
export const names = (named: string | readonly string[] | undefined, id: string) =>
  typeof named === 'string' ? named === id : Boolean(named?.includes(id));

/** One of a list that is never empty. Draws once. */
export const oneOf = <T>(list: readonly T[], random: () => number): T => at(list, Math.floor(random() * list.length));
