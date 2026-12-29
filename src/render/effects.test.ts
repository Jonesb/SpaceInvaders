import { describe, expect, it } from 'vitest';
import { STEP_SECONDS } from '../game/config';
import type { GameEvent } from '../game/types';
import { advanceEffects, CUT_IN_SECONDS, MAX_PARTICLES, NO_EFFECTS } from './effects';
import type { Effects } from './effects';

const explosion: GameEvent = { kind: 'explosion', x: 300, y: 200, sizePx: 36 };

function wait(effects: Effects, seconds: number): Effects {
  let current = effects;
  for (let i = 0; i < Math.round(seconds / STEP_SECONDS); i++) {
    current = advanceEffects(current, [], STEP_SECONDS);
  }
  return current;
}

function kindsIn(effects: Effects): Set<string> {
  return new Set(effects.particles.map((particle) => particle.kind));
}

describe('particles', () => {
  it('start where the event happened', () => {
    const { particles } = advanceEffects(NO_EFFECTS, [explosion], STEP_SECONDS);
    expect(kindsIn({ particles, cutInSecondsLeft: 0 })).toEqual(new Set(['flash', 'ring', 'shard']));
    expect(particles.every(({ x, y }) => x === 300 && y === 200)).toBe(true);
  });

  it('end one after another: the flash, then the ring, then the shards', () => {
    const start = advanceEffects(NO_EFFECTS, [explosion], STEP_SECONDS);
    expect(kindsIn(wait(start, 0.3))).toEqual(new Set(['ring', 'shard']));
    expect(kindsIn(wait(start, 0.6))).toEqual(new Set(['shard']));
    expect(wait(start, 0.8).particles).toEqual([]);
  });

  it('fly outwards', () => {
    const start = advanceEffects(NO_EFFECTS, [explosion], STEP_SECONDS);
    const shards = wait(start, 0.5).particles;
    expect(shards.every(({ x, y }) => Math.hypot(x - 300, y - 200) > 20)).toBe(true);
  });

  it('never number more than the limit, and the oldest go first', () => {
    const later: GameEvent = { ...explosion, x: 700 };
    const crowded = advanceEffects(NO_EFFECTS, Array<GameEvent>(100).fill(explosion), STEP_SECONDS);
    expect(crowded.particles).toHaveLength(MAX_PARTICLES);

    const { particles } = advanceEffects(crowded, [later], 0);
    expect(particles).toHaveLength(MAX_PARTICLES);
    expect(particles.at(-1)?.x).toBe(700);
  });
});

describe('a shell burst', () => {
  it('is one ring as wide as its splash, with no flash', () => {
    const burst: GameEvent = { kind: 'shellBurst', x: 300, y: 200, radiusPx: 72 };
    const { particles } = advanceEffects(NO_EFFECTS, [burst], STEP_SECONDS);
    expect(particles).toMatchObject([{ kind: 'ring', x: 300, y: 200, sizePx: 72 }]);
  });
});

describe('collecting a weapon', () => {
  it('is one ring, with no flash', () => {
    const collected: GameEvent = { kind: 'weaponCollected', x: 300, y: 200, weapon: 'arc' };
    const { particles } = advanceEffects(NO_EFFECTS, [collected], STEP_SECONDS);
    expect(particles).toMatchObject([{ kind: 'ring', x: 300, y: 200 }]);
  });
});

describe('boss cut-in', () => {
  it('starts when the boss arrives and ends by itself', () => {
    const start = advanceEffects(NO_EFFECTS, [{ kind: 'bossArrived' }], STEP_SECONDS);
    expect(start.cutInSecondsLeft).toBe(CUT_IN_SECONDS);
    expect(wait(start, CUT_IN_SECONDS - 0.1).cutInSecondsLeft).toBeGreaterThan(0);
    expect(wait(start, CUT_IN_SECONDS + 0.1).cutInSecondsLeft).toBe(0);
  });
});
