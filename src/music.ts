/**
 * Music for the run: one track for each act, one for its bosses and one for the title, crossfaded as the run moves on.
 * The same track plays on through the shop, heard as if from the next room, and opens up fully for the last play.
 *
 * Tracks are optional. Put any of these in src/assets/music/ and the game picks them up on the next build:
 *   title.mp3, act-1.mp3, act-2.mp3, act-3.mp3, boss.mp3
 * A missing one falls back to the nearest that is there, and with none at all the table's own ambience plays alone.
 */

const trackUrls = import.meta.glob<string>('./assets/music/*.mp3', { eager: true, query: '?url', import: 'default' });

export type MusicPlace = 'title' | 'act-1' | 'act-2' | 'act-3' | 'boss';
export type MusicMood = 'shop' | 'fight' | 'last-play';
export interface MusicScene {
  place: MusicPlace;
  /** The act a boss belongs to, for when bosses have no track of their own. */
  act?: number;
  mood: MusicMood;
}

const urlOf = (place: string) => trackUrls[`./assets/music/${place}.mp3`];
export const hasMusic = Object.keys(trackUrls).length > 0;

function trackFor({ place, act = 1 }: MusicScene): string | undefined {
  if (place === 'title') return urlOf('title') ?? urlOf('act-1');
  const from = place === 'boss' ? Math.min(3, act) : Number(place.slice(4));
  const acts = [1, 2, 3].sort((a, b) => Math.abs(a - from) - Math.abs(b - from) || a - b);
  return (place === 'boss' && urlOf('boss')) || acts.map((n) => urlOf(`act-${n}`)).find(Boolean);
}

/** How bright and how loud each mood is. */
const MOODS: Record<MusicMood, { cutoff: number; gain: number }> = {
  shop: { cutoff: 900, gain: 0.7 },
  fight: { cutoff: 6500, gain: 0.85 },
  'last-play': { cutoff: 20000, gain: 1.1 },
};
const LOUDNESS = 0.42;
/** Seconds one track takes to give way to another, or to its own beginning. */
const CROSSFADE = 3;

interface Deck {
  url: string;
  audio: HTMLAudioElement;
  gain: GainNode;
  leaving: boolean;
}

let ctx: AudioContext | null = null;
let level: GainNode | null = null;
let mood: GainNode | null = null;
let filter: BiquadFilterNode | null = null;
let decks: Deck[] = [];
let scene: MusicScene | null = null;
let volume = 0;

/** Joins the sound engine, once the player has done something that lets a page make a sound. */
export function connectMusic(engine: AudioContext, output: AudioNode) {
  if (ctx || !hasMusic) return;
  ctx = engine;
  filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  mood = ctx.createGain();
  level = ctx.createGain();
  level.gain.value = 0;
  filter.connect(mood).connect(level).connect(output);
  document.addEventListener('visibilitychange', settle);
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

function settle() {
  if (!ctx || !level || !mood || !filter) return;
  const now = ctx.currentTime;
  const quiet = volume <= 0 || document.hidden;
  level.gain.cancelScheduledValues(now);
  level.gain.setTargetAtTime(quiet ? 0 : volume * LOUDNESS, now, 0.1);
  if (quiet || !scene) {
    for (const { audio } of decks) audio.pause();
    return;
  }
  const { cutoff, gain } = MOODS[scene.mood];
  filter.frequency.setTargetAtTime(cutoff, now, 0.5);
  mood.gain.setTargetAtTime(gain, now, 0.5);

  const url = trackFor(scene);
  for (const deck of decks) if (deck.url !== url) leave(deck);
  const playing = decks.filter((d) => !d.leaving);
  if (url && !playing.length) start(url);
  for (const { audio } of playing) if (audio.paused) audio.play().catch(() => {});
}

function start(url: string) {
  if (!ctx || !filter) return;
  const audio = new Audio(url);
  const gain = ctx.createGain();
  gain.gain.value = 0;
  gain.gain.setTargetAtTime(1, ctx.currentTime, CROSSFADE / 3);
  ctx.createMediaElementSource(audio).connect(gain).connect(filter);
  const deck: Deck = { url, audio, gain, leaving: false };
  decks.push(deck);
  // A track is laid over its own beginning as it ends, so it needs no loop point.
  audio.addEventListener('timeupdate', () => {
    if (deck.leaving || !(audio.duration - audio.currentTime < CROSSFADE)) return;
    leave(deck);
    start(url);
  });
  // One too short to overlap, or that ended in a hidden window.
  audio.addEventListener('ended', () => {
    if (deck.leaving) return;
    leave(deck);
    settle();
  });
  audio.addEventListener('error', () => { deck.leaving = true; drop(deck); });
  audio.play().catch(() => {});
}

function leave(deck: Deck) {
  if (deck.leaving || !ctx) return;
  deck.leaving = true;
  deck.gain.gain.cancelScheduledValues(ctx.currentTime);
  deck.gain.gain.setTargetAtTime(0, ctx.currentTime, CROSSFADE / 3);
  window.setTimeout(() => drop(deck), CROSSFADE * 1500);
}

function drop(deck: Deck) {
  deck.audio.pause();
  deck.audio.removeAttribute('src');
  deck.gain.disconnect();
  decks = decks.filter((d) => d !== deck);
}
