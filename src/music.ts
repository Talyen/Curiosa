/**
 * Music for the game: one track for the title, a few that take turns through a run, and a song for each boss.
 *
 *   src/assets/music/title.mp3           the title, run setup and endings
 *   src/assets/music/battle/*.mp3        every other fight, and the shops between them, in turn
 *   src/assets/music/bosses/<boss>.mp3   that boss's fight
 *
 * Tracks are never mixed into each other, since they have keys and tempos of their own. The old one leaves, the table is
 * heard for a breath, and the new one comes in from its own beginning. A shop is no change of track: the one that was
 * playing carries on as if from the next room, and opens up again for the fight.
 */

import { isAway, onAwayChange } from './away';

const titleUrl = Object.values(import.meta.glob<string>('./assets/music/title.mp3', { eager: true, query: '?url', import: 'default' }))[0];
const battleUrls = Object.values(import.meta.glob<string>('./assets/music/battle/*.mp3', { eager: true, query: '?url', import: 'default' }));
const songUrls = import.meta.glob<string>('./assets/music/bosses/*.mp3', { eager: true, query: '?url', import: 'default' });
/** Where a song comes in, in seconds, past an opening too long to wait through. Its words keep the recording's own times. */
const SONG_STARTS: Record<string, number> = { 'forge-golem': 28.5, 'iron-bear': 6 };

export type MusicPlace = 'title' | 'battle' | 'boss';
export type MusicMood = 'shop' | 'fight' | 'last-play';
export interface MusicScene {
  place: MusicPlace;
  /** Which boss it is, for the song of its own. */
  boss?: string;
  mood: MusicMood;
}

export const hasMusic = Boolean(titleUrl) || battleUrls.length + Object.keys(songUrls).length > 0;

const songOf = ({ place, boss }: MusicScene) => (place === 'boss' && boss ? songUrls[`./assets/music/bosses/${boss}.mp3`] : undefined);

/** The tracks that suit a scene. Any of them may go on playing through it. */
function tracksFor(scene: MusicScene): string[] {
  const own = scene.place === 'title' ? titleUrl : songOf(scene);
  return own ? [own] : battleUrls;
}

/** Whose turn it is. A launch can begin with any of them. */
let turn = Math.floor(Math.random() * battleUrls.length);
const pick = (tracks: string[]) => tracks[tracks.length > 1 ? turn++ % tracks.length : 0];

interface Tone {
  cutoff: number;
  gain: number;
}

/** How bright and how loud a battle track is in each mood. */
const MOODS: Record<MusicMood, Tone> = {
  shop: { cutoff: 900, gain: 0.7 },
  fight: { cutoff: 6500, gain: 0.85 },
  'last-play': { cutoff: 20000, gain: 1.1 },
};
/** The title and the bosses' songs are heard as they were recorded. */
const AS_RECORDED: Tone = { cutoff: 20000, gain: 1 };
const LOUDNESS = 0.42;

/** How fast a track leaves (the time constant of its fade) and when the next begins, in seconds. */
const CHANGES = {
  /** A boss cuts the music short. */
  arrival: { fade: 0.22, wait: 0.9 },
  /** Its song dies away after it falls. */
  fall: { fade: 0.8, wait: 2.4 },
  /** Going to the title or coming from it. */
  move: { fade: 0.4, wait: 1.3 },
};
/** The next track begins over the last of the one before, in seconds, while that one only rings. */
const TAIL = 0.8;

interface Deck {
  url: string;
  /** The boss whose song this is. */
  boss?: string;
  audio: HTMLAudioElement;
  source: MediaElementAudioSourceNode;
  filter: BiquadFilterNode;
  gain: GainNode;
  /** Set until it begins. */
  waiting?: number;
  /** Set once it is fading out. It can still be called back. */
  leaving?: number;
  /** It has played to its end, and the next has begun. */
  ending: boolean;
}

let ctx: AudioContext | null = null;
let level: GainNode | null = null;
let decks: Deck[] = [];
let scene: MusicScene | null = null;
let volume = 0;
let onPlaying: (playing: boolean) => void = () => {};

/**
 * Joins the sound engine, once the player has done something that lets a page make a sound.
 * `playing` hears when there is music and when there is none.
 */
export function connectMusic(engine: AudioContext, output: AudioNode, playing: (playing: boolean) => void) {
  if (ctx || !hasMusic) return;
  ctx = engine;
  onPlaying = playing;
  level = ctx.createGain();
  level.gain.value = 0;
  level.connect(output);
  onAwayChange(settle);
  settle();
}

export function setMusicScene(next: MusicScene) {
  scene = next;
  settle();
}

/** 0 to 1. At 0 nothing plays, so a muted game downloads no music. */
export function setMusicVolume(next: number) {
  volume = next;
  settle();
}

/** Steps back for a moment, so a blow or an ending is heard. */
export function duckMusic(seconds: number) {
  if (!ctx || !level || volume <= 0) return;
  const now = ctx.currentTime;
  level.gain.cancelScheduledValues(now);
  level.gain.setTargetAtTime(volume * LOUDNESS * 0.35, now, 0.04);
  level.gain.setTargetAtTime(volume * LOUDNESS, now + seconds, 0.4);
}

/** How far into a boss's song the player has heard, in seconds, or null while it can't be heard. */
export function songTime(boss: string): number | null {
  const audio = decks.find((deck) => deck.boss === boss && !deck.leaving)?.audio;
  if (!ctx || !audio || audio.paused || volume <= 0 || ctx.state !== 'running') return null;
  return audio.currentTime - (ctx.outputLatency || 0);
}

const toneOf = (scene: MusicScene): Tone => (scene.place === 'title' || songOf(scene) ? AS_RECORDED : MOODS[scene.mood]);

function settle() {
  if (!ctx || !level) return;
  const now = ctx.currentTime;
  const quiet = volume <= 0 || isAway();
  level.gain.cancelScheduledValues(now);
  level.gain.setTargetAtTime(quiet ? 0 : volume * LOUDNESS, now, 0.1);
  if (quiet || !scene) {
    for (const deck of decks) {
      window.clearTimeout(deck.waiting);
      deck.waiting = undefined;
      deck.audio.pause();
    }
    onPlaying(false);
    return;
  }
  const tracks = tracksFor(scene);
  const tone = toneOf(scene);
  const live = decks.filter((deck) => !deck.leaving);
  const going = live.filter((deck) => !tracks.includes(deck.url));
  let current = live.find((deck) => tracks.includes(deck.url) && !deck.ending);
  if (!current) {
    // Turning straight back finds the track still fading, so it returns instead of starting over.
    current = decks.find((deck) => deck.leaving && tracks.includes(deck.url) && !deck.ending && !deck.audio.ended);
    if (current) {
      window.clearTimeout(current.leaving);
      current.leaving = undefined;
    }
  }
  const change = songOf(scene) ? CHANGES.arrival : going.some((deck) => deck.boss) ? CHANGES.fall : CHANGES.move;
  for (const deck of going) leave(deck, change.fade);
  if (current) {
    current.filter.frequency.cancelScheduledValues(now);
    current.filter.frequency.setTargetAtTime(tone.cutoff, now, 0.5);
    if (!current.waiting) {
      current.gain.gain.cancelScheduledValues(now);
      current.gain.gain.setTargetAtTime(tone.gain, now, 0.5);
    }
  } else {
    const next = pick(tracks);
    // With nothing to wait for, as when the game opens, it begins at once.
    if (next) start(next, decks.some((deck) => deck.leaving) ? change.wait : 0);
  }
  for (const deck of decks) if (!deck.leaving && !deck.waiting && deck.audio.paused && !deck.audio.ended) play(deck);
  onPlaying(tracks.length > 0);
}

/** Gets a track ready now, so it has loaded by the time it begins. */
function start(url: string, wait: number) {
  if (!ctx || !level || !scene) return;
  const boss = songOf(scene) === url ? scene.boss : undefined;
  const tone = toneOf(scene);
  const audio = new Audio(url);
  audio.preload = 'auto';
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = tone.cutoff;
  const gain = ctx.createGain();
  gain.gain.value = 0;
  const source = ctx.createMediaElementSource(audio);
  source.connect(filter).connect(gain).connect(level);
  const deck: Deck = { url, boss, audio, source, filter, gain, ending: false };
  decks.push(deck);

  const startAt = (boss && SONG_STARTS[boss]) || 0;
  if (boss) audio.loop = true;
  if (startAt) audio.addEventListener('loadedmetadata', () => { audio.currentTime = startAt; }, { once: true });
  // The others play out and hand over to the next, which may be the same one again.
  audio.addEventListener('timeupdate', () => {
    if (!deck.boss && Number.isFinite(audio.duration) && audio.duration - audio.currentTime <= TAIL) handOver(deck);
  });
  audio.addEventListener('ended', () => {
    handOver(deck);
    drop(deck);
  });
  audio.addEventListener('error', () => {
    if (!decks.includes(deck)) return;
    if (!deck.leaving) onPlaying(false);
    drop(deck);
  });
  if (wait) deck.waiting = window.setTimeout(() => { deck.waiting = undefined; play(deck); }, wait * 1000);
  else play(deck);
}

/** A track comes in at its full level, so its first note is the one that was recorded. One joined part way through eases in. */
function play(deck: Deck) {
  if (!ctx || !scene) return;
  const now = ctx.currentTime;
  deck.gain.gain.cancelScheduledValues(now);
  deck.gain.gain.setTargetAtTime(toneOf(scene).gain, now, deck.boss && SONG_STARTS[deck.boss] ? 0.15 : 0.01);
  deck.audio.play().catch((error: unknown) => {
    // A browser may want a touch first. The next one starts it.
    if (error instanceof DOMException && error.name === 'NotAllowedError') window.addEventListener('pointerup', settle, { once: true });
  });
}

function handOver(deck: Deck) {
  if (deck.leaving || deck.ending) return;
  deck.ending = true;
  settle();
}

function leave(deck: Deck, fade: number) {
  if (deck.leaving || !ctx) return;
  window.clearTimeout(deck.waiting);
  deck.waiting = undefined;
  // One that never began has nothing to fade.
  if (deck.audio.paused && !deck.ending) {
    drop(deck);
    return;
  }
  const now = ctx.currentTime;
  deck.gain.gain.cancelScheduledValues(now);
  deck.gain.gain.setTargetAtTime(0, now, fade);
  deck.leaving = window.setTimeout(() => drop(deck), fade * 6000);
}

function drop(deck: Deck) {
  if (!decks.includes(deck)) return;
  decks = decks.filter((d) => d !== deck);
  window.clearTimeout(deck.waiting);
  deck.waiting = undefined;
  window.clearTimeout(deck.leaving);
  deck.audio.pause();
  deck.audio.removeAttribute('src');
  deck.audio.load();
  deck.source.disconnect();
  deck.filter.disconnect();
  deck.gain.disconnect();
}
