/**
 * Tactile card-table audio. Uses real sound effects from src/assets/sfx/ when
 * present, with acoustic Web Audio fallbacks for sounds not in the library or
 * while buffers are still decoding, plus a subtle candlelit-study ambience bed.
 *
 * Follows Docs/InteractionDesign.md: sound confirms actions and scoring beats
 * without spoiling outcomes before commitment.
 */

import { isAway, onAwayChange } from './away';
import { cardContacts } from './cardAudio';
import { installed } from './device';
import type { ReagentEffect } from './game/reagents';
import type { CardStep, ElementType, EventId, FinishId, RelicTriggerLog, ThreatId, TraitId } from './game/types';
import { connectMusic, duckMusic, setMusicVolume } from './music';

const sfxUrls = import.meta.glob<string>('./assets/sfx/*.mp3', {
  eager: true,
  query: '?url',
  import: 'default',
});

const samples = [
  'card-draw', 'card-fan', 'card-ripple', 'flick', 'snap', 'page-turn', 'book-shut',
  'bell', 'gleam', 'rush', 'buff', 'fire', 'freeze', 'leaves', 'whet',
  'impact', 'block', 'thud', 'boom', 'topple', 'coin-drop', 'coins-jingle', 'coins-pour',
  'dice', 'felt', 'tear', 'sweep',
  'goods', 'glass', 'cork', 'drop', 'pour', 'crate', 'latch', 'knock', 'peg',
] as const;
type SfxKey = typeof samples[number];

export interface AudioSettings {
  muted: boolean;
  /** 0–100 */
  master: number;
  /** 0–100 */
  sfx: number;
  /** 0–100 */
  ambience: number;
  /** 0–100 */
  music: number;
}

const urlFor = (key: SfxKey): string | undefined => sfxUrls[`./assets/sfx/${key}.mp3`];

let ctx: AudioContext | null = null;
let masterGain: GainNode | null = null;
let sfxBus: GainNode | null = null;
let ambienceGain: GainNode | null = null;
let ambienceRunning = false;
/** The ambience's two held notes. They give way to music, which has its own key, and leave only the room itself. */
let droneGain: GainNode | null = null;
let musicPlaying = false;

let muted = false;
let masterLevel = 0.72;
let sfxLevel = 1.0;
let ambienceLevel = 0.75;

const bufferCache = new Map<SfxKey, AudioBuffer>();
const loading = new Map<SfxKey, Promise<AudioBuffer | null>>();

export function setAudioSettings(next: AudioSettings) {
  muted = next.muted;
  masterLevel = Math.max(0, Math.min(1, next.master / 100));
  sfxLevel = Math.max(0, Math.min(1, next.sfx / 100));
  ambienceLevel = Math.max(0, Math.min(1, next.ambience / 100));
  setMusicVolume(muted || masterLevel <= 0 ? 0 : Math.max(0, Math.min(1, next.music / 100)));
  syncGains();
}

function syncGains() {
  if (!ctx || !masterGain || !ambienceGain || !sfxBus) return;
  const now = ctx.currentTime;
  const targetMaster = muted ? 0 : masterLevel;
  masterGain.gain.cancelScheduledValues(now);
  masterGain.gain.setTargetAtTime(targetMaster, now, 0.04);

  sfxBus.gain.cancelScheduledValues(now);
  sfxBus.gain.setTargetAtTime(sfxLevel, now, 0.04);

  const targetAmbience = targetMaster > 0 ? ambienceLevel * 0.28 : 0;
  ambienceGain.gain.cancelScheduledValues(now);
  ambienceGain.gain.setTargetAtTime(targetAmbience, now, 0.25);

  if (!touched) return;
  if (targetMaster > 0 && ctx.state !== 'running' && !isAway()) {
    ctx.resume().catch(() => {});
  }

  if (ambienceLevel > 0 && targetMaster > 0 && !ambienceRunning) {
    startAmbience(ctx);
  }
}

/** Whether anything has asked for a sound yet. Until then the engine waits in silence. */
let touched = false;

/** Starting the audio engine takes long enough to drop frames, so do it before the first press needs it. */
export function warmAudio() {
  if (ctx || !createGraph()) return;
  ctx!.suspend().catch(() => {});
  warmBuffers(ctx!);
  warmRoomTone(ctx!);
  // An app may make a sound before it is touched, so its title has music from the start. A website has to wait for a press.
  if (installed) ensureGraph();
}

function createGraph(): AudioContext | null {
  if (muted || masterLevel <= 0 || typeof window === 'undefined') return null;
  if (!ctx) {
    const AudioCtx =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    try {
      ctx = new AudioCtx();
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -14;
      compressor.knee.value = 18;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.005;
      compressor.release.value = 0.15;

      masterGain = ctx.createGain();
      masterGain.gain.value = masterLevel;

      sfxBus = ctx.createGain();
      sfxBus.gain.value = sfxLevel;

      ambienceGain = ctx.createGain();
      ambienceGain.gain.value = 0;

      sfxBus.connect(compressor);
      ambienceGain.connect(compressor);
      compressor.connect(masterGain);
      masterGain.connect(ctx.destination);
      onAwayChange(() => {
        if (isAway()) ctx?.suspend().catch(() => {});
        else if (touched && !muted && masterLevel > 0) ctx?.resume().catch(() => {});
      });
    } catch {
      return null;
    }
  }
  return ctx;
}

let musicConnected = false;

function ensureGraph(): AudioContext | null {
  // A count goes on by the clock while the player is away. A sound for it would start the engine again.
  if (isAway()) return null;
  const ctx = createGraph();
  if (!ctx) return null;
  touched = true;
  // A call or Siri leaves an iPhone's engine interrupted, not suspended.
  if (ctx.state !== 'running') {
    ctx.resume().catch(() => {});
  }
  if (masterGain && !musicConnected) {
    musicConnected = true;
    connectMusic(ctx, masterGain, (playing) => {
      musicPlaying = playing;
      droneGain?.gain.setTargetAtTime(playing ? 0 : 1, ctx.currentTime, 0.8);
    });
  }
  if (ambienceLevel > 0 && !ambienceRunning) {
    startAmbience(ctx);
  }
  return ctx;
}

/** The room's own sound: three seconds of soft brown noise, made a little at a time before the first press needs it. */
let roomTone: { buffer: AudioBuffer; made: number; last: number } | null = null;

function makeRoomTone(audioCtx: AudioContext, samples = Infinity) {
  roomTone ??= { buffer: audioCtx.createBuffer(1, audioCtx.sampleRate * 3, audioCtx.sampleRate), made: 0, last: 0 };
  const { buffer, made } = roomTone;
  const data = buffer.getChannelData(0);
  const end = Math.min(data.length, made + samples);
  let { last } = roomTone;
  for (let i = made; i < end; i++) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.025 * white) / 1.025;
    data[i] = last * 2.2;
  }
  roomTone.made = end;
  roomTone.last = last;
  return buffer;
}

function warmRoomTone(audioCtx: AudioContext) {
  const idle = (next: () => void) => {
    if ('requestIdleCallback' in window) window.requestIdleCallback(next);
    else setTimeout(next, 60);
  };
  const more = () => {
    if (ambienceRunning) return;
    const { length } = makeRoomTone(audioCtx, 8000);
    if (roomTone!.made < length) idle(more);
  };
  idle(more);
}

/**
 * Quiet, warm study-table ambience: soft low-passed room warmth + slow-breathing
 * D-minor harmonic drone. Starts on first user interaction and ducks gently on impact.
 */
function startAmbience(audioCtx: AudioContext) {
  if (ambienceRunning || !ambienceGain) return;
  ambienceRunning = true;

  // 1. Warm hearth/study room tone (3s looping filtered brown-ish noise)
  const noise = audioCtx.createBufferSource();
  noise.buffer = makeRoomTone(audioCtx);
  noise.loop = true;

  const lp = audioCtx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 210;

  const noiseGain = audioCtx.createGain();
  noiseGain.gain.value = 0.16;
  noise.connect(lp);
  lp.connect(noiseGain);
  noiseGain.connect(ambienceGain);
  noise.start();

  // 2. Subtle breathing open-fifth harmonic bed (D3 + A3)
  const freqs = [146.83, 220.0];
  droneGain = audioCtx.createGain();
  droneGain.gain.value = musicPlaying ? 0 : 1;
  droneGain.connect(ambienceGain);
  freqs.forEach((f, idx) => {
    const osc = audioCtx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = f;

    const padGain = audioCtx.createGain();
    padGain.gain.value = idx === 0 ? 0.055 : 0.032;

    const lfo = audioCtx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = idx === 0 ? 0.07 : 0.11;
    const lfoDepth = audioCtx.createGain();
    lfoDepth.gain.value = idx === 0 ? 0.022 : 0.015;
    lfo.connect(lfoDepth);
    lfoDepth.connect(padGain.gain);

    osc.connect(padGain);
    padGain.connect(droneGain!);
    osc.start();
    lfo.start();
  });

  const now = audioCtx.currentTime;
  ambienceGain.gain.setValueAtTime(0, now);
  ambienceGain.gain.setTargetAtTime(!muted && masterLevel > 0 ? ambienceLevel * 0.28 : 0, now, 0.8);
}

/** Briefly ducks the ambient bed on dramatic hits or endings so SFX land cleanly. */
function duckAmbience(seconds = 0.6) {
  duckMusic(seconds);
  if (!ctx || !ambienceGain || muted || masterLevel <= 0 || ambienceLevel <= 0) return;
  const now = ctx.currentTime;
  const base = ambienceLevel * 0.28;
  ambienceGain.gain.cancelScheduledValues(now);
  ambienceGain.gain.setTargetAtTime(base * 0.25, now, 0.04);
  ambienceGain.gain.setTargetAtTime(base, now + seconds, 0.35);
}

function loadBuffer(key: SfxKey, audioCtx: AudioContext): Promise<AudioBuffer | null> {
  const cached = bufferCache.get(key);
  if (cached) return Promise.resolve(cached);
  const inflight = loading.get(key);
  if (inflight) return inflight;
  const url = urlFor(key);
  if (!url) return Promise.resolve(null);
  const promise = fetch(url)
    .then((res) => (res.ok ? res.arrayBuffer() : null))
    .then((data) => (data ? audioCtx.decodeAudioData(data) : null))
    .then((buf) => {
      if (buf) bufferCache.set(key, buf);
      else loading.delete(key);
      return buf;
    })
    .catch(() => {
      loading.delete(key);
      return null;
    });
  loading.set(key, promise);
  return promise;
}

let preloaded = false;
/** Loads every sample once, so none is late the first time it is heard. */
function warmBuffers(audioCtx: AudioContext) {
  if (preloaded) return;
  preloaded = true;
  for (const key of samples) void loadBuffer(key, audioCtx);
}

interface PlayOpts {
  gain?: number;
  rate?: number;
  maxDuration?: number;
  offset?: number;
  delay?: number;
  count?: boolean;
}

// A hurried count can fit several steps in the decay of one glass strike.
// Release the old voice on the next pulse, leaving its attack intact.
let ringing: GainNode[] = [];
function nextPulse() {
  if (!ctx) return;
  const now = ctx.currentTime;
  for (const voice of ringing) {
    if (voice.gain.cancelAndHoldAtTime) voice.gain.cancelAndHoldAtTime(now);
    else voice.gain.cancelScheduledValues(now);
    voice.gain.setTargetAtTime(0, now, 0.018);
  }
  ringing = [];
}

function playSample(key: SfxKey, opts: PlayOpts = {}): boolean {
  const audioCtx = ensureGraph();
  if (!audioCtx || !sfxBus) return false;
  warmBuffers(audioCtx);
  const buf = bufferCache.get(key);
  if (!buf) {
    void loadBuffer(key, audioCtx);
    return false;
  }
  const source = audioCtx.createBufferSource();
  source.buffer = buf;
  source.playbackRate.value = opts.rate ?? 1;

  const gainNode = audioCtx.createGain();
  const vol = opts.gain ?? 0.45;
  const now = audioCtx.currentTime + (opts.delay ?? 0);
  const offset = opts.offset ?? 0;
  const duration = Math.min(opts.maxDuration ?? Infinity, (buf.duration - offset) / source.playbackRate.value);
  if (duration < 0.005) return false;
  const end = now + duration;
  gainNode.gain.setValueAtTime(0, now);
  gainNode.gain.linearRampToValueAtTime(vol, now + 0.002);
  gainNode.gain.setValueAtTime(vol, end - Math.min(0.06, duration * 0.32));
  gainNode.gain.linearRampToValueAtTime(0, end);
  if (opts.count) ringing.push(gainNode);
  source.connect(gainNode);
  gainNode.connect(sfxBus);
  source.start(now, offset);
  source.stop(end);
  return true;
}

/* ---- Lightweight Web Audio fallbacks & specialized foley ---- */

function synthTone(freq: number, duration: number, type: OscillatorType, gain = 0.12, endFreq?: number) {
  const audioCtx = ensureGraph();
  if (!audioCtx || !sfxBus) return;
  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const g = audioCtx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
  g.gain.setValueAtTime(0.0001, now);
  g.gain.linearRampToValueAtTime(gain, now + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(g);
  g.connect(sfxBus);
  osc.start(now);
  osc.stop(now + duration + 0.01);
}

let whiteNoiseBuffer: AudioBuffer | null = null;

function getWhiteNoise(audioCtx: AudioContext): AudioBuffer {
  if (!whiteNoiseBuffer || whiteNoiseBuffer.sampleRate !== audioCtx.sampleRate) {
    const sampleCount = audioCtx.sampleRate;
    const buffer = audioCtx.createBuffer(1, sampleCount, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) data[i] = Math.random() * 2 - 1;
    whiteNoiseBuffer = buffer;
  }
  return whiteNoiseBuffer;
}

function synthNoise(duration: number, filterFreq: number, gain = 0.14, q = 1.2) {
  const audioCtx = ensureGraph();
  if (!audioCtx || !sfxBus) return;
  const src = audioCtx.createBufferSource();
  src.buffer = getWhiteNoise(audioCtx);
  src.loop = true;
  const filter = audioCtx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = filterFreq;
  filter.Q.value = q;

  const now = audioCtx.currentTime;
  const g = audioCtx.createGain();
  g.gain.setValueAtTime(gain, now);
  g.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  src.connect(filter);
  filter.connect(g);
  g.connect(sfxBus);
  src.start(now);
  src.stop(now + duration + 0.01);
}

/* ---- Semantic game events ---- */

// The glass is around A5 at native speed. Keep even long Echo chains in a comfortable register.
const steps = [1, 1.122, 1.26, 1.498, 1.682, 2, 2.245, 2.52, 2.997];
const rise = (index: number) => steps[Math.min(index, steps.length - 1)] ?? 1;
const vary = (rate: number) => rate * (0.965 + Math.random() * 0.07);

function ring(rate: number, gain: number, duration = 0.38) {
  if (!playSample('bell', { rate, gain, maxDuration: duration, count: true })) {
    synthTone(870 * rate, 0.19, 'sine', gain * 0.33);
  }
}

function elementSound(element: ElementType, strong: boolean) {
  const key = { fire: 'fire', frost: 'freeze', nature: 'leaves', arcane: 'gleam' } as const;
  const level = { fire: 0.18, frost: 0.2, nature: 0.32, arcane: 0.25 };
  const rate = strong ? 1.22 : 0.82;
  if (!playSample(key[element], { rate, gain: level[element], maxDuration: 0.44 })) {
    synthNoise(0.22, strong ? 1750 : 550, 0.09);
  }
}

/** How far apart cards thrown away leave the hand, at normal speed. Matches cards.css. */
export const DISCARD_STEP_MS = 36;

const contact = cardContacts();
let sheetTimer = 0;
let sheetOpenedAt = -Infinity;

export const sfx = {
  /** `count` is how many are chosen by then. Each one picked up is a little brighter than the last. */
  cardSelect(selected: boolean, count = 1) {
    if (!contact(selected ? 'lift' : 'lower', createGraph()?.currentTime)) return;
    if (!selected) playSample('felt', { gain: 0.16, rate: vary(0.9) });
    if (!playSample('card-draw', { gain: selected ? 0.18 : 0.12, rate: selected ? vary(1.02) * (1 + Math.min(count, 5) * 0.075) : vary(0.84), offset: selected ? 0.11 : 0.127 })) {
      synthNoise(0.05, selected ? 1600 : 1100, 0.07, 2);
    }
  },

  /** The cards chosen make a better hand. A rarer one rings more notes of the same chord. */
  handFound(weight: number) {
    const chord = [0.5, 0.63, 0.75, 1, 1.26];
    const notes = 2 + Math.round(weight * 3);
    chord.slice(0, notes).forEach((rate, i) => playSample('bell', { rate, gain: 0.05 + weight * 0.05, delay: 0.03 + i * 0.04, maxDuration: 0.5 }));
    if (weight > 0.5) playSample('gleam', { rate: 1.3, gain: 0.05 + weight * 0.06, delay: 0.1, maxDuration: 0.45 });
  },

  /** One card set down on the felt. */
  cardLaid(order = 0) {
    playSample('felt', { gain: 0.2, rate: vary(1 + order * 0.045) });
    playSample('flick', { gain: 0.11, rate: vary(0.86 + order * 0.05) });
  },

  /** Cards thrown away, one after another. */
  discard(count = 1, speedScale = 1) {
    if (!playSample('page-turn', { offset: 0.32, gain: 0.2, rate: vary(1.42), maxDuration: 0.29 })) synthNoise(0.16, 950);
    for (let i = 0; i < count; i++) {
      playSample('flick', { gain: 0.2, rate: vary(1.3 - i * 0.05), delay: (0.07 + i * DISCARD_STEP_MS / 1000) * speedScale });
    }
  },

  shelfDeal() {
    playSample('card-ripple', { gain: 0.13, rate: 1.24, maxDuration: 0.36 });
  },

  /** Cards drawn one by one. Each is heard as it is tossed, and lighter as it comes down. Matches dealIn. */
  refill(count = 1, speedScale = 1) {
    for (let i = 0; i < Math.max(1, count); i++) {
      const at = i * 0.052 * speedScale;
      playSample('flick', { gain: i ? 0.16 : 0.25, rate: vary(1.1 + i * 0.05), delay: at });
      if (count) playSample('felt', { gain: 0.15, rate: vary(1 + i * 0.05), delay: at + 0.47 * speedScale });
    }
  },

  cardDeal(this: void) {
    if (!playSample('card-fan', { gain: 0.26, rate: 0.96 + Math.random() * 0.08, maxDuration: 0.45 })) {
      synthNoise(0.14, 1400, 0.09, 1.4);
    }
  },

  /** Commit the played cards, then gather the remaining stacks. */
  cardBookendFold(unplayedCount: number, speedScale = 1) {
    if (!playSample('snap', { gain: 0.42, rate: vary(1.1) })) synthNoise(0.09, 1450);
    playSample('felt', { gain: 0.29, rate: vary(0.8) });
    const taps = Math.min(2, Math.ceil(unplayedCount / 3));
    for (let i = 0; i < taps; i++) {
      playSample('flick', { gain: 0.24, rate: vary(0.92 + i * 0.2), delay: (i + 1) * 0.052 * speedScale });
    }
  },

  /** Smooth unfold & center-out face-up ripple after the played cards sweep away. */
  cardBookendUnfold(speedScale = 1) {
    const rate = speedScale < 1 ? 1.28 : 1.02;
    if (!playSample('card-ripple', { gain: 0.25, rate, maxDuration: 0.58 })) {
      synthNoise(0.18, 1650, 0.09, 1.4);
    }
  },

  cardScore(index: number, step: CardStep, echo: boolean) {
    nextPulse();
    if (!step.held && !step.power && !step.addMult && step.xMult === 1 && !step.gold && !step.crystal) {
      sfx.refuse();
      return;
    }
    const rate = 0.5 * rise(index);
    ring(step.held ? rate * 0.75 : rate, 0.34);
    if (!step.held) playSample('felt', { gain: 0.11, rate: vary(0.94 + Math.min(index, 8) * 0.055) });
    if (echo) playSample('latch', { gain: 0.24, rate: 1.18 });
    switch (step.treatment) {
      case 'talisman':
        if (step.held) ring(rate, 0.2);
        break;
      case 'fossil':
        playSample('knock', { gain: 0.27, rate: 0.56 });
        break;
      case 'chimera':
        playSample('gleam', { gain: 0.17, rate: 1.6, maxDuration: 0.26, count: true });
        break;
      case 'etched':
        playSample('whet', { gain: 0.2, rate: 1.55, offset: 0.1, maxDuration: 0.23 });
        break;
      case 'runed':
        playSample('fire', { gain: 0.13, rate: 1.45, maxDuration: 0.24 });
        break;
      case 'gilded':
        if (step.gold) sfx.coin();
        break;
      case 'crystal':
        if (step.crystal === 'crack') playSample('freeze', { gain: 0.2, rate: 1.55, maxDuration: 0.12 });
        if (step.crystal === 'shatter') playSample('freeze', { gain: 0.3, rate: 1.12, maxDuration: 0.38 });
        break;
    }
  },

  curioFlare(index: number, kind: RelicTriggerLog['kind'] = 'mult', times = 1.5) {
    nextPulse();
    const rate = rise(index) * 0.5;
    ring(rate, 0.34, 0.5);
    if (kind === 'power') {
      playSample('peg', { gain: 0.15, rate: vary(0.92) });
    } else {
      ring(rate * 0.75, 0.24);
      if (kind === 'xmult') {
        playSample('gleam', { gain: 0.16, rate: 1.18, maxDuration: 0.4, count: true });
        // A larger multiplier lands lower and harder.
        const heft = Math.min(1, Math.max(0, times - 1) / 3);
        playSample('thud', { gain: 0.18 + heft * 0.16, rate: 1.2 - heft * 0.3 });
      }
    }
  },

  elementalBoost(mult: number, element: ElementType) {
    nextPulse();
    elementSound(element, mult > 1);
    if (mult > 1) ring(1.125, 0.27);
    else synthTone(200, 0.25, 'sine', 0.12, 92);
  },

  /** A multiplier drives into the climbing total, and a tone rises with the figures. A resisted one falls. */
  scoreHit(index: number, ms: number, reach: number, falls = false) {
    nextPulse();
    playSample('peg', { gain: 0.14 + index * 0.025, rate: falls ? 0.66 : 0.78 + index * 0.14 });
    const rate = index === 0 ? 0.375 : 0.5;
    const endRate = rate * (falls ? 0.75 : 1.5);
    const duration = ms / 1000;
    ring(rate, 0.26, duration);
    // A quieter second contact inside the climb, close enough to fuse at Turbo.
    playSample('bell', {
      rate: endRate, gain: 0.13 + reach * 0.1, delay: duration * 0.28, maxDuration: duration * 0.72, count: true,
    });
  },

  /** An enormous total bursts before it leaves. */
  surge() {
    playSample('boom', { gain: 0.18, rate: 0.82, maxDuration: 0.7 });
    playSample('gleam', { gain: 0.22, rate: 0.9, maxDuration: 0.6, count: true });
  },

  strike() {
    playSample('sweep', { gain: 0.24, rate: 1.65, maxDuration: 0.18, count: true });
  },

  enemyHit(opts: { weight: number; lethal?: boolean; armored?: boolean; weakness?: boolean; resisted?: boolean; broke?: boolean; over?: number }) {
    nextPulse();
    // Weight is the share of the opponent's full health. The ear hears small hits best told apart.
    const heft = opts.lethal ? 1 : Math.sqrt(Math.min(1, opts.weight));
    duckAmbience(opts.lethal ? 1.6 : 0.3 + heft * 0.5);
    if (opts.armored || (opts.resisted && !opts.broke)) {
      if (!playSample('block', { gain: 0.3 + heft * 0.16, rate: 1.06 - heft * 0.16, maxDuration: 0.45 })) {
        synthTone(160, 0.18, 'square', 0.12, 90);
      }
      if (!opts.lethal) return;
    }
    const rate = (opts.weakness ? 1.18 : 1.08) - heft * 0.2 + Math.random() * 0.03;
    if (!playSample('impact', { gain: 0.26 + heft * 0.24, rate, maxDuration: 0.55 })) {
      synthTone(150, 0.22, 'sawtooth', 0.14, 55);
      synthNoise(0.14, 700, 0.16, 1);
    }
    // Give even a light hit some body under the crack.
    playSample('thud', { gain: 0.08 + heft * 0.25, rate: 1.25 - heft * 0.4 });
    if (opts.lethal) playSample('boom', { gain: 0.27 + (opts.over ?? 0) * 0.1, rate: 1 - (opts.over ?? 0) * 0.18 });
    // A stage gives way: something cracks, a step short of the end.
    if (opts.broke) {
      playSample('freeze', { gain: 0.3, rate: 0.8, maxDuration: 0.5 });
      playSample('boom', { gain: 0.2, rate: 1.3 });
    }
  },

  /** The opponent does what it said it would. */
  enemyDeed(deed: ThreatId) {
    switch (deed) {
      case 'steal': playSample('coins-jingle', { gain: 0.27, rate: 0.74 }); break;
      case 'snatch': playSample('snap', { gain: 0.46, rate: 0.76 }); break;
      case 'sap': playSample('page-turn', { offset: 0.39, gain: 0.22, rate: 0.86 }); break;
      case 'petrify': playSample('freeze', { gain: 0.3, rate: 0.6, maxDuration: 0.6 }); break;
      case 'root':
        playSample('leaves', { gain: 0.34, rate: 0.81 });
        playSample('knock', { gain: 0.18, rate: 0.62, delay: 0.24 });
        break;
      case 'heat':
        playSample('whet', { gain: 0.18, offset: 0.1, rate: 0.82, maxDuration: 0.35 });
        playSample('fire', { gain: 0.21, rate: 1.15, maxDuration: 0.55 });
        break;
      case 'thirst': playSample('pour', { gain: 0.22, rate: 0.7 }); break;
      case 'freeze': playSample('freeze', { gain: 0.3, rate: 0.85, maxDuration: 0.5 }); break;
      case 'maul': playSample('tear', { gain: 0.29, rate: 0.88 }); break;
      case 'purify': playSample('glass', { gain: 0.2, rate: 1.3 }); break;
      case 'hush': playSample('rush', { gain: 0.15, rate: 0.8 }); break;
      case 'hook':
        playSample('snap', { gain: 0.32, rate: 0.7 });
        playSample('coins-jingle', { gain: 0.14, rate: 0.5, delay: 0.08 });
        break;
      case 'smother': playSample('rush', { gain: 0.15, rate: 0.6 }); break;
      case 'ignite': playSample('fire', { gain: 0.24, rate: 1.05, maxDuration: 0.6 }); break;
      case 'cage': playSample('block', { gain: 0.32, rate: 0.62 }); break;
      case 'web': playSample('sweep', { gain: 0.16, rate: 1.4 }); break;
      case 'ice': playSample('freeze', { gain: 0.3, rate: 0.85, maxDuration: 0.6 }); break;
      case 'camouflage': playSample('sweep', { gain: 0.16, rate: 0.7 }); break;
      case 'duel': playSample('tear', { gain: 0.26, rate: 1.5 }); break;
      case 'tangle': playSample('rush', { gain: 0.16, rate: 1.1 }); break;
      case 'cocoon': playSample('sweep', { gain: 0.18, rate: 1.7 }); break;
      case 'gale': playSample('rush', { gain: 0.26, rate: 0.8 }); break;
      case 'spores': playSample('leaves', { gain: 0.26, rate: 1.25 }); break;
      case 'spear':
        playSample('sweep', { gain: 0.2, rate: 1.5 });
        playSample('snap', { gain: 0.4, rate: 1.1, delay: 0.08 });
        break;
      case 'regrow': playSample('leaves', { gain: 0.3, rate: 0.7 }); return;
      case 'smolder': playSample('fire', { gain: 0.22, rate: 0.9, maxDuration: 0.6 }); break;
      case 'gulp': playSample('drop', { gain: 0.34, rate: 0.55 }); break;
      case 'gnaw': playSample('tear', { gain: 0.18, rate: 1.7 }); break;
      case 'bite': playSample('tear', { gain: 0.26, rate: 1.1 }); break;
      case 'creep': playSample('block', { gain: 0.36, rate: 0.5 }); break;
      case 'wed': playSample('tear', { gain: 0.2, rate: 1.2 }); break;
      case 'snuff': playSample('sweep', { gain: 0.18, rate: 1.2 }); break;
      case 'rise': playSample('topple', { gain: 0.34, rate: 0.7 }); break;
      case 'hunt':
        playSample('sweep', { gain: 0.22, rate: 0.9 });
        playSample('snap', { gain: 0.26, rate: 0.8, delay: 0.1 });
        break;
      case 'ferry': playSample('pour', { gain: 0.24, rate: 0.55, maxDuration: 0.8 }); break;
      case 'moor': playSample('pour', { gain: 0.2, rate: 0.75, maxDuration: 0.6 }); return;
      case 'saw':
        playSample('whet', { gain: 0.24, rate: 0.55, maxDuration: 0.4 });
        playSample('whet', { gain: 0.24, rate: 0.62, delay: 0.42, maxDuration: 0.4 });
        break;
      case 'aim':
        playSample('snap', { gain: 0.44, rate: 0.9 });
        playSample('thud', { gain: 0.26, rate: 1.3, delay: 0.1 });
        break;
      case 'fetch': playSample('leaves', { gain: 0.24, rate: 1.4 }); break;
      case 'stoke': playSample('fire', { gain: 0.3, rate: 0.85, maxDuration: 0.7 }); break;
      case 'net':
        playSample('sweep', { gain: 0.24, rate: 0.7 });
        playSample('pour', { gain: 0.1, rate: 0.9, delay: 0.1, maxDuration: 0.5 });
        break;
      case 'lock': playSample('latch', { gain: 0.34, rate: 0.7 }); break;
      case 'call': playSample('bell', { gain: 0.24, rate: 0.7 }); break;
      case 'tithe': playSample('coins-jingle', { gain: 0.24, rate: 0.9 }); return;
      case 'accuse': playSample('fire', { gain: 0.24, rate: 0.95, maxDuration: 0.6 }); break;
      case 'stain':
        playSample('gleam', { gain: 0.24, rate: 0.7 });
        playSample('sweep', { gain: 0.12, rate: 0.7 });
        return;
      case 'lend': playSample('latch', { gain: 0.3, rate: 0.8 }); break;
      case 'burrow':
        playSample('pour', { gain: 0.2, rate: 0.6, maxDuration: 0.7 });
        playSample('topple', { gain: 0.24, rate: 0.7, delay: 0.1 });
        break;
      case 'offer': playSample('topple', { gain: 0.3, rate: 0.8, delay: 0.5 }); break;
      case 'sting':
        playSample('snap', { gain: 0.3, rate: 1.4 });
        playSample('glass', { gain: 0.16, rate: 1.4, delay: 0.1, maxDuration: 0.4 });
        break;
      case 'blades':
        playSample('whet', { gain: 0.24, rate: 1.3, maxDuration: 0.3 });
        playSample('sweep', { gain: 0.22, rate: 1.5, delay: 0.4 });
        break;
      case 'gaze': playSample('sweep', { gain: 0.16, rate: 0.6 }); return;
      case 'bloom': playSample('leaves', { gain: 0.24, rate: 0.9 }); return;
      case 'crumble': playSample('topple', { gain: 0.34, rate: 0.95 }); break;
      case 'brand': playSample('fire', { gain: 0.26, rate: 1.4, maxDuration: 0.4 }); break;
    }
    synthTone(150, 0.3, 'sine', 0.13, 65);
  },

  /** A boss's trait, on top of whatever else it did. */
  bossTrait(trait: TraitId | undefined) {
    if (trait === 'embrace') playSample('gleam', { gain: 0.24, rate: 0.62 });
    else if (trait === 'snowfall') playSample('freeze', { gain: 0.18, rate: 1.4, maxDuration: 0.5 });
    else if (trait === 'rockslide') playSample('topple', { gain: 0.38, rate: 0.62 });
  },

  /** What it had done comes undone: ice cracks, chains and threads give. */
  undone(deed: ThreatId) {
    if (deed === 'spores' || deed === 'regrow') playSample('fire', { gain: 0.26, rate: 1.1, maxDuration: 0.6 });
    else if (deed === 'gulp') playSample('drop', { gain: 0.36, rate: 0.9 });
    else if (deed === 'stoke') playSample('rush', { gain: 0.3, rate: 1.5 });
    else if (deed === 'lock') {
      playSample('latch', { gain: 0.36, rate: 1.1 });
      playSample('drop', { gain: 0.24, rate: 0.7, delay: 0.2 });
    }
    else if (deed === 'call') {
      playSample('bell', { gain: 0.24, rate: 1.1 });
      playSample('bell', { gain: 0.18, rate: 1.4, delay: 0.16 });
    }
    else if (deed === 'maul') playSample('tear', { gain: 0.24, rate: 0.7 });
    else if (deed === 'offer') playSample('bell', { gain: 0.2, rate: 0.6 });
    else if (deed === 'blades') playSample('drop', { gain: 0.34, rate: 1.3 });
    else if (deed === 'ignite' || deed === 'accuse') playSample('drop', { gain: 0.28, rate: 0.8 });
    else if (deed === 'duel') playSample('block', { gain: 0.24, rate: 1.4 });
    else playSample(deed === 'web' ? 'tear' : 'freeze', { gain: 0.24, rate: 1.2, maxDuration: 0.4 });
  },

  /** A beaten opponent breaks apart, and its pieces ring as they fall. A boss is heavier, and takes longer to come down. */
  shatter(boss: boolean) {
    if (!playSample('boom', { gain: boss ? 0.34 : 0.2, rate: boss ? 0.85 : 1.2, maxDuration: 0.7 })) synthTone(boss ? 80 : 110, 0.2, 'triangle', 0.1, 45);
    playSample('topple', { gain: boss ? 0.34 : 0.2, rate: boss ? 0.8 : 1.1 });
    for (let i = 0; i < (boss ? 6 : 4); i++) {
      playSample('glass', { gain: 0.15 - i * 0.016, rate: vary(1.15 + (i % 3) * 0.28), delay: 0.01 + i * (boss ? 0.11 : 0.06), maxDuration: 0.4 });
    }
  },

  /** The opponent steps forward as the hand opens again. */
  approach(lastPlay: boolean) {
    playSample('sweep', { gain: lastPlay ? 0.12 : 0.065, rate: lastPlay ? 0.62 : 0.81 });
  },

  /** A boss drops into its place at the table. */
  bossArrive() {
    duckAmbience(1.2);
    playSample('boom', { gain: 0.17, rate: 1.25 });
    if (!playSample('book-shut', { gain: 0.42, rate: 0.64 })) {
      synthTone(82, 0.5, 'sawtooth', 0.16, 38);
      synthNoise(0.3, 320, 0.16, 1);
    }
  },

  /** A boss card turns over into its next phase. */
  bossPhaseFlip() {
    duckAmbience(0.9);
    playSample('card-draw', { gain: 0.34, rate: 0.62 });
    playSample('sweep', { gain: 0.24, rate: 0.72 });
    window.setTimeout(() => {
      playSample('boom', { gain: 0.24, rate: 1.1 });
      playSample('book-shut', { gain: 0.32, rate: 0.72 });
    }, 240);
  },

  enemyHeal() {
    playSample('drop', { gain: 0.25, rate: 0.78 });
    if (!playSample('buff', { gain: 0.13, rate: 0.82, maxDuration: 0.45 })) {
      synthTone(392, 0.25, 'sine', 0.08, 523);
    }
  },

  reagentApply(effect: ReagentEffect) {
    switch (effect.kind) {
      case 'burn':
        if (!playSample('fire', { gain: 0.29, maxDuration: 0.65 })) synthNoise(0.28, 600);
        break;
      case 'pin':
        playSample('latch', { gain: 0.33 });
        playSample('glass', { gain: 0.18, rate: 1.32, delay: 0.055 });
        break;
      case 'whet':
        playSample('whet', { gain: 0.37, offset: 0.09 });
        break;
      case 'copy':
        playSample('flick', { gain: 0.4 });
        playSample('snap', { gain: 0.42, delay: 0.1 });
        playSample('gleam', { gain: 0.18, delay: 0.12, maxDuration: 0.48 });
        break;
      case 'distil':
        playSample('pour', { gain: 0.42, rate: 1.35 });
        playSample('drop', { gain: 0.34, delay: 0.32 });
        break;
      case 'infuse':
        playSample('cork', { gain: 0.22 });
        elementSound(effect.element, true);
        break;
      case 'treat': {
        const finish = {
          etched: 'whet', gilded: 'coins-jingle', runed: 'fire', crystal: 'glass',
          fossil: 'knock', chimera: 'gleam', talisman: 'bell',
        } as const;
        playSample('drop', { gain: 0.34 });
        playSample(finish[effect.treatment], { gain: 0.24, delay: 0.1, maxDuration: 0.55 });
      }
    }
  },

  /** A reagent reaches a card, which comes down as what it now is. The rest of them only land. */
  reagentLands(effect: ReagentEffect, order: number) {
    if (!order) sfx.reagentApply(effect);
    playSample('felt', { gain: 0.3, rate: vary(0.92 + order * 0.07), delay: 0.06 });
    if (order) playSample('glass', { gain: 0.1, rate: 1.1 + order * 0.12, delay: 0.06, maxDuration: 0.3 });
    else playSample('thud', { gain: effect.kind === 'treat' && effect.treatment === 'fossil' ? 0.3 : 0.14, rate: 1.2, delay: 0.06, maxDuration: 0.3 });
  },

  /** The player's best hand ever, a moment after it lands: one deep knock, with glass over it. */
  record() {
    playSample('knock', { gain: 0.4, rate: 0.62 });
    playSample('boom', { gain: 0.2, rate: 0.9, maxDuration: 0.8 });
    [0.5, 0.75, 1].forEach((rate, i) => playSample('bell', { rate, gain: 0.15, delay: 0.09 + i * 0.07, maxDuration: 0.9 }));
  },

  /** One more thing laid on the shelf by a reroll. */
  goodsLaid() {
    playSample('flick', { gain: 0.1, rate: vary(1.05), maxDuration: 0.16 });
    playSample('felt', { gain: 0.09, rate: vary(1.05) });
  },

  /** A finished Curio comes down among the goods, in its own material. */
  find(finish: FinishId) {
    playSample('goods', { gain: 0.26, rate: 0.9 });
    if (finish !== 'weightless') playSample('thud', { gain: 0.2, rate: 1, maxDuration: 0.35 });
    if (finish === 'lustrous') [1, 1.26, 1.5].forEach((rate, i) => playSample('bell', { rate, gain: 0.1, delay: i * 0.055, maxDuration: 0.7 }));
    else if (finish === 'radiant') [0.5, 0.63, 0.75, 1].forEach((rate, i) => playSample('bell', { rate, gain: 0.12, delay: i * 0.03, maxDuration: 0.8 }));
    else playSample('rush', { gain: 0.14, rate: 1.5, maxDuration: 0.5 });
    playSample('gleam', { gain: 0.16, rate: finish === 'radiant' ? 0.9 : 1.25, delay: 0.05, maxDuration: 0.8 });
  },

  /** A Curio has grown. `height` climbs from 0 to 8 with what it is now worth, and a round number lands harder. */
  grows(height: number, milestone: boolean) {
    const rate = rise(height) * 0.5;
    playSample('bell', { rate, gain: milestone ? 0.2 : 0.1, maxDuration: milestone ? 0.8 : 0.35 });
    if (!milestone) return;
    playSample('bell', { rate: rate * 1.5, gain: 0.14, delay: 0.07, maxDuration: 0.8 });
    playSample('thud', { gain: 0.2, rate: 1.05, maxDuration: 0.35 });
  },

  coin() {
    if (!playSample('coins-jingle', { gain: 0.18, rate: vary(1.25), maxDuration: 0.19 })) {
      synthTone(1568, 0.1, 'sine', 0.07);
    }
  },

  /** One coin laid down on the table: something was paid for. */
  pay() {
    if (!playSample('coin-drop', { gain: 0.34, rate: 0.97 + Math.random() * 0.06 })) sfx.coin();
  },

  /** A few coins back in the hand: something was sold. */
  sold() {
    if (!playSample('coins-jingle', { gain: 0.32, rate: 0.98 + Math.random() * 0.06 })) sfx.coin();
  },

  /** A fight's bounty poured into the purse, as the count climbs. */
  payout() {
    if (!playSample('coins-pour', { gain: 0.36, rate: 1.1 })) sfx.coin();
  },

  /** One more coin of what a fight paid beyond its bounty. Each lands a little higher than the last. */
  coinIn(step: number) {
    playSample('coin-drop', { gain: 0.17, rate: 1.1 + Math.min(step, 10) * 0.05, maxDuration: 0.25 });
  },

  /** One coin of a deal reaches the other side of the counter. What comes back rings higher each time. */
  coinOver(order: number, paid: boolean) {
    playSample('coin-drop', { gain: paid ? 0.12 : 0.17, rate: paid ? vary(0.94) : 1.06 + order * 0.05, maxDuration: 0.22 });
  },

  /** A Curio set down for good among the player's own. */
  curioLands() {
    playSample('goods', { gain: 0.3, rate: 0.88 });
    playSample('thud', { gain: 0.16, rate: 1.15, maxDuration: 0.3 });
    playSample('gleam', { gain: 0.07, rate: 1.2, delay: 0.04, maxDuration: 0.5 });
  },

  /** Goods picked up off the table to look at, and set down again. */
  goods(lifted: boolean) {
    const rate = (lifted ? 1.35 : 1) + Math.random() * 0.05;
    if (!playSample('goods', { gain: lifted ? 0.16 : 0.24, rate })) synthNoise(0.05, lifted ? 1300 : 800, 0.06, 1.6);
  },

  /** A paper tag flicked on its thread. */
  tag() {
    if (!playSample('flick', { gain: 0.3, rate: 0.9 + Math.random() * 0.06 })) synthNoise(0.05, 1700, 0.06, 1.5);
  },

  /** A jar set down in the satchel. */
  glass() {
    if (!playSample('glass', { gain: 0.2, rate: 0.98 + Math.random() * 0.05 })) synthTone(2200, 0.12, 'sine', 0.05);
  },

  /** A Tome read and closed. */
  bookShut() {
    if (!playSample('book-shut', { gain: 0.32 })) synthNoise(0.08, 420, 0.12, 1.2);
  },

  /** The next act's cloth is drawn over the table, long and low, and settles. */
  actTurn(speedScale = 1) {
    const quick = Math.min(3, 1 / speedScale);
    if (!playSample('sweep', { gain: 0.2, rate: 0.42 * quick, delay: 0.18 * speedScale })) synthNoise(0.5 * speedScale, 420, 0.05, 0.8);
    playSample('felt', { gain: 0.2, rate: 0.62, delay: 1.25 * speedScale });
  },

  /** An opponent takes its place. A boss lands harder, with a sound of its own. */
  opponentArrive() {
    if (!playSample('book-shut', { gain: 0.23, rate: 1.08 })) {
      synthTone(130, 0.16, 'triangle', 0.05, 60);
    }
  },

  /** An opponent gathers more health than it came with. */
  gather() {
    playSample('boom', { gain: 0.15, rate: 0.94, maxDuration: 0.5 });
  },

  crate(this: void) {
    playSample('crate', { gain: 0.35, rate: 1.08 });
  },

  meeting(id: EventId) {
    switch (id) {
      case 'crucible': sfx.reagentApply({ kind: 'burn' }); break;
      case 'transmutation': sfx.reagentApply({ kind: 'distil' }); break;
      case 'philosophers-salt': playSample('gleam', { gain: 0.27 }); break;
      case 'aether-vellum': playSample('snap', { gain: 0.36, rate: 0.8 }); break;
      case 'collector': sfx.goods(false); break;
      case 'dice-table':
        playSample('dice', { gain: 0.27, rate: vary(1.1) });
        break;
      case 'duelist':
      case 'library': sfx.pageTurn(); break;
    }
  },

  pageTurn(this: void) {
    if (!playSample('page-turn', { offset: 0.28, gain: 0.25, maxDuration: 0.45 })) {
      synthNoise(0.12, 1800, 0.08, 1.5);
    }
  },

  /** A sheet laid over the table, or taken away. When one gives way to another, only the new one is heard. */
  sheet(opened: boolean, felt: boolean) {
    window.clearTimeout(sheetTimer);
    if (opened) {
      sheetOpenedAt = performance.now();
      if (felt) return sfx.goods(true);
      if (!playSample('page-turn', { offset: 0.28, gain: 0.17, rate: 1.16, maxDuration: 0.32 })) synthNoise(0.08, 1700, 0.05, 1.5);
      return;
    }
    if (performance.now() - sheetOpenedAt < 120) return;
    sheetTimer = window.setTimeout(() => {
      if (felt) return sfx.goods(false);
      if (!playSample('page-turn', { offset: 0.28, gain: 0.11, rate: 0.92, maxDuration: 0.24 })) synthNoise(0.06, 1200, 0.035, 1.5);
    }, 40);
  },

  /** The hand put in another order, and each card tapping down in its new place. Matches the riffle in PokerTable. */
  sort(count = 0, speedScale = 1) {
    for (let i = 0; i < count; i++) playSample('felt', { gain: 0.08, rate: vary(1 + i * 0.05), delay: (0.258 + i * 0.012) * speedScale });
    if (!playSample('card-fan', { gain: 0.2, rate: 1.24, maxDuration: 0.3 })) synthNoise(0.1, 1700, 0.06, 1.4);
  },

  /** One thing slips past another as it is moved along a row. */
  slip() {
    if (!contact('slip', createGraph()?.currentTime)) return;
    if (!playSample('card-draw', { offset: 0.127, gain: 0.105, rate: 1.3 + Math.random() * 0.06, maxDuration: 0.12 })) {
      synthNoise(0.03, 1900, 0.04, 2);
    }
  },

  /** A dull knock on the table: that can't be done. */
  refuse() {
    if (!contact('refuse', createGraph()?.currentTime)) return;
    if (!playSample('knock', { gain: 0.2, rate: 0.59 })) synthTone(165, 0.08, 'triangle', 0.12, 105);
  },

  /** A jar taken from the satchel to use, or put back. */
  jar(taken: boolean) {
    if (!playSample('glass', { gain: taken ? 0.18 : 0.11, rate: taken ? 1.12 : 0.88 })) {
      synthTone(taken ? 2300 : 1700, 0.1, 'sine', 0.04);
    }
  },

  /** Crisp, understated brass-and-wood click for menus and option toggles. */
  uiClick() {
    if (!playSample('latch', { gain: 0.16, rate: vary(0.9) })) synthNoise(0.03, 1800, 0.07);
  },

  /** Wooden tick for moving between tabs or seats. */
  uiTab() {
    if (!playSample('peg', { gain: 0.12, rate: vary(1.27) })) synthTone(520, 0.05, 'sine', 0.06);
  },

  /** A violin string plucked in the options. The top one is the highest. */
  pluck(string: number) {
    const freq = [659.3, 440, 293.7, 196, 146.8][Math.max(0, string) % 5]!;
    synthTone(freq, 0.62, 'triangle', 0.05);
    synthTone(freq * 2.003, 0.2, 'sine', 0.018);
    synthNoise(0.02, 2600, 0.03, 2);
  },

  /** Short chime preview when adjusting the SFX volume slider. */
  sfxPreview() {
    nextPulse();
    ring(0.75, 0.34);
  },

  /** One card of the winning hand laid down, each a little brighter than the last. */
  trophyCard(index: number) {
    if (!playSample('flick', { gain: 0.34, rate: 0.92 + index * 0.05, maxDuration: 0.22 })) {
      synthNoise(0.05, 1200 + index * 150, 0.05, 1.8);
    }
  },

  /** Something new set on its shelf. A run of them climbs. */
  unlock(index: number) {
    nextPulse();
    playSample('goods', { gain: 0.16, rate: 1.1 });
    ring(0.5 * rise(index), 0.3, 0.72);
  },

  /** The room goes quiet before the word that ends a run. */
  endHush() {
    duckAmbience(1.6);
  },

  /** A letter of the word struck into the table, each a little higher than the last. */
  endLetter(index: number) {
    if (!playSample('boom', { gain: 0.2, rate: 1.15 + index * 0.07, maxDuration: 0.3 })) synthTone(120 + index * 14, 0.12, 'sine', 0.12, 60);
    playSample('latch', { gain: 0.12, rate: 0.7 + index * 0.04 });
  },

  /** The last letter of a loss gives way on one side. */
  endSlip() {
    if (!playSample('peg', { gain: 0.22, rate: 0.62 })) synthTone(180, 0.08, 'triangle', 0.08);
  },

  /** The winning damage, stamped down once it has been counted. */
  endStamp() {
    nextPulse();
    playSample('boom', { gain: 0.16, rate: 1.5, maxDuration: 0.25 });
    ring(1, 0.36);
  },

  /** A Curio lights as the win is counted. */
  endCurio(index: number) {
    if (!playSample('gleam', { gain: 0.06, rate: 1 + index * 0.06, maxDuration: 0.35 })) synthTone(900 + index * 80, 0.08, 'sine', 0.02);
  },

  victory() {
    duckAmbience(2);
    playSample('gleam', { gain: 0.22, rate: 0.82 });
    playSample('bell', { gain: 0.39, rate: 0.5, delay: 0.042 });
    if (!playSample('bell', { gain: 0.44, rate: 0.333 })) synthTone(330, 0.65, 'sine', 0.12);
  },

  defeat() {
    duckAmbience(2);
    sfx.bookShut();
    if (!playSample('boom', { gain: 0.32, rate: 0.8 })) synthTone(170, 0.75, 'sine', 0.15, 55);
  },
};
