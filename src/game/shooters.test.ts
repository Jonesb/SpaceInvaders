import { describe, expect, it } from 'vitest';
import { updateFormation } from './formation';
import type { FormationScene, FormationUpdate } from './formation';
import { createRun } from './step';
import { enemyWith, follow, inputWith, playSteps } from './testHelpers';
import type { Point, Run } from './types';
import { createWave } from './waves';

function sceneOf(rows: Parameters<typeof createWave>[0]['rows']): FormationScene {
  const { enemies, waiting, formation } = createWave({
    rows,
    flights: [],
    turretDelaysSeconds: [],
    solos: [],
    fireIntervalSeconds: 1,
  });
  return {
    enemies,
    waiting,
    formation,
    player: { x: 140, y: 288 },
    seed: 1,
    fireIntervalSeconds: 1,
    marchSpeedScale: 1,
  };
}

function advance(start: FormationScene, steps: number): FormationUpdate[] {
  let scene = start;
  return Array.from({ length: steps }, () => {
    const update = updateFormation(scene);
    scene = { ...scene, ...update };
    return update;
  });
}

describe('a bombardier', () => {
  const bombardier = enemyWith({ kind: 'bombardier', x: 700, y: 200 });

  it('waits 1.6 s, swells for 0.55 s, fires, rests for 0.6 s and starts again', () => {
    const { path, events, shots } = follow(bombardier, 96 + 33 + 36 + 96);
    const stepsOf = path.map(({ act }) => act.step);
    expect(stepsOf.indexOf('warning')).toBe(95);
    expect(stepsOf.indexOf('resting')).toBe(95 + 33);
    expect(stepsOf.indexOf('waiting', 95 + 33)).toBe(95 + 33 + 36);
    expect(events).toEqual(
      [95, 95 + 33 + 36 + 96].map((stepIndex) => ({
        stepIndex,
        event: { kind: 'enemyWarning', x: 700, y: 200 },
      })),
    );
    expect(shots.map(({ stepIndex }) => stepIndex)).toEqual(Array(5).fill(95 + 33));
  });

  it('fires 5 bullets 15 degrees apart to the left, at 220 px/s from its horn', () => {
    const bullets = follow(bombardier, 96 + 33).shots.map(({ bullet }) => bullet);
    expect(bullets).toHaveLength(5);
    bullets.forEach(({ x, y, velocityXPxPerSecond, velocityYPxPerSecond }, i) => {
      expect({ x, y }).toEqual({ x: 674, y: 200 });
      expect(Math.hypot(velocityXPxPerSecond, velocityYPxPerSecond)).toBeCloseTo(220);
      const degrees = (Math.atan2(-velocityYPxPerSecond, -velocityXPxPerSecond) * 180) / Math.PI;
      expect(degrees).toBeCloseTo(-30 + i * 15);
    });
  });

  it('starts its cycle when the formation has arrived, and marches with it', () => {
    const updates = advance(sceneOf([['bombardier', 'gap', 'gap', 'gap']]), 240);
    const arrival = updates.findIndex(({ formation }) => formation.motion.kind === 'marching');
    const warning = updates.findIndex(({ events }) => events.length > 0);
    expect(arrival).toBeGreaterThan(0);
    expect(warning).toBe(arrival + 95);
    const ys = updates.slice(arrival).map(({ enemies }) => enemies[0]?.y);
    expect(new Set(ys).size).toBeGreaterThan(100);
  });

  it('takes turns with its neighbours, half a second apart', () => {
    const updates = advance(sceneOf([['bombardier', 'bombardier', 'bombardier', 'gap']]), 300);
    const volleys = updates.flatMap(({ bullets }, i) => (bullets.length === 5 ? [i] : []));
    const [first = NaN] = volleys;
    expect(volleys).toEqual([first, first + 30, first + 60]);
  });

  it('leaves the ordinary fire of its row to the ship behind', () => {
    const updates = advance(sceneOf([['bombardier', 'drone', 'gap', 'gap']]), 160);
    const single = updates.flatMap(({ bullets, enemies }) =>
      bullets.length === 1 ? [{ bullet: bullets[0], drone: enemies[1] }] : [],
    );
    expect(single.length).toBeGreaterThan(0);
    for (const { bullet, drone } of single) expect(bullet?.x).toBeCloseTo(drone?.x ?? NaN);
  });
});

describe('beating the fan of a bombardier', () => {
  /** Whether a ship that holds this position is hit by one fan. */
  function isHitAt({ x, y }: Point): boolean {
    const run = createRun(1);
    const { shots } = follow(enemyWith({ kind: 'bombardier', x: 700, y: 288 }), 96 + 33);
    const start: Run = {
      ...run,
      player: { ...run.player, x, y },
      projectiles: shots.map(({ bullet }) => bullet),
      phase: { kind: 'intermission', secondsLeft: 9, next: { kind: 'boss' } },
    };
    return playSteps(start, inputWith(), 300).events.some(({ kind }) => kind === 'playerLost');
  }

  it('is possible from far away, where the gaps are wide', () => {
    expect(isHitAt({ x: 140, y: 288 })).toBe(true);
    expect(isHitAt({ x: 140, y: 288 + 70 })).toBe(false);
  });

  it('is possible from close in, past the ends of the fan', () => {
    expect(isHitAt({ x: 620, y: 288 + 60 })).toBe(false);
  });
});
