import { describe, expect, it } from 'vitest';
import { bossHull, corePlace, createBoss, hitBoss, isPlayerTouchingBoss } from './boss';
import { BOSSES, FIELD, QUEEN, WEAPON_ORDER, WEAPONS } from './config';
import { createPlayer } from './player';
import { createRun, step } from './step';
import { arrived as atItsPlace, beamAt, bulletAt, followBoss, inputWith, playSteps, runOf, shotWith } from './testHelpers';
import type { Beam, Boss, Run } from './types';

const arrived: Boss = atItsPlace(createBoss('queen'));
const [, body] = QUEEN.hull;
const core = corePlace(arrived);
const coreFrontX = core.x - core.size.widthPx / 2;
const shotAtCore = shotWith({ x: coreFrontX, y: core.y });
const beamAtCore = beamAt(coreFrontX, core.y);

describe('damage', () => {
  it('is 1 for a shot and 8 for a beam that reach the core', () => {
    expect(hitBoss(arrived, [shotAtCore])).toMatchObject({
      boss: { health: BOSSES.queen.health - 1 },
      projectiles: [],
      events: [{ kind: 'coreHit', by: 'shot' }],
    });
    expect(hitBoss(arrived, [beamAtCore])).toMatchObject({
      boss: { health: BOSSES.queen.health - 8 },
      events: [{ kind: 'coreHit', by: 'beam' }],
    });
  });

  it.each([
    ['pulse', 1],
    ['trident', 1],
    ['rail', 7],
    ['seeker', 2],
    ['burst', 4],
    ['arc', 3],
  ] as const)('is, for %s, %i', (weapon, damage) => {
    const { boss, projectiles } = hitBoss(arrived, [{ ...shotAtCore, weapon }]);
    expect(boss.health).toBe(BOSSES.queen.health - damage);
    expect(projectiles).toEqual([]);
  });

  it('is nothing when the hull stops the shot', () => {
    const shotAtHull = shotWith({ x: arrived.x + body.offsetXPx - body.widthPx / 2, y: arrived.y + 80 });
    const result = hitBoss(arrived, [shotAtHull]);
    expect(result.boss.health).toBe(BOSSES.queen.health);
    expect(result.projectiles).toEqual([]);
    expect(result.events).toEqual([]);
  });

  it('leaves shots that miss, and the boss\'s own bullets, alone', () => {
    const miss = shotWith({ x: arrived.x, y: arrived.y + 200 });
    const bullet = bulletAt(core.x, core.y);
    expect(hitBoss(arrived, [miss, bullet]).projectiles).toEqual([miss, bullet]);
  });
});

describe('half health', () => {
  const withHealth = (health: number): Boss => ({ ...arrived, health });

  it('is announced at the core by the shot that reaches it', () => {
    expect(hitBoss(withHealth(61), [shotAtCore]).events).toMatchObject([
      { kind: 'coreHit', by: 'shot' },
      { kind: 'bossAngered', x: core.x, y: core.y },
    ]);
  });

  it('is announced by a beam that goes past it', () => {
    const { boss, events } = hitBoss(withHealth(64), [beamAtCore]);
    expect(boss.health).toBe(56);
    expect(events).toMatchObject([
      { kind: 'coreHit', by: 'beam' },
      { kind: 'bossAngered', x: core.x, y: core.y },
    ]);
  });

  it('is announced once when two hits land on the same step', () => {
    const { events } = hitBoss(withHealth(61), [shotAtCore, beamAtCore]);
    expect(events.map((event) => event.kind)).toEqual(['coreHit', 'coreHit', 'bossAngered']);
  });

  it('is not announced before it, after it, or by the last hit', () => {
    for (const health of [62, 60, 1]) {
      expect(hitBoss(withHealth(health), [shotAtCore]).events).toMatchObject([{ kind: 'coreHit' }]);
    }
  });

  it('is not announced when the same step takes the boss from above it to destroyed', () => {
    const { boss, events } = hitBoss(withHealth(61), Array<Beam>(8).fill(beamAtCore));
    expect(boss.health).toBe(0);
    expect(events.map((event) => event.kind)).not.toContain('bossAngered');
  });
});

/** Each with its core open. */
const targets: readonly { boss: Boss; aimAbovePx: number }[] = [
  { boss: arrived, aimAbovePx: 0 },
  {
    boss: { ...atItsPlace(createBoss('stinger')), act: { step: 'attacking', seconds: 0.25 } },
    aimAbovePx: 0,
  },
  // Its head is in the way of the largest shots, unless they come in a little above the middle.
  { boss: { ...atItsPlace(createBoss('ram')), act: { step: 'resting', seconds: 1 } }, aimAbovePx: 10 },
  {
    boss: { ...atItsPlace(createBoss('reaper')), armHealth: { upper: 0, lower: 25 } },
    aimAbovePx: 0,
  },
  // The gap in its ring faces the shots.
  { boss: { ...atItsPlace(createBoss('coil')), gapRadians: Math.PI }, aimAbovePx: 0 },
];

describe.each(targets.map((target) => ({ ...target, kind: target.boss.kind })))('in a run, a $kind', ({ boss, aimAbovePx }) => {
  const { health } = BOSSES[boss.kind];
  const target = corePlace(boss);

  it.each(WEAPON_ORDER)('is hurt by a %s shot from in front of its core', (weapon) => {
    const x = target.x - target.size.widthPx / 2 - 150;
    const run: Run = {
      ...createRun(1),
      projectiles: [shotWith({ weapon, x, y: target.y - aimAbovePx })],
      phase: { kind: 'boss', boss },
    };
    const { state } = playSteps(run, inputWith(), 30);
    expect(runOf(state).phase).toMatchObject({ boss: { health: health - WEAPONS[weapon].damage } });
  });

  it('announces its half health once, at its core', () => {
    const hurt: Boss = { ...boss, health: health / 2 + 1 };
    const shot = shotWith({ x: target.x, y: target.y });
    expect(hitBoss(hurt, [shot, shot]).events).toMatchObject([
      { kind: 'coreHit' },
      { kind: 'coreHit' },
      { kind: 'bossAngered', x: target.x, y: target.y },
    ]);
  });

  it('gives 5,000 points for the last hit, and says where its core was', () => {
    const run: Run = {
      ...createRun(1),
      projectiles: [shotWith({ x: target.x - 12, y: target.y })],
      phase: { kind: 'boss', boss: { ...boss, health: 1 } },
    };
    const { state, events } = step({ kind: 'playing', run }, inputWith());
    expect(state).toMatchObject({ kind: 'levelComplete', run: { score: 5000 } });
    const defeat = events.find((event) => event.kind === 'bossDefeated');
    expect((defeat?.core.x ?? NaN) - (defeat?.x ?? NaN)).toBeCloseTo(target.x - boss.x);
    expect((defeat?.core.y ?? NaN) - (defeat?.y ?? NaN)).toBeCloseTo(target.y - boss.y);
  });
});

/** What is in front of an open core, at a height where a beam touches both. */
const guards: readonly { guard: string; boss: Boss; offsetYPx: number; nearestPx: number; armHealth?: object }[] = [
  { guard: 'crown of a queen', boss: arrived, offsetYPx: -30, nearestPx: 116 },
  {
    guard: 'open claw of a stinger',
    boss: { ...atItsPlace(createBoss('stinger')), act: { step: 'attacking', seconds: 1 } },
    offsetYPx: -20,
    nearestPx: 132,
  },
  {
    guard: 'head of a ram',
    boss: { ...atItsPlace(createBoss('ram')), act: { step: 'resting', seconds: 1 } },
    offsetYPx: -45,
    nearestPx: 76,
  },
  {
    guard: 'last arm of a reaper',
    boss: { ...atItsPlace(createBoss('reaper')), armHealth: { upper: 0, lower: 25 } },
    offsetYPx: 40,
    nearestPx: 130,
    armHealth: { upper: 0, lower: 17 },
  },
];

it.each(guards)('a beam never skips the $guard, from however close it is fired', ({ boss, offsetYPx, nearestPx, armHealth }) => {
  const start = createRun(1);
  const bossAfterBeamFrom = (distancePx: number): Boss | undefined => {
    const player = { ...start.player, x: boss.x - distancePx, y: boss.y + offsetYPx, chargedSeconds: 1 };
    const { state } = playSteps({ ...start, player, phase: { kind: 'boss', boss } }, inputWith(), 25);
    const { phase, lives, projectiles } = runOf(state);
    expect([lives, projectiles.filter(({ kind }) => kind === 'beam')]).toEqual([3, []]);
    return phase.kind === 'boss' ? phase.boss : undefined;
  };
  for (let distancePx = nearestPx; distancePx < 320; distancePx += 4) {
    expect(bossAfterBeamFrom(distancePx)).toMatchObject({
      health: boss.health,
      ...(armHealth === undefined ? {} : { armHealth }),
    });
  }
});

it.each(targets.map(({ boss }) => boss.kind))('a %s enters from the right without firing, then stops', (kind) => {
  const { spawnXPx, holdXPx, arrivalSpeedPxPerSecond } = BOSSES[kind];
  const start = createBoss(kind);
  for (const { x, size } of [corePlace(start), ...bossHull(start)]) {
    expect(x - size.widthPx / 2).toBeGreaterThan(FIELD.widthPx);
  }
  const steps = Math.ceil(((spawnXPx - holdXPx) / arrivalSpeedPxPerSecond) * 60);
  const { path, volleys, shells, released, events } = followBoss(start, steps);
  expect(path.at(-2)?.x).toBeGreaterThan(holdXPx);
  expect(path.at(-1)).toEqual({ ...start, x: holdXPx });
  expect([volleys, shells, released, events]).toEqual([[], [], [], []]);
});

describe('in a run', () => {
  it('knows where the player is', () => {
    const ram = atItsPlace(createBoss('ram'));
    const heightAfter = (playerY: number): number => {
      const start = createRun(1);
      const run: Run = { ...start, player: { ...start.player, y: playerY }, phase: { kind: 'boss', boss: ram } };
      const { phase } = runOf(playSteps(run, inputWith(), 20).state);
      return phase.kind === 'boss' ? phase.boss.y : NaN;
    };
    expect(heightAfter(200)).toBeLessThan(ram.y);
    expect(heightAfter(400)).toBeGreaterThan(ram.y);
  });

  it('a seeker turns towards the core', () => {
    const run: Run = {
      ...createRun(1),
      // From above, her crown would stop it.
      projectiles: [shotWith({ weapon: 'seeker', x: 300, y: core.y + 150 })],
      phase: { kind: 'boss', boss: arrived },
    };
    const { state } = playSteps(run, inputWith(), 90);
    expect(runOf(state).phase).toMatchObject({ boss: { health: BOSSES.queen.health - 2 } });
  });

  const lastHit: Run = {
    ...createRun(1),
    score: 1000,
    projectiles: [{ ...shotAtCore, x: coreFrontX - 12 }],
    phase: { kind: 'boss', boss: { ...arrived, health: 1 } },
  };

  it('gives 5,000 points and ends the level when the last hit lands', () => {
    const { state, events } = step({ kind: 'playing', run: lastHit }, inputWith());
    expect(state).toMatchObject({ kind: 'levelComplete', run: { score: 6000 } });
    expect(events.map((event) => event.kind)).toEqual(['coreHit', 'bossDefeated']);
  });

  it('costs a life to touch, except while invulnerable', () => {
    const touching = { ...createPlayer(), x: arrived.x, y: arrived.y };
    expect(isPlayerTouchingBoss(touching, arrived)).toBe(true);
    expect(isPlayerTouchingBoss({ ...touching, invulnerableSeconds: 1 }, arrived)).toBe(false);

    const run: Run = { ...lastHit, projectiles: [], player: touching };
    expect(step({ kind: 'playing', run }, inputWith()).state).toMatchObject({ run: { lives: 2 } });
  });
});
