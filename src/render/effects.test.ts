import { describe, expect, it } from 'vitest';
import { STEP_SECONDS, WEAPONS } from '../game/config';
import type { GameEvent } from '../game/types';
import {
  advanceEffects,
  coreGlow,
  CUT_IN_SECONDS,
  endFinale,
  FINALE_SECONDS,
  MAX_PARTICLES,
  NO_EFFECTS,
} from './effects';
import type { Effects, Particle } from './effects';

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
    expect(kindsIn({ ...NO_EFFECTS, particles })).toEqual(new Set(['flash', 'ring', 'shard']));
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

describe('a blocked shot', () => {
  it('is only a few sparks that fly back, with no flash', () => {
    const blocked: GameEvent = { kind: 'shotBlocked', x: 600, y: 200 };
    const { particles } = advanceEffects(NO_EFFECTS, [blocked], STEP_SECONDS);
    expect(particles).toHaveLength(3);
    for (const particle of particles) {
      if (particle.kind !== 'spark') throw new Error(`Expected only sparks, but got a ${particle.kind}`);
      expect(particle.velocityXPxPerSecond).toBeLessThan(0);
    }
  });
});

describe('the burst of a mine or a shell', () => {
  it('is a ring and shards, with no flash', () => {
    const burst: GameEvent = { kind: 'ringBurst', x: 600, y: 200 };
    expect(kindsIn(advanceEffects(NO_EFFECTS, [burst], STEP_SECONDS))).toEqual(new Set(['ring', 'shard']));
  });
});

describe('being caught by a web', () => {
  it('is one ring, with no flash', () => {
    const caught: GameEvent = { kind: 'webCaught', x: 300, y: 200 };
    const { particles } = advanceEffects(NO_EFFECTS, [caught], STEP_SECONDS);
    expect(particles).toMatchObject([{ kind: 'ring', x: 300, y: 200 }]);
  });
});

describe('a repaired ship', () => {
  it('shows one small ring', () => {
    const mended: GameEvent = { kind: 'enemyMended', x: 300, y: 200 };
    const { particles } = advanceEffects(NO_EFFECTS, [mended], STEP_SECONDS);
    expect(particles).toMatchObject([{ kind: 'ring', x: 300, y: 200 }]);
  });
});

describe('a broken part of a boss', () => {
  it('goes in an explosion where it was', () => {
    const broken: GameEvent = { kind: 'bossPartBroken', x: 750, y: 240 };
    const { particles } = advanceEffects(NO_EFFECTS, [broken], STEP_SECONDS);
    expect(kindsIn({ ...NO_EFFECTS, particles })).toEqual(new Set(['flash', 'ring', 'shard']));
    expect(particles.every(({ x, y }) => x === 750 && y === 240)).toBe(true);
  });
});

describe('collecting a weapon', () => {
  it('is one ring, with no flash', () => {
    const collected: GameEvent = { kind: 'weaponCollected', x: 300, y: 200, weapon: 'arc' };
    const { particles } = advanceEffects(NO_EFFECTS, [collected], STEP_SECONDS);
    expect(particles).toMatchObject([{ kind: 'ring', x: 300, y: 200 }]);
  });
});

describe('collecting a shield', () => {
  it('is one ring, wider than the one for a weapon, with no flash', () => {
    const collected: GameEvent = { kind: 'shieldCollected', x: 300, y: 200 };
    const { particles } = advanceEffects(NO_EFFECTS, [collected], STEP_SECONDS);
    expect(particles).toMatchObject([{ kind: 'ring', x: 300, y: 200, sizePx: 60 }]);
  });
});

const shotHit: GameEvent = { kind: 'coreHit', x: 720, y: 290, by: 'shot' };
const beamHit: GameEvent = { kind: 'coreHit', x: 720, y: 290, by: 'beam' };
const angered: GameEvent = { kind: 'bossAngered', x: 734, y: 288 };
const defeated: GameEvent = { kind: 'bossDefeated', x: 820, y: 288, core: { x: 734, y: 250 } };

function particlesOf(...events: GameEvent[]): readonly Particle[] {
  return advanceEffects(NO_EFFECTS, events, STEP_SECONDS).particles;
}

function flashesIn(particles: readonly Particle[]): readonly Particle[] {
  return particles.filter((particle) => particle.kind === 'flash');
}

/** Refreshes the core with a shot as often as holding fire does. */
function rapidFire(hits: number, onStep: (effects: Effects) => void): Effects {
  const intervalSteps = Math.round(WEAPONS.pulse.intervalSeconds / STEP_SECONDS);
  let effects = NO_EFFECTS;
  for (let i = 0; i < hits * intervalSteps; i++) {
    effects = advanceEffects(effects, i % intervalSteps === 0 ? [shotHit] : [], STEP_SECONDS);
    onStep(effects);
  }
  return effects;
}

describe('core hits', () => {
  it('look different for a shot, a beam, half health and the last hit, and unlike an ordinary hit', () => {
    const moments: GameEvent[][] = [
      [{ kind: 'hit', x: 720, y: 290 }],
      [shotHit],
      [beamHit],
      [shotHit, angered],
      [shotHit, defeated],
    ];
    const looks = moments.map((events) =>
      particlesOf(...events)
        .map(({ kind, sizePx, colour }) => `${kind} ${sizePx} ${colour}`)
        .sort()
        .join(),
    );
    expect(new Set(looks).size).toBe(moments.length);
  });

  it('throw the sparks of a shot back towards the player', () => {
    const sparks = particlesOf(shotHit).filter((particle) => particle.kind === 'spark');
    expect(sparks).toHaveLength(4);
    for (const { velocityXPxPerSecond: x, velocityYPxPerSecond: y } of sparks) {
      expect(Math.abs(Math.atan2(y, -x))).toBeLessThanOrEqual((50 * Math.PI) / 180);
    }
  });

  it('do not flash for a shot or at half health', () => {
    expect(flashesIn(particlesOf(shotHit))).toEqual([]);
    expect(flashesIn(particlesOf(angered))).toEqual([]);
  });

  it('keep the core at one steady glow during rapid fire, which then fades out', () => {
    const glows = new Set<number>();
    const lastHit = rapidFire(6, (effects) => glows.add(coreGlow(effects)));
    expect(glows).toEqual(new Set([1]));

    const secondsSinceHit = WEAPONS.pulse.intervalSeconds - STEP_SECONDS;
    expect(coreGlow(wait(lastHit, 0.3 - secondsSinceHit))).toBeGreaterThan(0);
    expect(coreGlow(wait(lastHit, 0.35 - secondsSinceHit))).toBe(0);
  });
});

describe('delayed particles', () => {
  it('stay where they are until they start', () => {
    const start = advanceEffects(NO_EFFECTS, [defeated], STEP_SECONDS);
    const isWaiting = (particle: Particle): boolean => particle.ageSeconds < 0;
    const waiting = start.particles.filter(isWaiting);
    expect(waiting.length).toBeGreaterThan(0);

    const positions = (particles: readonly Particle[]): number[][] =>
      particles.map(({ x, y }) => [x, y]);
    const stillWaiting = wait(start, 0.45).particles.filter(isWaiting);
    expect(positions(stillWaiting)).toEqual(positions(waiting.slice(-stillWaiting.length)));

    const moved = wait(start, 0.7).particles.filter(({ kind }) => kind === 'shard').slice(-9);
    expect(moved.every(({ x, y }) => Math.hypot(x - 820, y - 288) > 20)).toBe(true);
  });
});

describe('finale', () => {
  it('starts where the boss was destroyed and is over within 1.3 s', () => {
    const start = advanceEffects(NO_EFFECTS, [shotHit, defeated], STEP_SECONDS);
    expect(start.finale).toEqual({ x: 820, y: 288, secondsLeft: FINALE_SECONDS });
    expect(wait(start, 1.2).finale).toBeDefined();
    expect(wait(start, 1.3)).toEqual(NO_EFFECTS);
  });

  it('flashes twice, at least 0.4 s apart, even when a beam lands the last hit', () => {
    for (const lastHit of [shotHit, beamHit]) {
      const flashes = flashesIn(particlesOf(lastHit, defeated));
      expect(flashes).toHaveLength(2);
      const [first = NaN, second = NaN] = flashes.map(({ ageSeconds }) => -ageSeconds);
      expect(second - first).toBeGreaterThanOrEqual(0.4);
      expect(Math.max(...flashes.map(({ sizePx }) => sizePx))).toBeLessThanOrEqual(120);
    }
  });

  it('begins at the core', () => {
    const [first] = flashesIn(particlesOf(defeated));
    expect(first).toMatchObject({ x: 734, y: 250, ageSeconds: 0 });
  });

  it('leaves nothing behind when it is cut short, and other effects are left alone', () => {
    const finale = wait(advanceEffects(NO_EFFECTS, [defeated], STEP_SECONDS), 0.2);
    expect(endFinale(finale)).toEqual(NO_EFFECTS);

    const others = advanceEffects(NO_EFFECTS, [explosion], STEP_SECONDS);
    expect(endFinale(others)).toBe(others);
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
