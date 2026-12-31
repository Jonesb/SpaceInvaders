import { ENEMIES, LAUNCHED_DRONE, NEST, SOLO, STEP_SECONDS } from './config';
import { driftVertically, hold } from './courses';
import type { CourseOf } from './courses';
import { nextPlateAct } from './defenders';
import { droneBullet } from './projectiles';
import type { EnemyScene, EnemyUpdate } from './solos';
import { hasCrossed } from './timers';
import type { Enemy, Point } from './types';

/** Drifts slowly behind its hatch. It opens the hatch, and lets out three drones one after another. */
export function moveNest(nest: Enemy, { seed }: EnemyScene): EnemyUpdate {
  const { course } = nest;
  if (course.kind !== 'holding' || course.extra.kind !== 'drift') {
    throw new Error(`A nest can't be ${course.kind} without its drift`);
  }
  const { yPx, direction } = driftVertically(
    course.holdPoint.y,
    course.extra.direction,
    NEST.driftSpeedPxPerSecond,
    NEST,
  );
  const moved = hold(
    nest,
    { ...course, holdPoint: { x: NEST.holdXPx, y: yPx }, extra: { kind: 'drift', direction } },
    NEST.arrivalSpeedPxPerSecond,
  );
  if (moved.course.kind !== 'holding') return { enemy: moved, seed };

  const act = nextPlateAct(nest.act, NEST);
  const enemy = { ...moved, act };
  if (act.step !== 'attacking') return { enemy, seed };
  if (nest.act.step !== 'attacking') {
    return { enemy, events: [{ kind: 'enemyWarning', x: moved.x, y: moved.y }], seed };
  }
  return {
    enemy,
    released: NEST.launchSeconds.flatMap((launchSeconds, slot) =>
      hasCrossed(launchSeconds, nest.act.seconds, act.seconds) ? [launchDrone(moved, slot)] : [],
    ),
    seed,
  };
}

function launchDrone({ x, y }: Point, slot: number): Omit<Enemy, 'id'> {
  return {
    kind: 'drone',
    x: x + NEST.hatchOffsetXPx,
    y,
    row: 0,
    health: ENEMIES.drone.health,
    course: { kind: 'launched', slot },
    act: { step: 'waiting', seconds: 0 },
    wardenId: undefined,
  };
}

/** Weaves to the left, away from the others that left with it, and fires once. */
export function moveLaunchedDrone(
  drone: Enemy,
  { slot }: CourseOf<'launched'>,
  { seed }: EnemyScene,
): EnemyUpdate {
  const seconds = drone.act.seconds + STEP_SECONDS;
  const middleSlot = (NEST.launchSeconds.length - 1) / 2;
  const speedYPxPerSecond =
    Math.sin(seconds * LAUNCHED_DRONE.weaveRadiansPerSecond + slot) *
      LAUNCHED_DRONE.weaveSpeedPxPerSecond +
    (slot - middleSlot) * LAUNCHED_DRONE.spreadSpeedPxPerSecond;
  const x = drone.x - LAUNCHED_DRONE.speedPxPerSecond * STEP_SECONDS;
  const y = drone.y + speedYPxPerSecond * STEP_SECONDS;
  if (x < -ENEMIES.drone.size.widthPx / 2) return { enemy: undefined, seed };
  const enemy: Enemy = {
    ...drone,
    x,
    y: Math.max(SOLO.minYPx, Math.min(SOLO.maxYPx, y)),
    act: { step: 'waiting', seconds },
  };
  const isFiring = hasCrossed(LAUNCHED_DRONE.fireSeconds, drone.act.seconds, seconds);
  return {
    enemy,
    bullets: isFiring ? [droneBullet({ x: x + LAUNCHED_DRONE.muzzleOffsetXPx, y: enemy.y })] : [],
    seed,
  };
}
