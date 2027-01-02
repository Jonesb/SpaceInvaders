import {
  CHAIN,
  ENEMIES,
  HOLDING,
  LAUNCHED_DRONE,
  NEST,
  SOLO,
  STEP_SECONDS,
  TWIN,
} from './config';
import { chargeAt, driftVertically, flyStraight, hold, moveTowards, startLeaving } from './courses';
import type { CourseOf } from './courses';
import { nextPlateAct } from './defenders';
import { droneBullet } from './projectiles';
import { nextRandom } from './rng';
import type { EnemyScene, EnemyUpdate } from './solos';
import { countUp, hasCrossed, tickAct } from './timers';
import type { Enemy, Point, VerticalDirection } from './types';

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

/** Weaves across the field once. It follows its leader for as long as that is there, and leads after that. */
export function moveLink(link: Enemy, { moved, seed }: EnemyScene): EnemyUpdate {
  if (link.course.kind !== 'linked') throw new Error(`A link can't be ${link.course.kind}`);
  // Leaders enter first, so the one of this link has moved already.
  const leader = leaderOf(link, moved);
  const next =
    leader?.course.kind === 'linked'
      ? followLeader(link, link.course, leader, leader.course)
      : lead(link, link.course);
  return { enemy: next.x < -ENEMIES.chain.size.widthPx / 2 ? undefined : next, seed };
}

function leaderOf({ course }: Enemy, enemies: readonly Enemy[]): Enemy | undefined {
  return course.kind === 'linked' && course.leaderId !== undefined
    ? enemies.find(({ id }) => id === course.leaderId)
    : undefined;
}

function followLeader(
  link: Enemy,
  course: CourseOf<'linked'>,
  leader: Point,
  { direction }: CourseOf<'linked'>,
): Enemy {
  const distancePx = Math.hypot(leader.x - link.x, leader.y - link.y);
  // It is pulled along, and never pushed back.
  const share = Math.max(0, 1 - CHAIN.followDistancePx / distancePx);
  return {
    ...link,
    x: link.x + (leader.x - link.x) * share,
    y: link.y + (leader.y - link.y) * share,
    course: { ...course, direction },
  };
}

function lead(link: Enemy, course: CourseOf<'linked'>): Enemy {
  // This close to the edge, its leader has left. Anywhere else, it was shot, and the new head turns the other way.
  const hasLostLeader = course.leaderId !== undefined && link.x > CHAIN.followDistancePx;
  const kept = hasLostLeader ? oppositeOf(course.direction) : course.direction;
  const { turnRoomPx, turnSharePerSecond, speedPxPerSecond, weaveSpeedPxPerSecond } = CHAIN;
  const direction =
    link.y < SOLO.minYPx + turnRoomPx ? 1 : link.y > SOLO.maxYPx - turnRoomPx ? -1 : kept;
  const { velocityYPxPerSecond: now } = course;
  const velocityYPxPerSecond =
    now + (direction * weaveSpeedPxPerSecond - now) * turnSharePerSecond * STEP_SECONDS;
  return {
    ...link,
    x: link.x - speedPxPerSecond * STEP_SECONDS,
    y: link.y + velocityYPxPerSecond * STEP_SECONDS,
    course: { kind: 'linked', leaderId: undefined, direction, velocityYPxPerSecond },
  };
}

function oppositeOf(direction: VerticalDirection): VerticalDirection {
  return direction === 1 ? -1 : 1;
}

/** Whether a link has nobody to follow now. */
export function isHead(link: Enemy, enemies: readonly Enemy[]): boolean {
  return leaderOf(link, enemies) === undefined;
}

/** The way that a link points, for its drawing. An angle of 0 points right. */
export function headingOfLink(link: Enemy, enemies: readonly Enemy[]): number {
  const leader = leaderOf(link, enemies);
  if (leader !== undefined) return Math.atan2(leader.y - link.y, leader.x - link.x);
  const velocityY = link.course.kind === 'linked' ? link.course.velocityYPxPerSecond : 0;
  return Math.atan2(velocityY, -CHAIN.speedPxPerSecond);
}

/** Sweeps the field with its partner. Once that is destroyed, it charges at the player three times. */
export function moveTwin(twin: Enemy, scene: EnemyScene): EnemyUpdate {
  switch (twin.course.kind) {
    case 'paired':
      return sweep(twin, twin.course, scene);
    case 'lining':
      return prepareCharge(twin, twin.course, scene);
    case 'straight':
      return chargeOn(twin, twin.course, scene.seed);
    default:
      throw new Error(`A twin can't be ${twin.course.kind}`);
  }
}

function sweep(
  twin: Enemy,
  course: CourseOf<'paired'>,
  { enemies, seed }: EnemyScene,
): EnemyUpdate {
  if (partnerOf(twin, enemies) === undefined) {
    return {
      enemy: {
        ...twin,
        course: { kind: 'lining', chargesLeft: TWIN.chargeCount },
        act: { step: 'warning', seconds: 0 },
      },
      events: [{ kind: 'enemyWarning', x: twin.x, y: twin.y }],
      seed,
    };
  }
  const seconds = countUp(twin.act.seconds, HOLDING.staySeconds);
  if (seconds === HOLDING.staySeconds) return { enemy: startLeaving(twin), seed };
  const place = placeInSweep(twin.row, course.centreYPx, seconds);
  return {
    enemy: {
      ...twin,
      ...moveTowards(twin, place, TWIN.maxSpeedPxPerSecond),
      act: { step: 'waiting', seconds },
    },
    seed,
  };
}

/** The other twin, for as long as the two are joined. They always leave in the same step. */
function partnerOf({ course }: Enemy, enemies: readonly Enemy[]): Enemy | undefined {
  return course.kind === 'paired'
    ? enemies.find((other) => other.id === course.partnerId)
    : undefined;
}

/** Where a twin belongs, this long after the two entered. */
export function placeInSweep(row: number, centreYPx: number, seconds: number): Point {
  const entryShiftPx = TWIN.entryShiftXPx * Math.max(0, 1 - seconds / TWIN.entrySeconds);
  const middleYPx = centreYPx + Math.sin(seconds * TWIN.swayRadiansPerSecond) * TWIN.swayYPx;
  const halfGapPx =
    TWIN.halfGapPx + Math.sin(seconds * TWIN.gapRadiansPerSecond) * TWIN.halfGapChangePx;
  const y = middleYPx + (row === 0 ? -halfGapPx : halfGapPx);
  return {
    x:
      TWIN.centreXPx +
      Math.cos(seconds * TWIN.sweepRadiansPerSecond) * TWIN.sweepXPx +
      entryShiftPx,
    y: Math.max(SOLO.minYPx, Math.min(SOLO.maxYPx, y)),
  };
}

function prepareCharge(
  twin: Enemy,
  { chargesLeft }: CourseOf<'lining'>,
  { player, seed }: EnemyScene,
): EnemyUpdate {
  const act = tickAct(twin.act, TWIN.warningSeconds, 'attacking');
  if (act.step === 'warning') return { enemy: { ...twin, act }, seed };
  const course = chargeAt(twin, player, TWIN.chargeSpeedPxPerSecond, chargesLeft - 1);
  return {
    enemy: { ...twin, act, course },
    events: [{ kind: 'enemyCharged', x: twin.x, y: twin.y }],
    seed,
  };
}

/** Comes back on the right after it has left at any edge, if it has charges left. */
function chargeOn(twin: Enemy, course: CourseOf<'straight'>, seed: number): EnemyUpdate {
  const enemy = flyStraight(twin, course);
  if (enemy !== undefined || course.chargesLeft === 0) return { enemy, seed };
  const { value, nextSeed } = nextRandom(seed);
  const place = { x: SOLO.enterXPx, y: SOLO.minYPx + value * (SOLO.maxYPx - SOLO.minYPx) };
  return {
    enemy: {
      ...twin,
      ...place,
      course: { kind: 'lining', chargesLeft: course.chargesLeft },
      act: { step: 'warning', seconds: TWIN.returnSeconds },
    },
    events: [{ kind: 'enemyWarning', ...place }],
    seed: nextSeed,
  };
}

/** A line between two points that hurts along its whole length. */
export interface Arc {
  readonly from: Point;
  readonly to: Point;
}

/** The arc that starts at an enemy now, if there is one. The upper twin has it for both. */
export function arcOf(enemy: Enemy, enemies: readonly Enemy[]): Arc | undefined {
  const partner = enemy.row === 0 ? partnerOf(enemy, enemies) : undefined;
  if (partner === undefined) return undefined;
  const { antennaOffsetXPx, antennaOffsetYPx } = TWIN;
  return {
    from: { x: enemy.x + antennaOffsetXPx, y: enemy.y + antennaOffsetYPx },
    to: { x: partner.x + antennaOffsetXPx, y: partner.y - antennaOffsetYPx },
  };
}

/** Whether a ship here is close enough to an arc to be hurt by it. */
export function isInArc({ x, y }: Point, { from, to }: Arc): boolean {
  const [alongX, alongY] = [to.x - from.x, to.y - from.y];
  const lengthSquared = alongX ** 2 + alongY ** 2;
  const share =
    lengthSquared === 0 ? 0 : ((x - from.x) * alongX + (y - from.y) * alongY) / lengthSquared;
  const nearest = Math.max(0, Math.min(1, share));
  return (
    Math.hypot(x - from.x - alongX * nearest, y - from.y - alongY * nearest) < TWIN.arcReachPx
  );
}
