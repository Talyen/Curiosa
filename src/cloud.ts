/**
 * Keeps the player's saves with the platform they play on: iCloud in the iPhone app, and a file Steam Cloud carries on
 * the desktop. The device's own copy is always written first and is all there is without a platform. See Docs/Saves.md.
 */
import { DAILIES_KEPT, HISTORY_KEPT } from './game/progress.ts';

/** Somewhere a platform keeps one text for us. */
export interface CloudStore {
  read: () => Promise<string | null>;
  write: (text: string) => void;
  /** Another device has changed it while the game is open. */
  onChange?: (hear: (text: string | null) => void) => void;
}

const PROFILE = 'curiosa.profile';
/** Settings and the log stay behind: volume and text size suit the device, and a log is only for study. */
const SYNCED = [PROFILE, 'curiosa.run', 'curiosa.daily', 'curiosa.sandbox.run', 'curiosa.sandbox.daily'];
/** What this device last agreed with the cloud. */
const MARK = 'curiosa.sync';
const WAIT_MS = 3000;
const START_MS = 1000;

type Fields = Record<string, unknown>;

/** One save and when it was made. Without data, it is a run that has ended. */
interface Kept {
  at: number;
  data?: unknown;
}

export interface CloudSave {
  v: 1;
  /** Made up by the first device to save here, so another account's saves are never taken for these. */
  id: string;
  /** Rises when the player erases or replaces everything, so an older copy can't bring it back. */
  epoch: number;
  saves: Record<string, Kept>;
}

interface Mark {
  id?: string;
  epoch: number;
  at: Record<string, number>;
}

const isFields = (v: unknown): v is Fields => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const fieldsIn = (v: unknown) => (Array.isArray(v) ? v.filter(isFields) : []);

/** Whether `later` is this same win, carried on past Act III since. Two wins of one Daily Deal are still two runs. */
const wentOn = (win: Fields, later: Fields) =>
  Boolean(win.won && later.won) && Number(later.act) > 3 &&
  ['seed', 'deck', 'omen', 'dailyDate', 'challenge'].every((key) => win[key] === later[key]) &&
  Number(later.act) >= Number(win.act) && Number(later.bestDamage) >= Number(win.bestDamage);

/** Neither side loses anything: lists join, and of two numbers the higher stays. Where only one can be right, the newer is. */
function join(newer: unknown, older: unknown): unknown {
  if (newer === undefined || newer === null) return older;
  if (older === undefined || older === null) return newer;
  if (typeof newer === 'number' && typeof older === 'number') return Math.max(newer, older);
  if (typeof newer === 'boolean' && typeof older === 'boolean') return newer || older;
  if (Array.isArray(newer) && Array.isArray(older)) return [...new Set([...newer, ...older])];
  if (isFields(newer) && isFields(older)) {
    return Object.fromEntries([...new Set([...Object.keys(newer), ...Object.keys(older)])].map((key) => [key, join(newer[key], older[key])]));
  }
  return newer;
}

/** Joins two copies of a collection. Things an older version of the game has never heard of are kept for a newer one. */
export function joinProfiles(newer: unknown, older: unknown): unknown {
  if (!isFields(newer) || !isFields(older)) return newer ?? older;
  const joined = join(newer, older) as Fields;
  const a = isFields(newer.stats) ? newer.stats : {};
  const b = isFields(older.stats) ? older.stats : {};
  const stats: Fields = { ...(joined.stats as Fields | undefined) };
  // A streak can go down, so the higher of two isn't the true one.
  if ('streak' in a) stats.streak = a.streak;
  // A best hand is one hand, not the best of each part.
  if (isFields(a.bestHand) && isFields(b.bestHand)) stats.bestHand = Number(b.bestHand.damage) > Number(a.bestHand.damage) ? b.bestHand : a.bestHand;
  if (a.history || b.history) {
    const recent = fieldsIn(a.history);
    const earlier = fieldsIn(b.history).filter((run) => !recent.some((later) => wentOn(run, later)));
    const runs = new Map([...recent, ...earlier].map((run) => [JSON.stringify(run), run]));
    stats.history = [...runs.values()].slice(0, HISTORY_KEPT);
  }
  if (a.dailies || b.dailies) {
    const days = new Map<string, unknown>();
    for (const day of [...fieldsIn(a.dailies), ...fieldsIn(b.dailies)]) days.set(String(day.date), join(days.get(String(day.date)), day));
    stats.dailies = [...days].sort(([x], [y]) => (x < y ? 1 : -1)).slice(0, DAILIES_KEPT).map(([, day]) => day);
  }
  return { ...joined, stats };
}

function joinKept(key: string, cloud: Kept | undefined, mine: Kept | undefined): Kept | undefined {
  if (!cloud || !mine) return cloud ?? mine;
  const [newer, older] = mine.at > cloud.at ? [mine, cloud] : [cloud, mine];
  // Only one run can be on the table, so the one played last stays.
  return key === PROFILE ? { at: newer.at, data: joinProfiles(newer.data, older.data) } : newer;
}

/** What both the cloud and this device should hold. */
export function joinSaves(cloud: CloudSave | null, mine: CloudSave): CloudSave {
  if (!cloud) return mine;
  // An erased collection stays erased, but only between devices that had agreed before.
  if (cloud.id === mine.id && cloud.epoch !== mine.epoch) return cloud.epoch > mine.epoch ? cloud : mine;
  const saves: Record<string, Kept> = {};
  for (const key of new Set([...Object.keys(cloud.saves), ...Object.keys(mine.saves)])) {
    saves[key] = joinKept(key, cloud.saves[key], mine.saves[key])!;
  }
  return { ...cloud, saves };
}

function parsed(text: string | null): unknown {
  try {
    return JSON.parse(text ?? 'null');
  } catch {
    return null;
  }
}

function readSave(text: string | null): CloudSave | null {
  const raw = parsed(text);
  if (!isFields(raw) || raw.v !== 1 || typeof raw.id !== 'string' || !isFields(raw.saves)) return null;
  const saves = Object.entries(raw.saves).filter((entry): entry is [string, Fields & Kept] => isFields(entry[1]) && Number.isFinite(entry[1].at));
  return { v: 1, id: raw.id, epoch: Number(raw.epoch) || 0, saves: Object.fromEntries(saves) };
}

/** Written by a later version of the game, so this one must leave it alone. */
const isLater = (text: string | null) => {
  const raw = parsed(text);
  return isFields(raw) && Number(raw.v) > 1;
};

function readMark(): Mark {
  const raw = parsed(localStorage.getItem(MARK));
  if (!isFields(raw)) return { epoch: 0, at: {} };
  return { ...(typeof raw.id === 'string' && { id: raw.id }), epoch: Number(raw.epoch) || 0, at: isFields(raw.at) ? raw.at as Record<string, number> : {} };
}

/** Everything this device holds. */
function held(mark: Mark): CloudSave {
  const saves: Record<string, Kept> = {};
  for (const key of SYNCED) {
    const data = parsed(localStorage.getItem(key));
    // Saves from before there was a cloud have no time, and give way to any that do.
    if (data) saves[key] = { at: mark.at[key] ?? 1, data };
    else if (mark.at[key] && key !== PROFILE) saves[key] = { at: mark.at[key] };
  }
  return { v: 1, id: mark.id!, epoch: mark.epoch, saves };
}

/** How the device writes and forgets a save of its own. */
export interface Local {
  put: (key: string, value: string) => void;
  drop: (key: string) => void;
}

export interface Cloud {
  /** The game has just saved this, or let go of it. */
  touched: (key: string) => void;
  /** The player erased everything or put another collection in its place. */
  startedOver: () => void;
  /** Sends what is waiting, before the game closes. */
  flush: () => void;
}

/** Joins the device's saves with the platform's, then keeps them alike. `onNews` hears when another device changed them. */
export async function openCloud(store: CloudStore, local: Local, onNews: () => void): Promise<Cloud> {
  let known: CloudSave | null = null;
  let sent = '';
  /** Nothing is written until the platform has answered, so a slow one never has its saves replaced. */
  let open = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const setMark = (mark: Mark) => local.put(MARK, JSON.stringify(mark));

  const send = () => {
    clearTimeout(timer);
    timer = undefined;
    if (!open) return;
    const mark = readMark();
    const mine = held({ ...mark, id: mark.id ?? known?.id ?? crypto.randomUUID() });
    known = joinSaves(known, mine);
    if (mark.id !== known.id) setMark({ ...mark, id: known.id });
    const text = JSON.stringify(known);
    if (text === sent) return;
    sent = text;
    store.write(text);
  };

  /** Takes in what the platform holds. Says whether that changed anything here. */
  const receive = (text: string | null) => {
    if (isLater(text)) {
      open = false;
      return false;
    }
    open = true;
    sent = text ?? '';
    const mark = readMark();
    const theirs = readSave(text);
    const mine = held({ ...mark, id: mark.id ?? theirs?.id ?? crypto.randomUUID() });
    // A device that never agreed with this cloud has nothing to say about what was erased in it.
    known = joinSaves(theirs, mark.id ? mine : { ...mine, epoch: theirs?.epoch ?? mark.epoch });
    let changed = false;
    const at: Mark['at'] = {};
    for (const key of SYNCED) {
      const kept = known.saves[key];
      if (kept) at[key] = kept.at;
      const next = kept?.data === undefined ? null : JSON.stringify(kept.data);
      const now = localStorage.getItem(key);
      if (next === now) continue;
      changed = true;
      if (next === null) local.drop(key);
      else local.put(key, next);
    }
    setMark({ id: known.id, epoch: known.epoch, at });
    if (JSON.stringify(known) !== sent) timer ??= setTimeout(send, WAIT_MS);
    return changed;
  };

  const hear = (text: string | null) => {
    try {
      if (receive(text)) onNews();
    } catch {
      // The device is out of room. What it has still plays.
    }
  };

  let started = false;
  const first = store.read().then((text) => {
    if (started) hear(text);
    else receive(text);
  }).catch(() => {});
  await Promise.race([first, new Promise((resolve) => { setTimeout(resolve, START_MS); })]);
  started = true;
  store.onChange?.(hear);

  return {
    touched: (key) => {
      if (!SYNCED.includes(key)) return;
      const mark = readMark();
      // Later than anything seen, whatever the clocks say.
      mark.at[key] = Math.max(Date.now(), (known?.saves[key]?.at ?? 0) + 1);
      setMark(mark);
      timer ??= setTimeout(send, WAIT_MS);
    },
    startedOver: () => {
      const mark = readMark();
      setMark({ ...mark, epoch: Math.max(mark.epoch, known?.epoch ?? 0) + 1 });
      timer ??= setTimeout(send, WAIT_MS);
    },
    flush: () => {
      if (timer !== undefined) send();
    },
  };
}
