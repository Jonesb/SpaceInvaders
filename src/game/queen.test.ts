import { describe, expect, it } from 'vitest';
import { corePlace, createBoss } from './boss';
import { BOSS_POINTS, BOSSES, PLAYER, STEP_SECONDS } from './config';
import { createRun, step } from './step';
import {
  arrived,
  enemyWith,
  fanAnglesDegrees,
  followBoss,
  inputWith,
  playSteps,
  runOf,
  shotWith,
} from './testHelpers';
import type { Enemy, Queen, Run } from './types';

const queen = arrived(createBoss('queen'));
const angry: Queen = { ...queen, health: BOSSES.queen.health / 2 };
const laying: Queen = { ...queen, act: { step: 'laying', seconds: 0 } };

function inFight(boss: Queen, changes: Partial<Run> = {}): Run {
  return { ...createRun(1), nextEnemyId: 20, phase: { kind: 'boss', boss }, ...changes };
}

function miteAt(x: number, y: number): Enemy {
  const course = { kind: 'homing', velocityXPxPerSecond: -190, velocityYPxPerSecond: 0 } as const;
  return enemyWith({ id: 7, kind: 'mite', x, y, course });
}

describe('the queen', () => {
  it('comes in without attacking, and then sways between heights that keep her in the play area', () => {
    const { path, volleys } = followBoss(createBoss('queen'), 95);
    expect(path.at(-1)?.x).toBe(810);
    expect(volleys).toEqual([]);
    const ys = followBoss(queen, 1200).path.map(({ y }) => y);
    expect([Math.min(...ys), Math.max(...ys)]).toEqual([166, 410]);
  });

  it('fires a fan of five after 0.6 s and again after 1.7 s, 15 degrees apart', () => {
    const { volleys } = followBoss(queen, 156);
    expect(volleys.map(({ stepIndex }) => stepIndex)).toEqual([35, 101]);
    for (const { bullets } of volleys) {
      expect(fanAnglesDegrees(bullets)).toEqual([-30, -15, 0, 15, 30]);
      for (const bullet of bullets) {
        expect(Math.hypot(bullet.velocityXPxPerSecond, bullet.velocityYPxPerSecond)).toBeCloseTo(220);
      }
    }
  });

  it('then warns for 0.6 s with her tail, lays three mites, and starts over', () => {
    const { events, released, volleys } = followBoss(queen, 156 + 114 + 36);
    expect(events).toMatchObject([{ stepIndex: 155, event: { kind: 'enemyWarning', x: 750 } }]);
    expect(released.map(({ stepIndex }) => stepIndex)).toEqual([191, 212, 233]);
    for (const { enemy } of released) {
      expect(enemy).toMatchObject({ kind: 'mite', health: 1, x: 750, course: { kind: 'homing' } });
    }
    expect(volleys.map(({ stepIndex }) => stepIndex)).toEqual([35, 101, 305]);
  });

  it('fires fans of seven from half health down, and lays 0.6 s sooner', () => {
    const { events, volleys } = followBoss(angry, 121);
    expect(volleys.map(({ bullets }) => fanAnglesDegrees(bullets))).toEqual(
      Array(2).fill([-45, -30, -15, 0, 15, 30, 45]),
    );
    expect(events.map(({ stepIndex }) => stepIndex)).toEqual([119]);
  });

  it('can be hurt all the time by a player who stays level with her core', () => {
    for (const boss of [queen, laying]) {
      const { y } = corePlace(boss);
      const run = inFight(boss, { projectiles: [shotWith({ x: 600, y })] });
      expect(runOf(playSteps(run, inputWith(), 20).state).phase).toMatchObject({ boss: { health: 119 } });
    }
  });
});

describe('the mites of the queen', () => {
  it('get ids of their own, follow the player, and cost a life', () => {
    const laid = runOf(playSteps(inFight(laying), inputWith(), 80).state);
    expect(laid.enemies.map(({ id }) => id)).toEqual([20, 21, 22]);
    const { x, y } = laid.player;
    const { events } = playSteps(inFight(laying, { enemies: [miteAt(x + 100, y)] }), inputWith(), 40);
    expect(events).toContainEqual(expect.objectContaining({ kind: 'playerLost' }));
  });

  it('can be shot, but earn nothing and count for nothing', () => {
    // The seed would give a shield for a mite of a wave.
    const seeds = Array.from({ length: 200 }, (_, seed) => seed);
    for (const seed of seeds) {
      const run = inFight(laying, { seed, enemies: [miteAt(500, 200)], projectiles: [shotWith({ x: 490, y: 200 })] });
      const { state, events } = step({ kind: 'playing', run }, inputWith());
      expect(events).toMatchObject([{ kind: 'explosion' }]);
      expect(runOf(state)).toMatchObject({ enemies: [], projectiles: [], pickups: [], score: 0 });
      expect(runOf(state).tally).toEqual({ ...run.tally, stepCount: 1 });
    }
  });

  it('are not counted when she lays them', () => {
    expect(runOf(playSteps(inFight(laying), inputWith(), 80).state).tally.releasedCount).toBe(0);
  });

  it('go when she is destroyed', () => {
    const core = corePlace(queen);
    const run = inFight(
      { ...queen, health: 1 },
      { enemies: [miteAt(500, 200)], projectiles: [shotWith({ x: core.x - 30, y: core.y })] },
    );
    expect(step({ kind: 'playing', run }, inputWith()).state).toMatchObject({
      kind: 'levelComplete',
      run: { enemies: [], score: BOSS_POINTS },
    });
  });

  it('draw a seeker away from her when they are closer', () => {
    const at = { x: 300, y: 300 };
    const turnWith = (enemies: Enemy[]): number => {
      const run = inFight(queen, { enemies, projectiles: [shotWith({ ...at, weapon: 'seeker' })] });
      const [seeker] = runOf(step({ kind: 'playing', run }, inputWith()).state).projectiles;
      return seeker?.kind === 'shot' ? seeker.velocityYPxPerSecond * STEP_SECONDS : NaN;
    };
    expect(turnWith([])).toBeLessThan(0);
    expect(turnWith([miteAt(500, 480)])).toBeGreaterThan(0);
  });
});

it('the health of the player ends a fight with a queen too', () => {
  const { state } = playSteps(inFight(queen, { lives: PLAYER.lives }), inputWith(), 60 * 60 * 3);
  expect(state.kind).toBe('gameOver');
});
