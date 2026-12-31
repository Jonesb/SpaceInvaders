import { describe, expect, it } from 'vitest';
import { createBoss } from '../game/boss';
import { WEAPON_ORDER } from '../game/config';
import { waveAt } from '../game/levels';
import { createRun, createTitle, pause } from '../game/step';
import type { GameEvent, GameState, Phase } from '../game/types';
import { createWave } from '../game/waves';
import { FINALE_SECONDS } from '../render/effects';
import { effectsFor, musicFor } from './soundtrack';

const at = { x: 100, y: 200 };

function playing(phase: Phase): GameState {
  return { kind: 'playing', run: { ...createRun(1), phase } };
}

const { formation, waiting } = createWave(waveAt(0, 1));
const wave = playing({ kind: 'wave', waveIndex: 1, formation, waiting });
const breakBeforeWave = playing({
  kind: 'intermission',
  secondsLeft: 1,
  next: { kind: 'wave', waveIndex: 2 },
});
const breakBeforeBoss = playing({ kind: 'intermission', secondsLeft: 1, next: { kind: 'boss' } });
const boss = playing({ kind: 'boss', boss: createBoss('carrier') });

describe('effects', () => {
  it.each(WEAPON_ORDER)('%s has a sound of its own', (weapon) => {
    expect(effectsFor([{ kind: 'shotFired', ...at, weapon }])).toEqual([weapon]);
  });

  it.each([
    [{ kind: 'beamFired', ...at }, 'beam'],
    [{ kind: 'beamReady', ...at }, 'beamReady'],
    [{ kind: 'weaponSwitched', weapon: 'arc' }, 'weaponSwitched'],
    [{ kind: 'hit', ...at }, 'hit'],
    [{ kind: 'shellBurst', ...at, radiusPx: 72 }, 'shellBurst'],
    [{ kind: 'explosion', ...at, sizePx: 36 }, 'explosion'],
    [{ kind: 'coreHit', ...at, by: 'shot' }, 'coreHit'],
    [{ kind: 'coreHit', ...at, by: 'beam' }, 'coreHitBeam'],
    [{ kind: 'weaponCollected', ...at, weapon: 'arc' }, 'weaponCollected'],
    [{ kind: 'shieldCollected', ...at }, 'shieldCollected'],
    [{ kind: 'playerLost', ...at }, 'playerLost'],
    [{ kind: 'waveStarted', waveIndex: 0 }, 'waveStarted'],
    [{ kind: 'enemyWarning', ...at }, 'enemyWarning'],
    [{ kind: 'enemyCharged', ...at }, 'enemyCharged'],
    [{ kind: 'shotBlocked', ...at }, 'shotBlocked'],
    [{ kind: 'ringBurst', ...at }, 'ringBurst'],
    [{ kind: 'webCaught', ...at }, 'webCaught'],
    [{ kind: 'enemyMended', ...at }, 'enemyMended'],
    [{ kind: 'enemyBeamFired', ...at }, 'enemyBeamFired'],
    [{ kind: 'bossArrived' }, 'bossArrived'],
    [{ kind: 'bossAngered', ...at }, 'bossAngered'],
    [{ kind: 'bossPartBroken', ...at }, 'bossPartBroken'],
    [{ kind: 'bossDefeated', ...at, core: at }, 'bossDefeated'],
  ] as const satisfies readonly (readonly [GameEvent, string])[])('$0.kind plays %s', (event, effect) => {
    expect(effectsFor([event])).toEqual([effect]);
  });

  it('leave out the core hit that defeats the boss', () => {
    const events: GameEvent[] = [
      { kind: 'shotFired', ...at, weapon: 'pulse' },
      { kind: 'coreHit', ...at, by: 'beam' },
      { kind: 'bossDefeated', ...at, core: at },
    ];
    expect(effectsFor(events)).toEqual(['pulse', 'bossDefeated']);
  });
});

describe('music', () => {
  it.each([
    ['the title', createTitle(1), 'calm'],
    ['a wave', wave, 'waves'],
    ['the break before a wave', breakBeforeWave, 'waves'],
    ['the boss', boss, 'boss'],
  ] as const)('on %s loops at once', (_, state, track) => {
    expect(musicFor(state)).toEqual({ track, delaySeconds: 0, followedBy: undefined });
  });

  it('is silent in the break before the boss', () => {
    expect(musicFor(breakBeforeBoss)).toBeUndefined();
  });

  it.each([
    ['level', { kind: 'levelComplete', run: createRun(1) }],
    ['victory', { kind: 'victory', score: 1, seed: 1 }],
  ] as const satisfies readonly (readonly [string, GameState])[])('after a %s waits for the explosion, plays once and turns calm', (_, state) => {
    expect(musicFor(state)).toEqual({
      track: 'victory',
      delaySeconds: FINALE_SECONDS,
      followedBy: 'calm',
    });
  });

  it('after a game over plays once and turns calm', () => {
    expect(musicFor({ kind: 'gameOver', score: 1, seed: 1, levelIndex: 0 })).toEqual({
      track: 'gameOver',
      delaySeconds: 0,
      followedBy: 'calm',
    });
  });

  it.each([wave, breakBeforeWave, breakBeforeBoss, boss])('stays the same while paused', (state) => {
    expect(musicFor(pause(state))).toEqual(musicFor(state));
  });
});
