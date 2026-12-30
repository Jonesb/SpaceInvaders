import { nextRandom } from '../game/rng';

export const SAMPLE_RATE_HZ = 44_100;

/** Anything shorter is heard as a click. */
const MIN_ATTACK_SECONDS = 0.003;
const MIN_RELEASE_SECONDS = 0.008;

const TABLE_SIZE = 2048;
const MAX_HARMONICS = 8;
const NOISE_SEED = 2024;

export type Wave = 'sine' | 'softSquare' | 'saw' | 'pulse25';

/** How strong harmonic `n` is, counting the note itself as 1. */
const HARMONIC_LEVELS: Readonly<Record<Wave, (n: number) => number>> = {
  sine: (n) => (n === 1 ? 1 : 0),
  softSquare: (n) => (n % 2 === 1 ? n ** -1.5 : 0),
  saw: (n) => 1 / n,
  pulse25: (n) => Math.sin((n * Math.PI) / 4) / n,
};

interface VoiceShape {
  readonly seconds: number;
  /** The largest sample of the finished voice, before the sound as a whole is scaled. */
  readonly level: number;
  readonly startSeconds?: number;
  readonly attackSeconds?: number;
  readonly releaseSeconds?: number;
  /** How quickly the voice dies away. At 1, it falls to about a third in a second. */
  readonly decayPerSecond?: number;
}

export interface Tone extends VoiceShape {
  readonly kind: 'tone';
  readonly wave: Wave;
  /** Points evenly spread over the length. The pitch glides from each one to the next. */
  readonly pitchesHz: readonly number[];
  readonly wobble?: { readonly timesPerSecond: number; readonly pitchShare: number };
}

export interface Noise extends VoiceShape {
  readonly kind: 'noise';
  /** Points evenly spread over the length, as for a tone. */
  readonly cutoffsHz: readonly number[];
  /** Which side of the cutoff is kept. */
  readonly keeps: 'low' | 'high';
}

export type Voice = Tone | Noise;

export function samplesIn(seconds: number): number {
  return Math.round(seconds * SAMPLE_RATE_HZ);
}

export interface MixOptions {
  readonly seconds: number;
  /** The largest sample of the result. */
  readonly peak: number;
  /** Carries whatever is still sounding at the end over to the start. */
  readonly isLoop: boolean;
}

/** Adds voices together. Each distinct voice is rendered only once, however often it is played. */
export function mix(voices: readonly Voice[], { seconds, peak, isLoop }: MixOptions): Float32Array<ArrayBuffer> {
  const total = new Float64Array(samplesIn(seconds));
  const rendered = new Map<string, Float64Array>();
  for (const { startSeconds = 0, ...voice } of voices) {
    const key = JSON.stringify(voice);
    const samples = rendered.get(key) ?? renderVoice(voice);
    rendered.set(key, samples);
    addAt(total, samples, samplesIn(startSeconds), isLoop);
  }
  scaleTo(total, peak);
  return Float32Array.from(total);
}

function addAt(total: Float64Array, samples: Float64Array, start: number, isLoop: boolean): void {
  let at = start;
  for (const sample of samples) {
    if (at >= total.length) {
      if (!isLoop) return;
      at = 0;
    }
    total[at] = (total[at] ?? 0) + sample;
    at += 1;
  }
}

function scaleTo(samples: Float64Array, peak: number): void {
  let largest = 0;
  for (const sample of samples) largest = Math.max(largest, Math.abs(sample));
  if (largest === 0) throw new Error('A sound came out silent');
  samples.forEach((sample, i) => {
    samples[i] = (sample / largest) * peak;
  });
}

function renderVoice(voice: Voice): Float64Array {
  const samples = voice.kind === 'tone' ? renderTone(voice) : renderNoise(voice);
  shape(samples, voice);
  scaleTo(samples, voice.level);
  return samples;
}

function renderTone({ wave, pitchesHz, wobble, seconds }: Tone): Float64Array {
  const highestHz = Math.max(...pitchesHz) * (1 + (wobble?.pitchShare ?? 0));
  const table = wavetable(wave, harmonicsBelowLimit(highestHz));
  const samples = new Float64Array(samplesIn(seconds));
  let phase = 0;
  for (let i = 0; i < samples.length; i++) {
    samples[i] = readTable(table, phase);
    const bend =
      wobble === undefined
        ? 0
        : wobble.pitchShare * Math.sin((2 * Math.PI * wobble.timesPerSecond * i) / SAMPLE_RATE_HZ);
    phase = (phase + (glide(pitchesHz, i / samples.length) * (1 + bend)) / SAMPLE_RATE_HZ) % 1;
  }
  return samples;
}

/** Harmonics above half the sample rate would come back as wrong, lower notes. */
function harmonicsBelowLimit(highestHz: number): number {
  return Math.max(1, Math.min(MAX_HARMONICS, Math.ceil(SAMPLE_RATE_HZ / 2 / highestHz) - 1));
}

const wavetables = new Map<string, Float64Array>();

/** One cycle of a wave, made on first use. */
function wavetable(wave: Wave, harmonics: number): Float64Array {
  const key = `${wave} ${harmonics}`;
  const existing = wavetables.get(key);
  if (existing !== undefined) return existing;
  const levelOf = HARMONIC_LEVELS[wave];
  const table = Float64Array.from({ length: TABLE_SIZE }, (_, i) => {
    let sum = 0;
    for (let n = 1; n <= harmonics; n++) sum += levelOf(n) * Math.sin((2 * Math.PI * n * i) / TABLE_SIZE);
    return sum;
  });
  wavetables.set(key, table);
  return table;
}

function readTable(table: Float64Array, phase: number): number {
  const position = phase * table.length;
  const index = Math.floor(position);
  const from = table[index] ?? 0;
  const to = table[(index + 1) % table.length] ?? 0;
  return from + (to - from) * (position - index);
}

function renderNoise({ cutoffsHz, keeps, seconds }: Noise): Float64Array {
  const samples = new Float64Array(samplesIn(seconds));
  let seed = NOISE_SEED;
  let first = 0;
  let second = 0;
  for (let i = 0; i < samples.length; i++) {
    const { value, nextSeed } = nextRandom(seed);
    seed = nextSeed;
    const white = value * 2 - 1;
    const share = 1 - Math.exp((-2 * Math.PI * glide(cutoffsHz, i / samples.length)) / SAMPLE_RATE_HZ);
    // Two gentle filters in a row, because one leaves a hiss.
    first += (white - first) * share;
    second += (first - second) * share;
    samples[i] = keeps === 'low' ? second : white - second;
  }
  return samples;
}

/** The value part of the way through evenly spread points, in equal musical steps. */
function glide(points: readonly number[], progress: number): number {
  const position = progress * (points.length - 1);
  const index = Math.floor(position);
  const from = points[index];
  if (from === undefined) throw new Error('A voice needs at least one pitch or cutoff');
  const to = points[index + 1] ?? from;
  return from * (to / from) ** (position - index);
}

/** Fades the voice in and out, so that it starts and ends at exactly zero. */
function shape(samples: Float64Array, voice: Voice): void {
  const attack = samplesIn(Math.max(MIN_ATTACK_SECONDS, voice.attackSeconds ?? 0));
  const release = samplesIn(Math.max(MIN_RELEASE_SECONDS, voice.releaseSeconds ?? 0));
  const decayPerSample = (voice.decayPerSecond ?? 0) / SAMPLE_RATE_HZ;
  const last = samples.length - 1;
  samples.forEach((sample, i) => {
    const edges = Math.min(1, i / attack) * Math.min(1, (last - i) / release);
    samples[i] = sample * edges * Math.exp(-decayPerSample * i);
  });
}
