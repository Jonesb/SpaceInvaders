import { describe, expect, it } from 'vitest';
import { STEP_SECONDS, WEAPON_ORDER } from '../game/config';
import { levelAt } from '../game/levels';
import { createRun, step } from '../game/step';
import { createTestPlayer, SKILLS } from '../game/testPlayers';
import type { Skill } from '../game/testPlayers';
import type { GameState, Input, NextPhase, Run, WeaponKind } from '../game/types';
import type { EffectName } from './effects';
import { createJukebox, HUM_PEAK } from './jukebox';
import type { SoundOutput } from './jukebox';
import { render } from './library';
import type { SoundName } from './library';
import { samplesIn, SAMPLE_RATE_HZ } from './synth';

const TIMEOUT_MS = 60_000;
/** Longer than any fight here. The one with a coil takes nearly two minutes. */
const MAX_STEPS = 130 * 60;
/** Lets the longest effect and the victory tune play out. */
const STEPS_AFTER_END = 6 * 60;
const STEP_SAMPLES = samplesIn(STEP_SECONDS);

const samplesByName = new Map<SoundName, Float32Array>();

function samplesOf(name: SoundName): Float32Array {
  const samples = samplesByName.get(name) ?? render(name);
  samplesByName.set(name, samples);
  return samples;
}

interface Playing {
  readonly samples: Float32Array;
  readonly playbackRate: number;
  readonly isLoop: boolean;
  /** Counted in samples of this sound. Below 0 while it waits to start. */
  position: number;
}

/** Adds up the sound as the browser does, and keeps the largest sample. */
function createMeter(): { output: SoundOutput; measureStep(): void; peak(): number; heard: Set<EffectName> } {
  let effects: Playing[] = [];
  let music: Playing | undefined;
  let isHumming = false;
  let peak = 0;
  const heard = new Set<EffectName>();
  return {
    heard,
    peak: () => peak,
    measureStep() {
      for (let i = 0; i < STEP_SAMPLES; i++) {
        let sum = music === undefined ? 0 : nextSample(music);
        for (const effect of effects) sum += nextSample(effect);
        // The hum could be at its peak at any time, so it counts as if it always were.
        peak = Math.max(peak, Math.abs(sum) + (isHumming ? HUM_PEAK : 0));
      }
      effects = effects.filter(({ position, samples }) => position < samples.length);
    },
    output: {
      start: () => undefined,
      isRunning: () => true,
      isReady: () => true,
      playEffect({ name, playbackRate }) {
        heard.add(name);
        effects.push({ samples: samplesOf(name), playbackRate, isLoop: false, position: 0 });
      },
      playMusic(next) {
        music =
          next === undefined
            ? undefined
            : {
                samples: samplesOf(next.track),
                playbackRate: 1,
                isLoop: next.followedBy === undefined,
                position: -next.delaySeconds * SAMPLE_RATE_HZ,
              };
      },
      setHum(pitchHz) {
        isHumming = pitchHz !== undefined;
      },
      hold: () => undefined,
      resume: () => undefined,
      setSettings: () => undefined,
    },
  };
}

function nextSample(playing: Playing): number {
  const { samples, playbackRate, isLoop } = playing;
  const { position } = playing;
  playing.position += playbackRate;
  if (isLoop && playing.position >= samples.length) playing.position -= samples.length;
  if (position < 0) return 0;
  const index = Math.floor(position);
  const from = samples[index] ?? 0;
  const to = samples[index + 1] ?? 0;
  return from + (to - from) * (position - index);
}

/** Plays with the given skill, and also charges and fires the beam every 4 s. */
function createInputs(skill: Skill, seed: number): (run: Run, stepIndex: number) => Input {
  const aim = createTestPlayer(skill, seed);
  return (run, stepIndex) => ({ ...aim(run), nextWeapon: false, charge: stepIndex % 240 >= 175 });
}

interface Measurement {
  readonly peak: number;
  readonly heard: ReadonlySet<EffectName>;
  readonly end: GameState;
}

/** Plays with one weapon to the end of the phase, giving the weapon back after every lost life. */
function measure(
  next: NextPhase,
  weapon: WeaponKind,
  skill: Skill,
  seed: number,
  levelIndex = 0,
): Measurement {
  const meter = createMeter();
  const jukebox = createJukebox(meter.output);
  const chooseInput = createInputs(skill, seed);
  const arsenal = { owned: WEAPON_ORDER, selected: weapon };
  const start = createRun(seed, levelIndex);
  // The arc reaches only a short way, so its ship starts close to the enemies.
  const player = { ...start.player, x: weapon === 'arc' ? 420 : start.player.x };
  let state: GameState = {
    kind: 'playing',
    run: {
      ...start,
      player,
      lives: 999,
      arsenal,
      // A shield never drops for certain, so a wave starts with one just in front of the ship.
      pickups: next.kind === 'wave' ? [{ kind: 'shield', x: player.x + 60, y: player.y }] : [],
      phase: { kind: 'intermission', secondsLeft: STEP_SECONDS, next },
    },
  };
  let stepsLeft = MAX_STEPS;
  for (let i = 0; i < stepsLeft; i++) {
    const isOver = state.kind !== 'playing' || (next.kind === 'wave' && i > 1 && state.run.phase.kind === 'intermission');
    if (isOver && stepsLeft === MAX_STEPS) stepsLeft = i + STEPS_AFTER_END;
    if (state.kind === 'playing') {
      state = { kind: 'playing', run: { ...state.run, arsenal } };
      const result = step(state, chooseInput(state.run, i));
      state = result.state;
      jukebox.advance(state, result.events);
    } else {
      jukebox.advance(state, []);
    }
    meter.measureStep();
  }
  return { peak: meter.peak(), heard: meter.heard, end: state };
}

describe('the whole mix never clips', () => {
  it.each(WEAPON_ORDER)('in wave 4 with %s', (weapon) => {
    // A strong player destroys enemies in crowds, and a weak one can lose lives.
    const games = [SKILLS.strong, SKILLS.weak].flatMap((skill) =>
      [1, 2].map((seed) => measure({ kind: 'wave', waveIndex: 3 }, weapon, skill, seed)),
    );
    const heard = games.flatMap((game) => [...game.heard]);
    expect(heard).toEqual(expect.arrayContaining([weapon, 'beam', 'explosion', 'shieldCollected']));
    for (const { peak } of games) expect(peak).toBeLessThanOrEqual(1);
  }, TIMEOUT_MS);

  it('in the wave with mines', () => {
    const { peak, heard } = measure({ kind: 'wave', waveIndex: 0 }, 'pulse', SKILLS.strong, 1, 1);
    expect([...heard]).toEqual(expect.arrayContaining(['ringBurst', 'enemyWarning', 'explosion']));
    expect(peak).toBeLessThanOrEqual(1);
  }, TIMEOUT_MS);

  it('in the waves with webs, snipers and menders', () => {
    // Webs rarely catch a player and menders rarely live to do their work, so these seeds are chosen.
    const games = [
      measure({ kind: 'wave', waveIndex: 2 }, 'arc', SKILLS.average, 2, 2),
      measure({ kind: 'wave', waveIndex: 2 }, 'trident', SKILLS.average, 2, 3),
      measure({ kind: 'wave', waveIndex: 3 }, 'pulse', SKILLS.strong, 1, 3),
    ];
    const heard = games.flatMap((game) => [...game.heard]);
    expect(heard).toEqual(
      expect.arrayContaining(['webCaught', 'enemyBeamFired', 'enemyMended', 'shotBlocked']),
    );
    for (const { peak } of games) expect(peak).toBeLessThanOrEqual(1);
  }, TIMEOUT_MS);

  it('in the waves with a chain, a nest and twins', () => {
    const games = [1, 2, 3].map((waveIndex) =>
      measure({ kind: 'wave', waveIndex }, 'trident', SKILLS.average, 1, 4),
    );
    const heard = games.flatMap((game) => [...game.heard]);
    expect(heard).toEqual(expect.arrayContaining(['enemyWarning', 'enemyCharged', 'explosion']));
    for (const { peak } of games) expect(peak).toBeLessThanOrEqual(1);
  }, TIMEOUT_MS);

  it.each(WEAPON_ORDER)('in the boss fight, to its end, with %s', (weapon) => {
    // The boss does nothing at random, so other seeds give almost the same fight.
    const { peak, heard, end } = measure({ kind: 'boss' }, weapon, SKILLS.strong, 1);
    expect(end.kind).toBe('levelComplete');
    expect([...heard]).toEqual(expect.arrayContaining([weapon, 'beam', 'coreHitBeam', 'bossDefeated']));
    expect(peak).toBeLessThanOrEqual(1);
  }, TIMEOUT_MS);

  it.each([
    ['stinger', 1, ['ringBurst', 'shotBlocked', 'enemyCharged']],
    ['ram', 2, ['enemyWarning', 'shotBlocked', 'enemyCharged']],
    ['reaper', 3, ['enemyWarning', 'enemyCharged', 'hit', 'bossPartBroken', 'bossAngered']],
    ['coil', 4, ['shotBlocked', 'bossAngered']],
  ] as const)('in the fight with a %s, to its end', (kind, levelIndex, itsEffects) => {
    expect(levelAt(levelIndex).boss).toBe(kind);
    // The average player also loses lives.
    for (const skill of [SKILLS.strong, SKILLS.average]) {
      const { peak, heard, end } = measure({ kind: 'boss' }, 'seeker', skill, 1, levelIndex);
      expect(end.kind).toBe('levelComplete');
      expect([...heard]).toEqual(expect.arrayContaining([...itsEffects, 'bossDefeated']));
      expect(peak).toBeLessThanOrEqual(1);
    }
  }, TIMEOUT_MS);
});
