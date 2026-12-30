import { describe, expect, it } from 'vitest';
import { bossCore, createBoss, hitBoss, isPlayerTouchingBoss, updateBoss } from './boss';
import { BOSS, FIELD, WEAPON_ORDER, WEAPONS } from './config';
import { levelAt } from './levels';
import { createPlayer } from './player';
import { createRun, step } from './step';
import { inputWith, playSteps, runOf, shotWith } from './testHelpers';
import type { Beam, Boss, Bullet, Run } from './types';

const { bossAttack } = levelAt(0);
const PLAYER_POSITION = { x: 140, y: 420 };
const arrived: Boss = { ...createBoss(), x: BOSS.arrivalXPx };
const core = bossCore(arrived);
const coreFrontX = core.x - BOSS.core.widthPx / 2;
const shotAtCore = shotWith({ x: coreFrontX, y: core.y });
const beamAtCore: Beam = { kind: 'beam', volleyId: 0, x: coreFrontX, y: core.y, hitEnemyIds: [] };

function advance(start: Boss, steps: number): { boss: Boss; ys: number[]; volleys: (readonly Bullet[])[] } {
  let boss = start;
  const ys: number[] = [];
  const volleys: (readonly Bullet[])[] = [];
  for (let i = 0; i < steps; i++) {
    const update = updateBoss(boss, PLAYER_POSITION, bossAttack);
    boss = update.boss;
    ys.push(boss.y);
    if (update.bullets.length > 0) volleys.push(update.bullets);
  }
  return { boss, ys, volleys };
}

describe('movement', () => {
  it('enters from the right without firing, then stops', () => {
    expect(createBoss().x - BOSS.hull.widthPx / 2).toBeGreaterThan(FIELD.widthPx);
    const { boss, volleys } = advance(createBoss(), 142);
    expect(boss.x).toBe(BOSS.arrivalXPx);
    expect(volleys).toEqual([]);
  });

  it('drifts up and down inside the play area', () => {
    const { ys } = advance(arrived, 1200);
    expect(Math.min(...ys)).toBe(FIELD.playTopPx + BOSS.hull.heightPx / 2);
    expect(Math.max(...ys)).toBe(FIELD.playBottomPx - BOSS.hull.heightPx / 2);
  });
});

describe('fire', () => {
  it('is a five-bullet fan every 1.6 s at first', () => {
    const { volleys } = advance(arrived, 96 * 3);
    expect(volleys.map((volley) => volley.length)).toEqual([5, 5, 5]);
    expect(volleys[0]?.every((bullet) => bullet.velocityXPxPerSecond < 0)).toBe(true);
  });

  it('comes every 1.1 s with an extra aimed shot from half health', () => {
    const angry: Boss = { ...arrived, health: BOSS.health / 2, fireCooldownSeconds: 1.1 };
    const { volleys } = advance(angry, 66 * 3);
    expect(volleys.map((volley) => volley.length)).toEqual([6, 6, 6]);
    const aimed = volleys[0]?.at(-1);
    if (aimed === undefined) throw new Error('Expected an aimed shot');
    expect(aimed.velocityYPxPerSecond / aimed.velocityXPxPerSecond).toBeCloseTo(
      (PLAYER_POSITION.y - aimed.y) / (PLAYER_POSITION.x - aimed.x),
    );
  });
});

describe('damage', () => {
  it('is 1 for a shot and 8 for a beam that reach the core', () => {
    expect(hitBoss(arrived, [shotAtCore])).toMatchObject({
      boss: { health: BOSS.health - 1 },
      projectiles: [],
      events: [{ kind: 'coreHit', by: 'shot' }],
    });
    expect(hitBoss(arrived, [beamAtCore])).toMatchObject({
      boss: { health: BOSS.health - 8 },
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
    expect(boss.health).toBe(BOSS.health - damage);
    expect(projectiles).toEqual([]);
  });

  it('is nothing when the hull stops the shot', () => {
    const shotAtHull = shotWith({ x: arrived.x - BOSS.hull.widthPx / 2, y: arrived.y + 80 });
    const result = hitBoss(arrived, [shotAtHull]);
    expect(result.boss.health).toBe(BOSS.health);
    expect(result.projectiles).toEqual([]);
    expect(result.events).toEqual([]);
  });

  it('leaves shots that miss, and the boss\'s own bullets, alone', () => {
    const miss = shotWith({ x: arrived.x, y: arrived.y + 200 });
    const [bullet] = advance(arrived, 96).volleys[0] ?? [];
    if (bullet === undefined) throw new Error('Expected a bullet');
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

describe('in a run', () => {
  it.each(WEAPON_ORDER)('a %s shot reaches the core from in front of it', (weapon) => {
    const run: Run = {
      ...createRun(1),
      projectiles: [shotWith({ weapon, x: coreFrontX - 150, y: core.y })],
      phase: { kind: 'boss', boss: arrived },
    };
    const { state } = playSteps(run, inputWith(), 30);
    expect(runOf(state).phase).toMatchObject({
      boss: { health: BOSS.health - WEAPONS[weapon].damage },
    });
  });

  it('a seeker turns towards the core', () => {
    const run: Run = {
      ...createRun(1),
      projectiles: [shotWith({ weapon: 'seeker', x: 300, y: core.y - 150 })],
      phase: { kind: 'boss', boss: arrived },
    };
    const { state } = playSteps(run, inputWith(), 90);
    expect(runOf(state).phase).toMatchObject({ boss: { health: BOSS.health - 2 } });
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
