/**
 * Tactile card-table audio. Uses real sound effects from src/assets/sfx/ when
 * present, with acoustic Web Audio fallbacks for sounds not in the library or
 * while buffers are still decoding.
 *
 * Follows Docs/InteractionDesign.md: sound confirms actions and scoring beats
 * without spoiling outcomes before commitment.
 */

const sfxUrls = import.meta.glob<string>('./assets/sfx/*.mp3', {
  eager: true,
  query: '?url',
  import: 'default',
});

type SfxKey =
  | 'card-draw'
  | 'card-fan'
  | 'chime'
  | 'impact'
  | 'block'
  | 'buff'
  | 'fire'
  | 'freeze'
  | 'page-turn'
  | 'victory'
  | 'defeat';

const urlFor = (key: SfxKey): string | undefined => sfxUrls[`./assets/sfx/${key}.mp3`];

let ctx: AudioContext | null = null;
let enabled = true;
const bufferCache = new Map<SfxKey, AudioBuffer>();
const loading = new Map<SfxKey, Promise<AudioBuffer | null>>();

export function setSoundEnabled(next: boolean) {
  enabled = next;
}

export function isSoundEnabled() {
  return enabled;
}

function getContext(): AudioContext | null {
  if (!enabled || typeof window === 'undefined') return null;
  if (!ctx) {
    const AudioCtx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    try {
      ctx = new AudioCtx();
    } catch {
      return null;
    }
  }
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
  return ctx;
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
      return buf;
    })
    .catch(() => null);
  loading.set(key, promise);
  return promise;
}

/** Preloads the core table sounds after the first user interaction. */
let preloaded = false;
function warmBuffers(audioCtx: AudioContext) {
  if (preloaded) return;
  preloaded = true;
  const keys: SfxKey[] = [
    'card-draw', 'card-fan', 'chime', 'impact', 'block',
    'buff', 'fire', 'freeze', 'page-turn', 'victory', 'defeat',
  ];
  for (const key of keys) loadBuffer(key, audioCtx);
}

interface PlayOpts {
  gain?: number;
  rate?: number;
  maxDuration?: number;
}

function playSample(key: SfxKey, opts: PlayOpts = {}): boolean {
  const audioCtx = getContext();
  if (!audioCtx) return false;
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
  gainNode.connect(audioCtx.destination);
  source.start(now);
  if (opts.maxDuration) source.stop(now + opts.maxDuration + 0.02);
  return true;
}

/* ---- Lightweight Web Audio fallbacks & specialized foley ---- */

function synthTone(freq: number, duration: number, type: OscillatorType, gain = 0.12, endFreq?: number) {
  const audioCtx = getContext();
  if (!audioCtx) return;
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
  g.connect(audioCtx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.01);
}

function synthNoise(duration: number, filterFreq: number, gain = 0.14, q = 1.2) {
  const audioCtx = getContext();
  if (!audioCtx) return;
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
  g.connect(audioCtx.destination);
  src.start(now);
}

/* ---- Semantic game events ---- */

const PENTATONIC_RATIOS = [1, 1.122, 1.26, 1.498, 1.682, 2, 2.245, 2.52];

export const sfx = {
  cardSelect(selected: boolean) {
    const rate = selected ? 1.06 + Math.random() * 0.06 : 0.88 + Math.random() * 0.04;
    if (!playSample('card-draw', { gain: selected ? 0.32 : 0.2, rate, maxDuration: 0.18 })) {
      synthNoise(0.05, selected ? 1600 : 1100, selected ? 0.08 : 0.05, 2);
    }
  },

  cardDeal() {
    if (!playSample('card-fan', { gain: 0.36, rate: 0.96 + Math.random() * 0.08, maxDuration: 0.45 })) {
      synthNoise(0.14, 1400, 0.09, 1.4);
    }
  },

  cardScore(
    stepIndex: number,
    opts?: { crystal?: 'crack' | 'shatter'; gilded?: boolean; fossil?: boolean; brass?: boolean }
  ) {
    const ratio = PENTATONIC_RATIOS[Math.min(stepIndex, PENTATONIC_RATIOS.length - 1)];
    if (opts?.fossil) {
      synthTone(115, 0.18, 'triangle', 0.2, 52);
      synthNoise(0.09, 360, 0.12, 1.8);
    } else if (!playSample('chime', { gain: 0.26, rate: 0.85 * ratio, maxDuration: 0.35 })) {
      synthTone(440 * ratio, 0.16, 'triangle', 0.11);
    }
    if (opts?.gilded) sfx.coin();
    if (opts?.crystal === 'crack') {
      if (!playSample('freeze', { gain: 0.28, rate: 1.35, maxDuration: 0.25 })) {
        synthTone(1800, 0.12, 'sine', 0.09, 1100);
      }
    } else if (opts?.crystal === 'shatter') {
      playSample('freeze', { gain: 0.34, rate: 1.5, maxDuration: 0.35 });
      synthNoise(0.22, 4200, 0.14, 2.4);
      synthTone(2400, 0.16, 'sine', 0.08, 900);
    }
    if (opts?.brass) {
      synthTone(1320 * ratio, 0.08, 'sine', 0.05);
    }
  },

  curioFlare(index: number) {
    const ratio = PENTATONIC_RATIOS[Math.min(index + 1, PENTATONIC_RATIOS.length - 1)];
    if (!playSample('chime', { gain: 0.32, rate: 0.92 * ratio, maxDuration: 0.4 })) {
      synthTone(520 * ratio, 0.2, 'sine', 0.12, 660 * ratio);
    }
  },

  enemyHit(opts?: { armored?: boolean; weakness?: boolean; resisted?: boolean }) {
    if (opts?.armored || opts?.resisted) {
      if (!playSample('block', { gain: 0.44, rate: 0.95, maxDuration: 0.45 })) {
        synthTone(160, 0.18, 'square', 0.12, 90);
      }
      return;
    }
    const rate = opts?.weakness ? 1.08 : 0.96;
    if (!playSample('impact', { gain: opts?.weakness ? 0.5 : 0.42, rate, maxDuration: 0.55 })) {
      synthTone(150, 0.22, 'sawtooth', 0.14, 55);
      synthNoise(0.14, 700, 0.16, 1);
    }
  },

  enemyHeal() {
    if (!playSample('buff', { gain: 0.26, rate: 1.1, maxDuration: 0.45 })) {
      synthTone(392, 0.25, 'sine', 0.08, 523);
    }
  },

  reagentApply(kind: 'burn' | 'infuse' | 'treat' | 'pin' | 'copy' | 'distil' | 'whet') {
    if (kind === 'burn') {
      if (!playSample('fire', { gain: 0.38, rate: 1.05, maxDuration: 0.55 })) {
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
    if (!playSample('buff', { gain: 0.34, rate: kind === 'copy' ? 1.15 : 1.0, maxDuration: 0.55 })) {
      synthTone(440, 0.24, 'sine', 0.1, 660);
    }
  },

  coin() {
    synthTone(1568, 0.09, 'sine', 0.08);
    window.setTimeout(() => synthTone(2093, 0.14, 'sine', 0.07), 45);
  },

  pageTurn() {
    if (!playSample('page-turn', { gain: 0.38, maxDuration: 0.45 })) {
      synthNoise(0.12, 1800, 0.08, 1.5);
    }
  },

  victory() {
    if (!playSample('victory', { gain: 0.42, maxDuration: 2.2 })) {
      synthTone(523.25, 0.2, 'triangle', 0.1);
      window.setTimeout(() => synthTone(659.25, 0.22, 'triangle', 0.1), 120);
      window.setTimeout(() => synthTone(783.99, 0.38, 'triangle', 0.11), 240);
    }
  },

  defeat() {
    if (!playSample('defeat', { gain: 0.38, maxDuration: 2.2 })) {
      synthTone(349.23, 0.24, 'triangle', 0.09, 311.13);
      window.setTimeout(() => synthTone(261.63, 0.42, 'triangle', 0.09, 220), 200);
    }
  },
};
