import { describe, expect, it } from 'vitest';
import { createBoss } from '../game/boss';
import { BEAM } from '../game/config';
import { createRun, createTitle, pause } from '../game/step';
import type { GameEvent, GameState, Run } from '../game/types';
import { FINALE_SECONDS } from '../render/effects';
import { createJukebox } from './jukebox';
import type { Jukebox, SoundOutput } from './jukebox';
import type { SoundName } from './library';

/** A stand-in for the browser that keeps a list of what it was told to do. */
interface FakeOutput extends SoundOutput {
  /** What was called since the last time this was asked. */
  calls(): string[];
  /** Whether the browser accepts the key press or click as permission. */
  isAllowed: boolean;
  readonly missing: Set<SoundName>;
}

function createFakeOutput(): FakeOutput {
  let calls: string[] = [];
  let isStarted = false;
  let isRunning = false;
  const fake: FakeOutput = {
    isAllowed: true,
    missing: new Set(),
    calls() {
      const all = calls;
      calls = [];
      return all;
    },
    start() {
      isStarted = true;
    },
    isRunning: () => isRunning,
    isReady: (name) => isStarted && !fake.missing.has(name),
    playEffect({ name }) {
      calls.push(`effect ${name}`);
    },
    playMusic(music) {
      const delay = music?.delaySeconds ? ` in ${music.delaySeconds.toFixed(2)}` : '';
      calls.push(`music ${music?.track ?? 'none'}${delay}`);
    },
    setHum(pitchHz) {
      calls.push(`hum ${pitchHz?.toFixed(0) ?? 'off'}`);
    },
    hold() {
      isRunning = false;
      calls.push('hold');
    },
    resume() {
      if (isStarted && fake.isAllowed) isRunning = true;
      calls.push('resume');
    },
    setSettings() {
      throw new Error('The jukebox leaves the settings alone');
    },
  };
  return fake;
}

const title = createTitle(1);
const run = createRun(1);
const wave: GameState = { kind: 'playing', run };
const boss: GameState = { kind: 'playing', run: { ...run, phase: { kind: 'boss', boss: createBoss('carrier') } } };
const beforeBoss: GameState = {
  kind: 'playing',
  run: { ...run, phase: { kind: 'intermission', secondsLeft: 1, next: { kind: 'boss' } } },
};
const levelComplete: GameState = { kind: 'levelComplete', run };
const victory: GameState = { kind: 'victory', score: 1, seed: 1 };
const gameOver: GameState = { kind: 'gameOver', score: 1, seed: 1, levelIndex: 0 };
const shot: GameEvent = { kind: 'shotFired', x: 0, y: 0, weapon: 'pulse' };
const explosion: GameEvent = { kind: 'explosion', x: 0, y: 0, sizePx: 36 };

function charging(share: number): GameState {
  const charged: Run = {
    ...run,
    player: { ...run.player, chargedSeconds: BEAM.chargeSeconds * share },
  };
  return { kind: 'playing', run: charged };
}

function setUp(): { output: FakeOutput; jukebox: Jukebox } {
  const output = createFakeOutput();
  return { output, jukebox: createJukebox(output) };
}

/** In a wave, with the music playing and nothing left in the list of calls. */
function setUpInWave(): { output: FakeOutput; jukebox: Jukebox } {
  const { output, jukebox } = setUp();
  jukebox.unlock();
  jukebox.advance(wave, []);
  output.calls();
  return { output, jukebox };
}

function advance(jukebox: Jukebox, state: GameState, steps: number): void {
  for (let i = 0; i < steps; i++) jukebox.advance(state, []);
}

describe('before the browser allows sound', () => {
  it('drops effects, and does not play them later', () => {
    const { output, jukebox } = setUp();
    jukebox.advance(wave, [shot]);
    expect(output.calls()).not.toContain('effect pulse');

    jukebox.unlock();
    advance(jukebox, wave, 60);
    expect(output.calls()).not.toContain('effect pulse');
    jukebox.advance(wave, [shot]);
    expect(output.calls()).toEqual(['effect pulse']);
  });

  it('drops effects while a refused start waits, and asks again on the next key press', () => {
    const { output, jukebox } = setUp();
    output.isAllowed = false;
    jukebox.unlock();
    jukebox.advance(wave, [shot]);
    expect(output.calls()).not.toContain('effect pulse');

    output.isAllowed = true;
    jukebox.unlock();
    jukebox.advance(wave, [shot]);
    expect(output.calls()).toEqual(['resume', 'effect pulse']);
  });

  it('starts the music for the current screen once sound is allowed', () => {
    const { output, jukebox } = setUp();
    advance(jukebox, title, 100);
    expect(output.calls()).not.toContain('music calm');
    jukebox.unlock();
    advance(jukebox, title, 2);
    expect(output.calls().filter((call) => call.startsWith('music'))).toEqual(['music calm']);
  });
});

describe('music', () => {
  it('changes with the screen and is otherwise left alone', () => {
    const { output, jukebox } = setUp();
    jukebox.unlock();
    output.calls();
    for (const state of [title, wave, beforeBoss, boss, gameOver, wave]) advance(jukebox, state, 5);
    expect(output.calls()).toEqual([
      'music calm',
      'music waves',
      'music none',
      'music boss',
      'music gameOver',
      'music waves',
    ]);
  });

  it('for a victory waits until the finale is over', () => {
    const { output, jukebox } = setUpInWave();
    advance(jukebox, victory, 100);
    expect(output.calls()).toEqual([`music victory in ${FINALE_SECONDS.toFixed(2)}`]);
  });

  it('starts at the last summary, and does not start again when that becomes the victory', () => {
    const { output, jukebox } = setUpInWave();
    advance(jukebox, levelComplete, 100);
    advance(jukebox, victory, 100);
    expect(output.calls()).toEqual([`music victory in ${FINALE_SECONDS.toFixed(2)}`]);
  });

  it('that is not ready stops the old track, and starts when it arrives', () => {
    const { output, jukebox } = setUpInWave();
    output.missing.add('boss');
    advance(jukebox, boss, 10);
    expect(output.calls()).toEqual(['music none']);
    output.missing.clear();
    advance(jukebox, boss, 10);
    expect(output.calls()).toEqual(['music boss']);
  });

  it('that arrives late waits only for what is left of its delay', () => {
    const { output, jukebox } = setUpInWave();
    output.missing.add('calm');
    advance(jukebox, victory, 30);
    output.missing.clear();
    advance(jukebox, victory, 1);
    expect(output.calls()).toEqual(['music none', `music victory in ${(FINALE_SECONDS - 0.5).toFixed(2)}`]);
  });
});

describe('effects', () => {
  it('are limited when they come in crowds', () => {
    const { output, jukebox } = setUpInWave();
    jukebox.advance(wave, [explosion, explosion, shot]);
    jukebox.advance(wave, [explosion]);
    expect(output.calls()).toEqual(['effect explosion', 'effect pulse']);
  });

  it('that are not ready are dropped', () => {
    const { output, jukebox } = setUpInWave();
    output.missing.add('pulse');
    jukebox.advance(wave, [shot]);
    output.missing.clear();
    advance(jukebox, wave, 10);
    expect(output.calls()).toEqual([]);
  });
});

describe('pausing', () => {
  it('holds all sound once, and carries on without starting the music again', () => {
    const { output, jukebox } = setUpInWave();
    advance(jukebox, pause(wave), 5);
    expect(output.calls()).toEqual(['hold']);
    advance(jukebox, wave, 5);
    expect(output.calls()).toEqual(['resume']);
  });

  it('is not undone by a key press', () => {
    const { output, jukebox } = setUpInWave();
    advance(jukebox, pause(wave), 1);
    jukebox.unlock();
    expect(output.isRunning()).toBe(false);
    expect(output.calls()).not.toContain('resume');
  });
});

describe('losing focus', () => {
  it('holds sound at once on the title, and carries on when focus returns', () => {
    const { output, jukebox } = setUp();
    jukebox.unlock();
    jukebox.advance(title, []);
    output.calls();
    jukebox.setFocused(false);
    expect(output.calls()).toEqual(['hold']);
    advance(jukebox, title, 5);
    expect(output.calls()).toEqual([]);

    jukebox.setFocused(true);
    jukebox.advance(title, []);
    expect(output.calls()).toEqual(['resume']);
  });

  it('keeps a run silent after focus returns, until it carries on', () => {
    const { output, jukebox } = setUpInWave();
    jukebox.setFocused(false);
    jukebox.setFocused(true);
    advance(jukebox, pause(wave), 5);
    expect(output.calls()).toEqual(['hold']);
    jukebox.advance(wave, []);
    expect(output.calls()).toEqual(['resume']);
  });
});

describe('the hum of a charging beam', () => {
  it('rises with the charge and stops on release', () => {
    const { output, jukebox } = setUpInWave();
    for (const share of [0.001, 0.5, 1, 1]) jukebox.advance(charging(share), []);
    jukebox.advance(wave, []);
    expect(output.calls()).toEqual(['hum 110', 'hum 220', 'hum 440', 'hum off']);
  });

  it('stops for a pause, and comes back if the charge is still held', () => {
    const { output, jukebox } = setUpInWave();
    jukebox.advance(charging(0.5), []);
    jukebox.advance(pause(charging(0.5)), []);
    jukebox.advance(charging(0.5), []);
    expect(output.calls()).toEqual(['hum 220', 'hum off', 'hold', 'resume', 'hum 220']);
  });

  it('stops when the run ends', () => {
    const { output, jukebox } = setUpInWave();
    jukebox.advance(charging(0.5), []);
    jukebox.advance(gameOver, []);
    expect(output.calls()).toContain('hum off');
  });
});
