/**
 * Music for the run: one track for each act, one for its bosses and one for the title, crossfaded as the run moves on.
 * The same track plays on through the shop, heard as if from the next room, and opens up fully for the last play.
 *
 * Tracks are optional. Put any of these in src/assets/music/ and the game picks them up on the next build:
 *   title.mp3, act-1.mp3, act-2.mp3, act-3.mp3, boss.mp3
 * A missing one falls back to the nearest that is there, and with none at all the table's own ambience plays alone.
 *
 * A boss with a song of its own, in src/assets/music/bosses/<boss id>.mp3, is fought to that instead. A song is played
 * as it was recorded: nothing muffles it, and it comes round from its very end to its very beginning.
 */

import { isAway, onAwayChange } from './away';

const trackUrls = import.meta.glob<string>('./assets/music/*.mp3', { eager: true, query: '?url', import: 'default' });

const songUrls = import.meta.glob<string>('./assets/music/bosses/*.mp3', { eager: true, query: '?url', import: 'default' });
/** Where a song comes in, in seconds, past an opening too long to wait through. Its words keep the recording's own times. */
const SONG_STARTS: Record<string, number> = { 'forge-golem': 28.5, 'iron-bear': 6 };

export type MusicPlace = 'title' | 'act-1' | 'act-2' | 'act-3' | 'boss';
export type MusicMood = 'shop' | 'fight' | 'last-play';
export interface MusicScene {
  place: MusicPlace;
  /** The act a boss belongs to, for when bosses have no track of their own. */
  act?: number;
  /** Which boss it is, for the song of its own. */
  boss?: string;
  mood: MusicMood;
}

const urlOf = (place: string) => trackUrls[`./assets/music/${place}.mp3`];
const songOf = ({ place, boss }: MusicScene) => (place === 'boss' && boss ? songUrls[`./assets/music/bosses/${boss}.mp3`] : undefined);
export const hasMusic = Object.keys(trackUrls).length + Object.keys(songUrls).length > 0;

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
const SONG_MOOD = { cutoff: 20000, gain: 1 };
const LOUDNESS = 0.42;
/** Seconds one track takes to give way to another, or to its own beginning. */
const CROSSFADE = 3;

interface Deck {
  url: string;
  /** The boss whose song this is. */
  boss?: string;
  audio: HTMLAudioElement;
  source: MediaElementAudioSourceNode;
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
let onPlaying: (playing: boolean) => void = () => {};

/**
 * Joins the sound engine, once the player has done something that lets a page make a sound.
 * `playing` hears when there is music and when there is none.
 */
export function connectMusic(engine: AudioContext, output: AudioNode, playing: (playing: boolean) => void) {
  if (ctx || !hasMusic) return;
  ctx = engine;
  onPlaying = playing;
  filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  mood = ctx.createGain();
  level = ctx.createGain();
  level.gain.value = 0;
  filter.connect(mood).connect(level).connect(output);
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

function settle() {
  if (!ctx || !level || !mood || !filter) return;
  const now = ctx.currentTime;
  const quiet = volume <= 0 || isAway();
  level.gain.cancelScheduledValues(now);
  level.gain.setTargetAtTime(quiet ? 0 : volume * LOUDNESS, now, 0.1);
  if (quiet || !scene) {
    for (const { audio } of decks) audio.pause();
    onPlaying(false);
    return;
  }
  const song = songOf(scene);
  const { cutoff, gain } = song ? SONG_MOOD : MOODS[scene.mood];
  filter.frequency.setTargetAtTime(cutoff, now, 0.5);
  mood.gain.setTargetAtTime(gain, now, 0.5);

  const url = song ?? trackFor(scene);
  for (const deck of decks) if (deck.url !== url) leave(deck);
  const playing = decks.filter((d) => !d.leaving);
  if (url && !playing.length) start(url, song && scene.boss);
  for (const { audio } of playing) if (audio.paused) audio.play().catch(() => {});
  onPlaying(Boolean(url));
}

function start(url: string, boss?: string) {
  if (!ctx || !filter) return;
  const audio = new Audio(url);
  const gain = ctx.createGain();
  gain.gain.value = 0;
  gain.gain.setTargetAtTime(1, ctx.currentTime, CROSSFADE / 3);
  const source = ctx.createMediaElementSource(audio);
  source.connect(gain).connect(filter);
  const deck: Deck = { url, boss, audio, source, gain, leaving: false };
  decks.push(deck);
  if (boss) {
    audio.loop = true;
    const startAt = SONG_STARTS[boss] ?? 0;
    if (startAt > 0) {
      const seek = () => {
        if (deck.leaving) return;
        try { audio.currentTime = startAt; } catch { /* wait for metadata or play from start */ }
      };
      if (audio.readyState >= 1) seek();
      else audio.addEventListener('loadedmetadata', seek, { once: true });
    }
  }
  // A track is laid over its own beginning as it ends, so it needs no loop point.
  audio.addEventListener('timeupdate', () => {
    if (deck.boss || deck.leaving || !(audio.duration - audio.currentTime < CROSSFADE)) return;
    leave(deck);
    start(url);
  });
  // One too short to overlap, or that ended in a hidden window.
  audio.addEventListener('ended', () => {
    if (deck.leaving) return;
    leave(deck);
    settle();
  });
  audio.addEventListener('error', () => {
    if (!deck.leaving) onPlaying(false);
    deck.leaving = true;
    drop(deck);
  });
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
  deck.audio.load();
  deck.source.disconnect();
  deck.gain.disconnect();
  decks = decks.filter((d) => d !== deck);
}
