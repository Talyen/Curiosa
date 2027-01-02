/** What the shopkeeper sees happen in the shop. */
export type KeeperCue = 'greet' | 'buy' | 'sell' | 'reroll' | 'refuse';

const watching = new Set<(cue: KeeperCue) => void>();

/** Lets the shopkeeper know, if one is there. */
export const tellKeeper = (cue: KeeperCue) => watching.forEach((hear) => hear(cue));

export function keeperHears(hear: (cue: KeeperCue) => void) {
  watching.add(hear);
  return () => { watching.delete(hear); };
}
