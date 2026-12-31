import type { Voice } from './synth';

/** One sound effect. Its voices play on top of each other. */
export interface Effect {
  readonly seconds: number;
  /** The largest sample, which sets how loud it is next to the others. Frequent sounds stay low. */
  readonly peak: number;
  readonly voices: readonly Voice[];
}

const NOTE_HZ = {
  aSharp3: 233.08,
  d4: 293.66,
  e4: 329.63,
  a4: 440,
  d5: 587.33,
  fSharp5: 739.99,
  a5: 880,
  d6: 1174.66,
  e6: 1318.51,
} as const;

/** The first six are named after the weapons that make them. */
export const EFFECTS = {
  pulse: {
    seconds: 0.07,
    peak: 0.12,
    voices: [
      { kind: 'tone', wave: 'softSquare', pitchesHz: [880, 440], seconds: 0.07, level: 1, decayPerSecond: 25 },
    ],
  },
  trident: {
    seconds: 0.1,
    peak: 0.13,
    voices: [1, 1.04, 0.97].map((detune, i): Voice => ({
      kind: 'tone',
      wave: 'softSquare',
      pitchesHz: [700 * detune, 420 * detune],
      startSeconds: i * 0.03,
      seconds: 0.04,
      level: 1,
      decayPerSecond: 20,
    })),
  },
  rail: {
    seconds: 0.35,
    peak: 0.28,
    voices: [
      { kind: 'noise', keeps: 'high', cutoffsHz: [2500], seconds: 0.05, level: 1, decayPerSecond: 60 },
      { kind: 'tone', wave: 'saw', pitchesHz: [1400, 90], startSeconds: 0.01, seconds: 0.34, level: 0.8, decayPerSecond: 7 },
    ],
  },
  seeker: {
    seconds: 0.16,
    peak: 0.14,
    voices: [
      { kind: 'tone', wave: 'sine', pitchesHz: [300, 700], seconds: 0.16, level: 1, releaseSeconds: 0.05 },
      { kind: 'noise', keeps: 'low', cutoffsHz: [1500, 4000], seconds: 0.16, level: 0.25, releaseSeconds: 0.08 },
    ],
  },
  burst: {
    seconds: 0.2,
    peak: 0.22,
    voices: [
      { kind: 'tone', wave: 'softSquare', pitchesHz: [180, 70], seconds: 0.2, level: 1, decayPerSecond: 12 },
    ],
  },
  arc: {
    seconds: 0.14,
    peak: 0.14,
    voices: [
      {
        kind: 'tone',
        wave: 'saw',
        pitchesHz: [220],
        wobble: { timesPerSecond: 40, pitchShare: 0.2 },
        seconds: 0.14,
        level: 1,
        releaseSeconds: 0.04,
      },
    ],
  },
  beam: {
    seconds: 0.6,
    peak: 0.32,
    voices: [
      { kind: 'tone', wave: 'saw', pitchesHz: [200, 800, 100], seconds: 0.6, level: 0.7, releaseSeconds: 0.2 },
      { kind: 'tone', wave: 'saw', pitchesHz: [202, 808, 101], seconds: 0.6, level: 0.7, releaseSeconds: 0.2 },
      { kind: 'noise', keeps: 'low', cutoffsHz: [1200, 5000, 600], seconds: 0.6, level: 0.5, releaseSeconds: 0.25 },
    ],
  },
  beamReady: {
    seconds: 0.18,
    peak: 0.16,
    voices: [
      { kind: 'tone', wave: 'sine', pitchesHz: [NOTE_HZ.a5], seconds: 0.09, level: 1, decayPerSecond: 8 },
      { kind: 'tone', wave: 'sine', pitchesHz: [NOTE_HZ.e6], startSeconds: 0.07, seconds: 0.11, level: 1, decayPerSecond: 12 },
    ],
  },
  weaponSwitched: {
    seconds: 0.04,
    peak: 0.1,
    voices: [{ kind: 'tone', wave: 'softSquare', pitchesHz: [1200], seconds: 0.04, level: 1, decayPerSecond: 70 }],
  },
  hit: {
    seconds: 0.05,
    peak: 0.12,
    voices: [
      { kind: 'tone', wave: 'softSquare', pitchesHz: [1500], seconds: 0.05, level: 1, decayPerSecond: 60 },
      { kind: 'noise', keeps: 'high', cutoffsHz: [4000], seconds: 0.03, level: 0.5, decayPerSecond: 90 },
    ],
  },
  shellBurst: {
    seconds: 0.25,
    peak: 0.2,
    voices: [
      { kind: 'noise', keeps: 'low', cutoffsHz: [2200, 500], seconds: 0.25, level: 1, decayPerSecond: 8 },
    ],
  },
  explosion: {
    seconds: 0.4,
    peak: 0.24,
    voices: [
      { kind: 'noise', keeps: 'low', cutoffsHz: [3500, 250], seconds: 0.4, level: 1, decayPerSecond: 6 },
      { kind: 'tone', wave: 'sine', pitchesHz: [120, 45], seconds: 0.4, level: 0.8, decayPerSecond: 7 },
    ],
  },
  coreHit: {
    seconds: 0.08,
    peak: 0.13,
    voices: [
      { kind: 'tone', wave: 'sine', pitchesHz: [1000], seconds: 0.08, level: 1, decayPerSecond: 30 },
      { kind: 'tone', wave: 'sine', pitchesHz: [2500], seconds: 0.05, level: 0.4, decayPerSecond: 60 },
    ],
  },
  coreHitBeam: {
    seconds: 0.45,
    peak: 0.3,
    voices: [
      { kind: 'tone', wave: 'sine', pitchesHz: [500], seconds: 0.3, level: 0.8, decayPerSecond: 12 },
      { kind: 'tone', wave: 'sine', pitchesHz: [1250], seconds: 0.2, level: 0.3, decayPerSecond: 20 },
      { kind: 'tone', wave: 'sine', pitchesHz: [110, 45], seconds: 0.45, level: 1, decayPerSecond: 6 },
      { kind: 'noise', keeps: 'low', cutoffsHz: [1500, 200], seconds: 0.45, level: 0.5, decayPerSecond: 9 },
    ],
  },
  weaponCollected: {
    seconds: 0.4,
    peak: 0.25,
    voices: [NOTE_HZ.d5, NOTE_HZ.fSharp5, NOTE_HZ.a5, NOTE_HZ.d6].map((pitchHz, i): Voice => ({
      kind: 'tone',
      wave: 'softSquare',
      pitchesHz: [pitchHz],
      startSeconds: i * 0.07,
      seconds: i === 3 ? 0.19 : 0.1,
      level: 1,
      decayPerSecond: 10,
    })),
  },
  /** One soft chord that swells and shimmers, where a weapon is a run of separate notes. */
  shieldCollected: {
    seconds: 0.5,
    peak: 0.22,
    voices: [NOTE_HZ.d4, NOTE_HZ.a4, NOTE_HZ.d5].map((pitchHz): Voice => ({
      kind: 'tone',
      wave: 'sine',
      pitchesHz: [pitchHz],
      wobble: { timesPerSecond: 9, pitchShare: 0.015 },
      seconds: 0.5,
      level: 1,
      attackSeconds: 0.12,
      releaseSeconds: 0.25,
    })),
  },
  playerLost: {
    seconds: 0.9,
    peak: 0.36,
    voices: [
      { kind: 'noise', keeps: 'low', cutoffsHz: [4000, 200], seconds: 0.7, level: 1, decayPerSecond: 5 },
      { kind: 'tone', wave: 'saw', pitchesHz: [600, 80], seconds: 0.9, level: 0.8, decayPerSecond: 2, releaseSeconds: 0.3 },
    ],
  },
  enemyWarning: {
    seconds: 0.1,
    peak: 0.12,
    voices: [
      { kind: 'tone', wave: 'sine', pitchesHz: [620, 1240], seconds: 0.1, level: 1, attackSeconds: 0.01, releaseSeconds: 0.04 },
      { kind: 'tone', wave: 'softSquare', pitchesHz: [1240], startSeconds: 0.05, seconds: 0.05, level: 0.4, decayPerSecond: 50 },
    ],
  },
  enemyCharged: {
    seconds: 0.35,
    peak: 0.18,
    voices: [
      { kind: 'noise', keeps: 'low', cutoffsHz: [300, 1600, 250], seconds: 0.35, level: 1, attackSeconds: 0.06, releaseSeconds: 0.18 },
      { kind: 'tone', wave: 'sine', pitchesHz: [70, 150, 60], seconds: 0.35, level: 0.7, attackSeconds: 0.05, releaseSeconds: 0.15 },
    ],
  },
  /** A dull knock, where a hit rings. Holding fire at a shut plate repeats it all the time. */
  shotBlocked: {
    seconds: 0.06,
    peak: 0.06,
    voices: [
      { kind: 'tone', wave: 'sine', pitchesHz: [210, 130], seconds: 0.06, level: 1, decayPerSecond: 45 },
      { kind: 'noise', keeps: 'low', cutoffsHz: [900], seconds: 0.04, level: 0.6, decayPerSecond: 80 },
    ],
  },
  /** A soft pop. Several mines can go one after another. */
  ringBurst: {
    seconds: 0.16,
    peak: 0.12,
    voices: [
      { kind: 'tone', wave: 'sine', pitchesHz: [420, 140], seconds: 0.16, level: 1, decayPerSecond: 18 },
      { kind: 'noise', keeps: 'low', cutoffsHz: [1600, 400], seconds: 0.12, level: 0.5, decayPerSecond: 25 },
    ],
  },
  /** Two soft notes, the second one higher. */
  enemyMended: {
    seconds: 0.3,
    peak: 0.1,
    voices: [
      { kind: 'tone', wave: 'sine', pitchesHz: [520], seconds: 0.16, level: 1, attackSeconds: 0.01, releaseSeconds: 0.06 },
      { kind: 'tone', wave: 'sine', pitchesHz: [690], startSeconds: 0.12, seconds: 0.18, level: 1, attackSeconds: 0.01, releaseSeconds: 0.1 },
    ],
  },
  /** Harsher than the player's own beam, and much shorter. */
  enemyBeamFired: {
    seconds: 0.26,
    peak: 0.22,
    voices: [
      { kind: 'tone', wave: 'saw', pitchesHz: [980, 300], seconds: 0.26, level: 0.8, decayPerSecond: 5, releaseSeconds: 0.08 },
      { kind: 'tone', wave: 'saw', pitchesHz: [1040, 320], seconds: 0.26, level: 0.6, decayPerSecond: 5, releaseSeconds: 0.08 },
    ],
  },
  /** A wobble that sinks, as the ship slows down. */
  webCaught: {
    seconds: 0.4,
    peak: 0.18,
    voices: [
      {
        kind: 'tone',
        wave: 'softSquare',
        pitchesHz: [520, 130],
        wobble: { timesPerSecond: 14, pitchShare: 0.12 },
        seconds: 0.4,
        level: 1,
        attackSeconds: 0.01,
        releaseSeconds: 0.2,
      },
    ],
  },
  waveStarted: {
    seconds: 0.35,
    peak: 0.2,
    voices: [
      { kind: 'tone', wave: 'softSquare', pitchesHz: [NOTE_HZ.a4], seconds: 0.14, level: 1, decayPerSecond: 6 },
      { kind: 'tone', wave: 'softSquare', pitchesHz: [NOTE_HZ.d5], startSeconds: 0.13, seconds: 0.22, level: 1, decayPerSecond: 8 },
    ],
  },
  bossArrived: {
    seconds: 1.6,
    peak: 0.28,
    voices: [0, 1, 2].flatMap((i): Voice[] =>
      [NOTE_HZ.e4, NOTE_HZ.aSharp3].map((pitchHz, half) => ({
        kind: 'tone',
        wave: 'saw',
        pitchesHz: [pitchHz],
        startSeconds: i * 0.53 + half * 0.26,
        seconds: 0.26,
        level: 1,
        attackSeconds: 0.01,
        releaseSeconds: 0.05,
      })),
    ),
  },
  bossAngered: {
    seconds: 0.8,
    peak: 0.32,
    voices: [
      {
        kind: 'tone',
        wave: 'saw',
        pitchesHz: [70, 140],
        wobble: { timesPerSecond: 23, pitchShare: 0.08 },
        seconds: 0.8,
        level: 1,
        attackSeconds: 0.05,
        releaseSeconds: 0.25,
      },
      { kind: 'noise', keeps: 'low', cutoffsHz: [300, 1200], seconds: 0.8, level: 0.6, attackSeconds: 0.05, releaseSeconds: 0.3 },
    ],
  },
  /** A low crack, and what broke off falling away. */
  bossPartBroken: {
    seconds: 0.5,
    peak: 0.3,
    voices: [
      { kind: 'noise', keeps: 'low', cutoffsHz: [2600, 300], seconds: 0.14, level: 1, decayPerSecond: 22 },
      { kind: 'noise', keeps: 'low', cutoffsHz: [900, 120], startSeconds: 0.07, seconds: 0.43, level: 0.7, decayPerSecond: 7, releaseSeconds: 0.15 },
      { kind: 'tone', wave: 'sine', pitchesHz: [150, 45], seconds: 0.4, level: 0.8, decayPerSecond: 9, releaseSeconds: 0.1 },
    ],
  },
  bossDefeated: {
    seconds: 2.2,
    peak: 0.4,
    voices: [
      ...[3000, 2400, 3400, 2000].map((cutoffHz, i): Voice => ({
        kind: 'noise',
        keeps: 'low',
        cutoffsHz: [cutoffHz, 250],
        startSeconds: i * 0.16,
        seconds: 0.45,
        level: 0.8,
        decayPerSecond: 8,
      })),
      { kind: 'noise', keeps: 'low', cutoffsHz: [900, 90], startSeconds: 0.5, seconds: 1.7, level: 1, decayPerSecond: 1.5, releaseSeconds: 0.8 },
      { kind: 'tone', wave: 'sine', pitchesHz: [90, 35], startSeconds: 0.5, seconds: 1.7, level: 0.9, decayPerSecond: 1.5, releaseSeconds: 0.8 },
    ],
  },
} as const satisfies Record<string, Effect>;

export type EffectName = keyof typeof EFFECTS;
