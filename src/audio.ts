/**
 * Tactile card-table audio. Uses real sound effects from src/assets/sfx/ when
 * present, with acoustic Web Audio fallbacks for sounds not in the library or
 * while buffers are still decoding, plus a subtle candlelit-study ambience bed.
 *
 * Follows Docs/InteractionDesign.md: sound confirms actions and scoring beats
 * without spoiling outcomes before commitment.
 */

import { connectMusic, duckMusic, hasMusic, setMusicVolume } from './music';

const sfxUrls = import.meta.glob<string>('./assets/sfx/*.mp3', {
  eager: true,
  query: '?url',
  import: 'default',
});

type SfxKey =
  | 'card-draw'
  | 'card-fan'
  | 'card-flip'
  | 'card-ripple'
  | 'chime'
  | 'impact'
  | 'block'
  | 'buff'
  | 'fire'
  | 'freeze'
  | 'page-turn'
  | 'victory'
  | 'defeat'
  | 'coin-drop'
  | 'coins-jingle'
  | 'coins-pour'
  | 'goods'
  | 'book-shut'
  | 'glass'
  | 'thud'
  | 'boom'
  | 'topple';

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
  if (targetMaster > 0 && ctx.state === 'suspended' && !document.hidden) {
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
      // Go quiet while the game is out of sight.
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) ctx?.suspend().catch(() => {});
        else if (touched && !muted && masterLevel > 0) ctx?.resume().catch(() => {});
      });
    } catch {
      return null;
    }
  }
  return ctx;
}

function ensureGraph(): AudioContext | null {
  const ctx = createGraph();
  if (!ctx) return null;
  touched = true;
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
  if (masterGain) connectMusic(ctx, masterGain);
  if (ambienceLevel > 0 && !ambienceRunning) {
    startAmbience(ctx);
  }
  return ctx;
}

/**
 * Quiet, warm study-table ambience: soft low-passed room warmth + slow-breathing
 * D-minor harmonic drone. Starts on first user interaction and ducks gently on impact.
 */
function startAmbience(audioCtx: AudioContext) {
  if (ambienceRunning || !ambienceGain) return;
  ambienceRunning = true;

  // 1. Warm hearth/study room tone (3s looping filtered brown-ish noise)
  const len = audioCtx.sampleRate * 3;
  const noiseBuf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
  const data = noiseBuf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.025 * white) / 1.025;
    data[i] = last * 2.2;
  }
  const noise = audioCtx.createBufferSource();
  noise.buffer = noiseBuf;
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
  // With music to listen to, only the room itself is heard.
  if (!hasMusic) freqs.forEach((f, idx) => {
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
    padGain.connect(ambienceGain!);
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

/** Preloads the core table sounds. */
let preloaded = false;
function warmBuffers(audioCtx: AudioContext) {
  if (preloaded) return;
  preloaded = true;
  const keys: SfxKey[] = [
    'card-draw', 'card-fan', 'card-flip', 'card-ripple', 'chime', 'impact', 'block',
    'buff', 'fire', 'freeze', 'page-turn', 'victory', 'defeat',
    'coin-drop', 'coins-jingle', 'coins-pour', 'goods', 'book-shut', 'glass',
    'thud', 'boom', 'topple',
  ];
  for (const key of keys) loadBuffer(key, audioCtx);
}

interface PlayOpts {
  gain?: number;
  rate?: number;
  maxDuration?: number;
}

function playSample(key: SfxKey, opts: PlayOpts = {}): boolean {
  const audioCtx = ensureGraph();
  if (!audioCtx || !sfxBus) return false;
  warmBuffers(audioCtx);
  const buf = bufferCache.get(key);
  if (!buf) {
    loadBuffer(key, audioCtx);
    return false;
  }
  const source = audioCtx.createBufferSource();
  source.buffer = buf;
  source.playbackRate.value = opts.rate ?? 1;

  const gainNode = audioCtx.createGain();
  const vol = opts.gain ?? 0.45;
  const now = audioCtx.currentTime;
  gainNode.gain.setValueAtTime(vol, now);
  if (opts.maxDuration && opts.maxDuration < buf.duration / (opts.rate ?? 1)) {
    gainNode.gain.setValueAtTime(vol, now + Math.max(0.02, opts.maxDuration - 0.06));
    gainNode.gain.exponentialRampToValueAtTime(0.001, now + opts.maxDuration);
  }

  source.connect(gainNode);
  gainNode.connect(sfxBus);
  source.start(now);
  if (opts.maxDuration) source.stop(now + opts.maxDuration + 0.02);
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

function synthNoise(duration: number, filterFreq: number, gain = 0.14, q = 1.2) {
  const audioCtx = ensureGraph();
  if (!audioCtx || !sfxBus) return;
  const sampleCount = Math.max(1, Math.floor(audioCtx.sampleRate * duration));
  const buffer = audioCtx.createBuffer(1, sampleCount, audioCtx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < sampleCount; i++) data[i] = Math.random() * 2 - 1;

  const src = audioCtx.createBufferSource();
  src.buffer = buffer;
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
}

/* ---- Semantic game events ---- */

const PENTATONIC_RATIOS = [1, 1.122, 1.26, 1.498, 1.682, 2, 2.245, 2.52, 2.997, 3.364, 4, 4.49];

let sheetTimer = 0;
let sheetOpenedAt = -Infinity;

export const sfx = {
  cardSelect(selected: boolean) {
    const rate = selected ? 1.06 + Math.random() * 0.06 : 0.88 + Math.random() * 0.04;
    if (!playSample('card-draw', { gain: selected ? 0.3 : 0.18, rate, maxDuration: 0.18 })) {
      synthNoise(0.05, selected ? 1600 : 1100, selected ? 0.08 : 0.05, 2);
    }
  },

  cardDeal() {
    if (!playSample('card-fan', { gain: 0.34, rate: 0.96 + Math.random() * 0.08, maxDuration: 0.45 })) {
      synthNoise(0.14, 1400, 0.09, 1.4);
    }
  },

  /** Crisp 3D card turn-down & gather into the Bookend Stacks when a hand is played. */
  cardBookendFold(unplayedCount: number, speedScale = 1) {
    const taps = Math.min(3, Math.max(1, Math.ceil(unplayedCount / 2)));
    for (let i = 0; i < taps; i++) {
      window.setTimeout(() => {
        const rate = 0.94 + i * 0.05 + Math.random() * 0.04;
        if (!playSample('card-flip', { gain: i === 0 ? 0.34 : 0.22, rate, maxDuration: 0.22 })) {
          synthNoise(0.06, 1300 + i * 180, 0.07, 1.8);
        }
      }, Math.round(i * 48 * speedScale));
    }
  },

  /** Smooth unfold & center-out face-up ripple after the played cards sweep away. */
  cardBookendUnfold(speedScale = 1) {
    const rate = speedScale < 1 ? 1.28 : 1.02;
    if (!playSample('card-ripple', { gain: 0.36, rate, maxDuration: 0.58 })) {
      synthNoise(0.18, 1650, 0.09, 1.4);
    }
  },

  cardScore(
    stepIndex: number,
    opts?: {
      crystal?: 'crack' | 'shatter';
      gilded?: boolean;
      fossil?: boolean;
      etched?: boolean;
      runed?: boolean;
      chimera?: boolean;
      talisman?: boolean;
      muted?: boolean;
      brass?: boolean;
    }
  ) {
    const ratio = PENTATONIC_RATIOS[Math.min(stepIndex, PENTATONIC_RATIOS.length - 1)];
    if (opts?.muted) {
      // Nullified by Warded, Thick Hide, or Crownless: a dull muted knock.
      synthTone(140, 0.09, 'triangle', 0.13, 88);
      synthNoise(0.04, 480, 0.07, 2.2);
    } else if (opts?.fossil) {
      // Petrified stone thud.
      synthTone(115, 0.18, 'triangle', 0.2, 52);
      synthNoise(0.09, 360, 0.12, 1.8);
    } else if (opts?.talisman) {
      // Held charm pulsing warmly from the hand.
      synthTone(330 * ratio, 0.24, 'sine', 0.09);
      synthTone(495 * ratio, 0.26, 'sine', 0.06);
    } else if (opts?.chimera) {
      // Four quarters flashing in turn.
      [1, 1.25, 1.5, 2].forEach((mult, i) => {
        window.setTimeout(() => synthTone(440 * ratio * mult, 0.11, 'triangle', 0.065), i * 32);
      });
    } else if (!playSample('chime', { gain: 0.24, rate: 0.85 * ratio, maxDuration: 0.35 })) {
      synthTone(440 * ratio, 0.16, 'triangle', 0.11);
    }
    if (opts?.etched) {
      // Fine acid-etched lines filling with blue light.
      synthNoise(0.07, 3400, 0.07, 3.6);
      synthTone(880 * ratio, 0.11, 'sine', 0.055, 1175 * ratio);
    }
    if (opts?.runed) {
      // Inked runes igniting in red.
      synthTone(260 * ratio, 0.16, 'sawtooth', 0.05, 390 * ratio);
      synthTone(520 * ratio, 0.14, 'triangle', 0.06);
    }
    if (opts?.gilded) sfx.coin();
    if (opts?.crystal === 'crack') {
      if (!playSample('freeze', { gain: 0.26, rate: 1.35, maxDuration: 0.25 })) {
        synthTone(1800, 0.12, 'sine', 0.09, 1100);
      }
    } else if (opts?.crystal === 'shatter') {
      playSample('freeze', { gain: 0.32, rate: 1.5, maxDuration: 0.35 });
      synthNoise(0.22, 4200, 0.14, 2.4);
      synthTone(2400, 0.16, 'sine', 0.08, 900);
    }
    if (opts?.brass) {
      synthTone(1320 * ratio, 0.08, 'sine', 0.05);
    }
  },

  curioFlare(index: number, isXMult = false) {
    const ratio = PENTATONIC_RATIOS[Math.min(index + 1, PENTATONIC_RATIOS.length - 1)];
    if (!playSample('chime', { gain: isXMult ? 0.36 : 0.3, rate: Math.min(2.4, 0.92 * ratio), maxDuration: 0.42 })) {
      synthTone(520 * ratio, 0.2, 'sine', 0.12, 660 * ratio);
    }
    if (isXMult) {
      // A multiplier leaps: add a warm fifth and low body beneath the chime.
      synthTone(145, 0.16, 'triangle', 0.16, 86);
      synthTone(330 * Math.min(2.2, ratio), 0.22, 'triangle', 0.08, 495 * Math.min(2.2, ratio));
    }
  },

  elementalBoost(mult: number) {
    if (mult > 1) {
      if (!playSample('buff', { gain: 0.28, rate: 1.05 + Math.min(0.4, (mult - 1) * 0.25), maxDuration: 0.35 })) {
        synthTone(440, 0.18, 'sine', 0.1, 660);
      }
    } else if (mult < 1) {
      synthTone(190, 0.16, 'triangle', 0.13, 125);
    }
  },

  scoreTotal(reach: number) {
    const pitch = 220 + reach * 110;
    synthTone(pitch, 0.14, 'triangle', 0.09 + reach * 0.07, pitch * 1.25);
    if (reach >= 0.45) {
      synthTone(110, 0.18, 'sine', 0.12 * reach, 72);
    }
  },

  enemyHit(opts: { weight: number; lethal?: boolean; armored?: boolean; weakness?: boolean; resisted?: boolean; broke?: boolean }) {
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
    // A heavy hit has a body under the crack.
    if (heft > 0.45) playSample('thud', { gain: (heft - 0.35) * 0.55, rate: 1.1 - heft * 0.2 });
    if (opts.lethal) playSample('boom', { gain: 0.4 });
    // A stage gives way: something cracks, a step short of the end.
    if (opts.broke) {
      playSample('freeze', { gain: 0.3, rate: 0.8, maxDuration: 0.5 });
      playSample('boom', { gain: 0.2, rate: 1.3 });
    }
  },

  /** The opponent does what it said it would. */
  enemyDeed() {
    if (!playSample('thud', { gain: 0.3, rate: 0.86 })) synthTone(130, 0.2, 'triangle', 0.12, 70);
  },

  /** A beaten opponent hits the table. A boss is heavier. */
  topple(boss: boolean) {
    if (!playSample('topple', { gain: boss ? 0.46 : 0.3, rate: boss ? 0.78 : 1 })) {
      synthTone(boss ? 80 : 110, 0.2, 'triangle', 0.1, 45);
    }
  },

  /** A boss drops into its place at the table. */
  bossArrive() {
    duckAmbience(1.2);
    if (!playSample('impact', { gain: 0.5, rate: 0.62, maxDuration: 1 })) {
      synthTone(82, 0.5, 'sawtooth', 0.16, 38);
      synthNoise(0.3, 320, 0.16, 1);
    }
  },

  enemyHeal() {
    if (!playSample('buff', { gain: 0.24, rate: 1.1, maxDuration: 0.45 })) {
      synthTone(392, 0.25, 'sine', 0.08, 523);
    }
  },

  reagentApply(kind: 'burn' | 'infuse' | 'treat' | 'pin' | 'copy' | 'distil' | 'whet') {
    if (kind === 'burn') {
      if (!playSample('fire', { gain: 0.36, rate: 1.05, maxDuration: 0.55 })) {
        synthNoise(0.28, 600, 0.14, 0.9);
      }
      return;
    }
    if (kind === 'pin') {
      synthTone(1650, 0.07, 'triangle', 0.11, 2100);
      synthNoise(0.04, 3200, 0.08, 3);
      return;
    }
    if (kind === 'whet') {
      synthNoise(0.18, 2800, 0.1, 4);
      synthTone(980, 0.16, 'triangle', 0.08, 1480);
      return;
    }
    if (!playSample('buff', { gain: 0.32, rate: kind === 'copy' ? 1.15 : 1.0, maxDuration: 0.55 })) {
      synthTone(440, 0.24, 'sine', 0.1, 660);
    }
  },

  coin() {
    synthTone(1568, 0.09, 'sine', 0.08);
    window.setTimeout(() => synthTone(2093, 0.14, 'sine', 0.07), 45);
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
    if (!playSample('coins-pour', { gain: 0.34 })) sfx.coin();
  },

  /** Goods picked up off the table to look at, and set down again. */
  goods(lifted: boolean) {
    const rate = (lifted ? 1.35 : 1) + Math.random() * 0.05;
    if (!playSample('goods', { gain: lifted ? 0.16 : 0.24, rate })) synthNoise(0.05, lifted ? 1300 : 800, 0.06, 1.6);
  },

  /** A jar set down in the satchel. */
  glass() {
    if (!playSample('glass', { gain: 0.2, rate: 0.98 + Math.random() * 0.05 })) synthTone(2200, 0.12, 'sine', 0.05);
  },

  /** A Tome read and closed. */
  bookShut() {
    if (!playSample('book-shut', { gain: 0.32 })) synthNoise(0.08, 420, 0.12, 1.2);
  },

  /** An opponent takes its place. An elite lands harder than a normal one, and a boss harder still. */
  opponentArrive(elite: boolean) {
    if (!playSample('impact', { gain: elite ? 0.22 : 0.1, rate: elite ? 0.74 : 0.9, maxDuration: 0.5 })) {
      synthTone(elite ? 100 : 130, 0.16, 'triangle', elite ? 0.1 : 0.05, 60);
    }
  },

  pageTurn() {
    if (!playSample('page-turn', { gain: 0.36, maxDuration: 0.45 })) {
      synthNoise(0.12, 1800, 0.08, 1.5);
    }
  },

  /** A sheet laid over the table, or taken away. When one gives way to another, only the new one is heard. */
  sheet(opened: boolean) {
    window.clearTimeout(sheetTimer);
    if (opened) {
      sheetOpenedAt = performance.now();
      if (!playSample('page-turn', { gain: 0.17, rate: 1.16, maxDuration: 0.32 })) synthNoise(0.08, 1700, 0.05, 1.5);
      return;
    }
    if (performance.now() - sheetOpenedAt < 120) return;
    sheetTimer = window.setTimeout(() => {
      if (!playSample('page-turn', { gain: 0.11, rate: 0.92, maxDuration: 0.24 })) synthNoise(0.06, 1200, 0.035, 1.5);
    }, 40);
  },

  /** The hand put in another order. */
  sort() {
    if (!playSample('card-fan', { gain: 0.2, rate: 1.24, maxDuration: 0.3 })) synthNoise(0.1, 1700, 0.06, 1.4);
  },

  /** One thing slips past another as it is moved along a row. */
  slip() {
    if (!playSample('card-draw', { gain: 0.13, rate: 1.3 + Math.random() * 0.06, maxDuration: 0.12 })) {
      synthNoise(0.03, 1900, 0.04, 2);
    }
  },

  /** A dull knock on the table: that can't be done. */
  refuse() {
    synthTone(165, 0.08, 'triangle', 0.12, 105);
    synthNoise(0.035, 420, 0.06, 1.8);
  },

  /** A jar taken from the satchel to use, or put back. */
  jar(taken: boolean) {
    if (!playSample('glass', { gain: taken ? 0.18 : 0.11, rate: taken ? 1.12 : 0.88 })) {
      synthTone(taken ? 2300 : 1700, 0.1, 'sine', 0.04);
    }
  },

  /** Crisp, understated brass-and-wood click for menus and option toggles. */
  uiClick() {
    synthTone(620, 0.035, 'triangle', 0.055, 420);
    synthNoise(0.022, 2200, 0.035, 2.4);
  },

  /** Soft paper/drawer tick for switching tabs or filters. */
  uiTab() {
    synthTone(520, 0.04, 'sine', 0.045, 680);
    synthNoise(0.025, 1900, 0.025, 2.0);
  },

  /** Short chime preview when adjusting the SFX volume slider. */
  sfxPreview() {
    if (!playSample('chime', { gain: 0.22, rate: 1.0, maxDuration: 0.28 })) {
      synthTone(587.33, 0.14, 'triangle', 0.09);
    }
  },

  /** One card of the winning hand laid down, each a little brighter than the last. */
  trophyCard(index: number) {
    if (!playSample('card-flip', { gain: 0.2, rate: 0.92 + index * 0.05, maxDuration: 0.22 })) {
      synthNoise(0.05, 1200 + index * 150, 0.05, 1.8);
    }
  },

  /** Something new set on its shelf. A run of them climbs, and a goal the player chose rings fuller. */
  unlock(index: number, sought = false) {
    const ratio = PENTATONIC_RATIOS[Math.min(index, PENTATONIC_RATIOS.length - 1)];
    playSample('goods', { gain: 0.16, rate: 1.1 });
    if (!playSample('chime', { gain: sought ? 0.3 : 0.2, rate: 0.75 * ratio, maxDuration: sought ? 1.4 : 0.8 })) {
      synthTone(392 * ratio, 0.3, 'sine', 0.09);
    }
    if (sought) playSample('buff', { gain: 0.22, rate: 1.05, maxDuration: 0.9 });
  },

  victory() {
    duckAmbience(2.0);
    if (!playSample('victory', { gain: 0.42, maxDuration: 2.2 })) {
      synthTone(523.25, 0.2, 'triangle', 0.1);
      window.setTimeout(() => synthTone(659.25, 0.22, 'triangle', 0.1), 120);
      window.setTimeout(() => synthTone(783.99, 0.38, 'triangle', 0.11), 240);
    }
  },

  defeat() {
    duckAmbience(2.0);
    if (!playSample('defeat', { gain: 0.38, maxDuration: 2.2 })) {
      synthTone(349.23, 0.24, 'triangle', 0.09, 311.13);
      window.setTimeout(() => synthTone(261.63, 0.42, 'triangle', 0.09, 220), 200);
    }
  },
};
