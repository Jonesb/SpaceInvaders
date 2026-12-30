import { describe, expect, it } from 'vitest';
import { createBoss, hitBoss } from './boss';
import { hitEnemies, isPlayerHit } from './collisions';
import { BOSS } from './config';
import { layMine, updateHazards } from './hazards';
import { createPlayer } from './player';
import { createRun } from './step';
import { enemyWith, inputWith, playSteps, runOf, shotWith } from './testHelpers';
import type { Beam, Mine, Projectile, Run } from './types';

const FAR = { x: 140, y: 288 };
const BLINK_STEPS = 42;

function mineWith(changes: Partial<Mine> = {}): Mine {
  return { ...layMine({ x: 700, y: 288 }), ...changes };
}

/** Runs the timers until the step in which something other than one mine is left. */
function stepsUntilBurst(mine: Mine, player = FAR): { steps: number; left: readonly Projectile[] } {
  let projectiles: readonly Projectile[] = [mine];
  for (let steps = 1; steps < 1000; steps++) {
    ({ projectiles } = updateHazards(projectiles, player));
    if (projectiles.length !== 1) return { steps, left: projectiles };
  }
  throw new Error('The mine never burst');
}

/** A run in a break, so that nothing but the mine happens. */
function runWith(projectiles: readonly Projectile[], changes: Partial<Run> = {}): Run {
  return {
    ...createRun(1),
    projectiles,
    phase: { kind: 'intermission', secondsLeft: 60, next: { kind: 'boss' } },
    ...changes,
  };
}

describe('a mine', () => {
  it('starts to blink when the player is closer than 190 px, and says so once', () => {
    const near = updateHazards([mineWith()], { x: 511, y: 288 });
    expect(near.projectiles).toMatchObject([{ kind: 'mine', armedSeconds: 0 }]);
    expect(near.events).toEqual([{ kind: 'enemyWarning', x: 700, y: 288 }]);
    expect(updateHazards(near.projectiles, { x: 511, y: 288 }).events).toEqual([]);

    const far = updateHazards([mineWith()], { x: 510, y: 288 });
    expect(far.projectiles).toMatchObject([{ kind: 'mine', armedSeconds: undefined }]);
    expect(far.events).toEqual([]);
  });

  it('bursts 0.7 s after it starts to blink, even if the player has left', () => {
    const { projectiles } = updateHazards([mineWith()], { x: 600, y: 288 });
    const [armed] = projectiles;
    if (armed?.kind !== 'mine') throw new Error('Expected a mine');
    expect(stepsUntilBurst(armed).steps).toBe(BLINK_STEPS);
  });

  it('starts to blink by itself after 4.5 s', () => {
    expect(stepsUntilBurst(mineWith()).steps).toBe(270 + BLINK_STEPS);
  });

  it('bursts into six bullets in every direction, at 150 px/s', () => {
    const { left } = stepsUntilBurst(mineWith());
    expect(left).toHaveLength(6);
    left.forEach((bullet, i) => {
      if (bullet.kind !== 'bullet') throw new Error(`Expected a bullet, but got a ${bullet.kind}`);
      const { x, y, velocityXPxPerSecond, velocityYPxPerSecond } = bullet;
      expect({ x, y }).toEqual({ x: 700, y: 288 });
      expect(Math.hypot(velocityXPxPerSecond, velocityYPxPerSecond)).toBeCloseTo(150);
      const angle = 0.3 + (i * Math.PI) / 3;
      expect(velocityXPxPerSecond).toBeCloseTo(150 * Math.cos(angle));
      expect(velocityYPxPerSecond).toBeCloseTo(150 * Math.sin(angle));
    });
  });

  it('drifts left at 14 px/s, and announces its burst where it is then', () => {
    const { state, events } = playSteps(runWith([mineWith()]), inputWith(), 270 + BLINK_STEPS);
    const burst = events.find(({ kind }) => kind === 'ringBurst');
    expect(burst).toMatchObject({ y: 288 });
    expect(burst?.kind === 'ringBurst' ? burst.x : NaN).toBeCloseTo(700 - (14 * 312) / 60);
    expect(runOf(state).projectiles).toHaveLength(6);
  });

  it('costs a life to touch, and is cleared along with that life', () => {
    const player = createPlayer();
    expect(isPlayerHit(player, [], [mineWith({ x: player.x + 24, y: player.y })])).toBe(true);
    expect(isPlayerHit(player, [], [mineWith({ x: player.x + 26, y: player.y })])).toBe(false);

    const run = runWith([mineWith({ x: player.x, y: player.y }), mineWith()]);
    const after = runOf(playSteps(run, inputWith(), 1).state);
    expect(after).toMatchObject({ lives: 2, projectiles: [] });
  });
});

describe('shooting a mine', () => {
  it('destroys it without a burst, for no points, and counts as a hit', () => {
    const armed = mineWith({ x: 330, armedSeconds: 0 });
    const run = runWith([armed], {
      enemies: [enemyWith({ x: 900, y: 100 })],
      phase: {
        kind: 'wave',
        waveIndex: 0,
        formation: {
          motion: { kind: 'marching', direction: 1 },
          startingCount: 1,
          fireCooldownSeconds: 60,
          diveCooldownSeconds: 60,
        },
        waiting: [],
      },
    });
    const fired = playSteps(run, inputWith({ fire: true }), 1);
    const { state, events } = playSteps(runOf(fired.state), inputWith(), 90);
    expect(events).toMatchObject([{ kind: 'explosion', sizePx: 22 }]);
    expect(runOf(state)).toMatchObject({
      projectiles: [],
      score: 0,
      tally: { hitVolleyCount: 1, missedVolleyCount: 0, destroyedCount: 0 },
    });
  });

  it('stops the shot, which hits whatever is farther to the left', () => {
    const shot = shotWith({ x: 700 });
    const behind = enemyWith({ x: 705 });
    const spared = hitEnemies([behind], [shot, mineWith()]);
    expect(spared).toMatchObject({ enemies: [{ id: 0 }], projectiles: [], hitVolleyIds: [0] });

    const inFront = enemyWith({ x: 695 });
    const shielded = hitEnemies([inFront], [shot, mineWith()]);
    expect(shielded).toMatchObject({ enemies: [], projectiles: [{ kind: 'mine' }] });
  });

  it('with a rail gun or the beam goes on to what is behind', () => {
    const beam: Beam = { kind: 'beam', volleyId: 0, x: 700, y: 288, hitEnemyIds: [] };
    for (const shot of [shotWith({ weapon: 'rail', x: 700 }), beam]) {
      const result = hitEnemies([enemyWith({ x: 720 })], [shot, mineWith()]);
      expect(result.enemies).toEqual([]);
      expect(result.projectiles).toMatchObject([{ kind: shot.kind }]);
    }
  });

  it('with Burst reaches every mine and enemy within its splash, whichever it hits', () => {
    const shell = shotWith({ weapon: 'burst', x: 700 });
    const mines = [mineWith(), mineWith({ y: 350 }), mineWith({ y: 380 })];
    const neighbour = enemyWith({ x: 740, y: 330 });
    const atMine = hitEnemies([neighbour], [shell, ...mines]);
    expect(atMine).toMatchObject({ enemies: [], projectiles: [{ kind: 'mine', y: 380 }] });

    const atEnemy = hitEnemies([enemyWith({ x: 690 })], [shell, ...mines]);
    expect(atEnemy).toMatchObject({ enemies: [], projectiles: [{ kind: 'mine', y: 380 }] });
  });
});

it('a boss does not use up mines', () => {
  const boss = { ...createBoss(), x: BOSS.arrivalXPx };
  const mine = mineWith({ x: boss.x, y: boss.y });
  expect(hitBoss(boss, [mine]).projectiles).toEqual([mine]);
});
