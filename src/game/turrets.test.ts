import { describe, expect, it } from 'vitest';
import { hitEnemies } from './collisions';
import { STEP_SECONDS, TURRET } from './config';
import { updateFormation } from './formation';
import type { FormationScene } from './formation';
import { createRun } from './step';
import { inputWith, playSteps, runOf, shotWith, turretWith } from './testHelpers';
import type { Bullet, Enemy, Point, Run } from './types';

const PLAYER_POSITION: Point = { x: 140, y: 288 };

function sceneWith(changes: Partial<FormationScene> = {}): FormationScene {
  return {
    formation: {
      motion: { kind: 'marching', direction: 1 },
      startingCount: 0,
      fireCooldownSeconds: 1,
      diveCooldownSeconds: 1,
    },
    enemies: [],
    waiting: [],
    player: PLAYER_POSITION,
    shots: [],
    seed: 1,
    fireIntervalSeconds: 1,
    marchSpeedScale: 1,
    ...changes,
  };
}

interface Shot {
  readonly stepIndex: number;
  readonly bullet: Bullet;
}

function advance(start: FormationScene, steps: number): { scene: FormationScene; shots: Shot[] } {
  let scene = start;
  const shots: Shot[] = [];
  for (let stepIndex = 0; stepIndex < steps; stepIndex++) {
    const { bullets, ...update } = updateFormation(scene);
    scene = { ...scene, ...update };
    shots.push(...bullets.map((bullet) => ({ stepIndex, bullet })));
  }
  return { scene, shots };
}

/** The bullets from one step of a turret that is ready to fire. */
function readyShots(changes: Partial<Enemy>, player: Point = PLAYER_POSITION): readonly Bullet[] {
  const enemies = [turretWith(0, changes)];
  return updateFormation(sceneWith({ enemies, player })).bullets;
}

describe('movement', () => {
  it('is left along the ground at 60 px/s', () => {
    const { scene } = advance(sceneWith({ enemies: [turretWith(1, { x: 600 })] }), 60);
    expect(scene.enemies).toHaveLength(1);
    expect(scene.enemies[0]?.x).toBeCloseTo(540);
    expect(scene.enemies[0]?.y).toBe(TURRET.yPx);
  });

  it('brings a waiting turret onto the field at x = 980', () => {
    const waiting = [turretWith(1, { x: 1010.5 })];
    const before = advance(sceneWith({ waiting }), 30).scene;
    expect(before).toMatchObject({ enemies: [], waiting: [{ kind: 'turret' }] });
    const { scene } = advance(before, 1);
    expect(scene).toMatchObject({ enemies: [{ kind: 'turret' }], waiting: [] });
  });
});

describe('fire', () => {
  it('starts 1 s after passing x = 940, then comes every 2.4 s', () => {
    const { shots } = advance(sceneWith({ enemies: [turretWith(1, { x: 960.5 })] }), 360);
    expect(shots.map(({ stepIndex }) => stepIndex)).toEqual([79, 223]);
  });

  it('is aimed at the player from the muzzle, at 200 px/s', () => {
    const [bullet] = readyShots({ x: 600 });
    if (bullet === undefined) throw new Error('Expected a bullet');
    expect(bullet.y).toBe(TURRET.yPx - 18);
    expect(Math.hypot(bullet.velocityXPxPerSecond, bullet.velocityYPxPerSecond)).toBeCloseTo(200);
    expect(bullet.velocityXPxPerSecond).toBeLessThan(0);
    expect(bullet.velocityYPxPerSecond / bullet.velocityXPxPerSecond).toBeCloseTo(
      (PLAYER_POSITION.y - bullet.y) / (PLAYER_POSITION.x - bullet.x),
    );
  });

  it('is held while the turret is behind the player', () => {
    expect(readyShots({ x: 399 }, { x: 400, y: 100 })).toEqual([]);
    expect(readyShots({ x: 403 }, { x: 400, y: 100 })).toHaveLength(1);
  });

  it('is held within 120 px of the player, and comes as soon as there is room', () => {
    const near: Point = { x: 500, y: TURRET.yPx - 18 };
    const enemies = [turretWith(0, { x: 600 })];
    const held = advance(sceneWith({ enemies, player: near }), 30);
    expect(held.shots).toEqual([]);

    const { bullets } = updateFormation({ ...held.scene, player: { ...near, x: near.x - 80 } });
    expect(bullets).toHaveLength(1);
  });

  it('uses no random numbers', () => {
    const enemies = [turretWith(STEP_SECONDS, { x: 600 })];
    const { scene, shots } = advance(sceneWith({ enemies }), 1);
    expect(shots).toHaveLength(1);
    expect(scene.seed).toBe(1);
  });
});

describe('a turret', () => {
  it('takes three hits and gives 250 points', () => {
    let enemies: readonly Enemy[] = [turretWith(1)];
    const points = [1, 2, 3].map(() => {
      const hits = hitEnemies(enemies, [shotWith({ y: TURRET.yPx })]);
      enemies = hits.enemies;
      return hits.points;
    });
    expect(points).toEqual([0, 0, 250]);
    expect(enemies).toEqual([]);
  });

  it('leaves on the left without points or a breach, and the wave ends', () => {
    const run: Run = {
      ...createRun(1),
      enemies: [turretWith(1, { x: -21.5 })],
      phase: {
        kind: 'wave',
        waveIndex: 0,
        formation: sceneWith().formation,
        waiting: [],
      },
    };
    const { state, events } = playSteps(run, inputWith(), 2);
    expect(runOf(state)).toMatchObject({ score: 0, enemies: [], phase: { kind: 'intermission' } });
    expect(events).toEqual([]);
  });
});
