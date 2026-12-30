import {
  BROOD_MITES,
  ENEMIES,
  FIELD,
  HOMING_MITE,
  MITE_CLOUD,
  NEEDLE,
  SKIPPER,
  SOLO,
  STEP_SECONDS,
} from './config';
import { droneBullet, velocityAtAngle } from './projectiles';
import type { Velocity } from './projectiles';
import { nextRandom } from './rng';
import type { EnemyScene, EnemyUpdate } from './solos';
import { tickAct } from './timers';
import type { Course, Enemy, Point } from './types';

/** Lines up with the player, warns, and charges across the field. It never fires. */
export function moveNeedle(needle: Enemy, scene: EnemyScene): EnemyUpdate {
  switch (needle.course.kind) {
    case 'lining':
      return lineUp(needle, needle.course, scene);
    case 'straight':
      return charge(needle, needle.course, scene.seed);
    default:
      throw new Error(`A needle can't be ${needle.course.kind}`);
  }
}

type CourseOf<Kind extends Course['kind']> = Extract<Course, { kind: Kind }>;

function lineUp(
  needle: Enemy,
  { chargesLeft }: CourseOf<'lining'>,
  { player, seed }: EnemyScene,
): EnemyUpdate {
  const { x, y } = needle;
  if (needle.act.step === 'warning') {
    const act = tickAct(needle.act, NEEDLE.warningSeconds, 'attacking');
    if (act.step === 'warning') return { enemy: { ...needle, act }, seed };
    const course: Course = {
      kind: 'straight',
      velocityXPxPerSecond: -NEEDLE.chargeSpeedPxPerSecond,
      velocityYPxPerSecond: 0,
      chargesLeft: chargesLeft - 1,
    };
    return { enemy: { ...needle, act, course }, events: [{ kind: 'enemyCharged', x, y }], seed };
  }

  const target = {
    x: NEEDLE.holdXPx,
    y: Math.max(SOLO.minYPx, Math.min(SOLO.maxYPx, player.y)),
  };
  const act = tickAct(needle.act, NEEDLE.liningSeconds, 'warning');
  const enemy = { ...needle, ...moveTowards(needle, target, NEEDLE.liningSpeedPxPerSecond), act };
  return {
    enemy,
    events: act.step === 'warning' ? [{ kind: 'enemyWarning', x: enemy.x, y: enemy.y }] : [],
    seed,
  };
}

/** Flies on in a straight line, and comes back on the right if it has charges left. */
function charge(needle: Enemy, course: CourseOf<'straight'>, seed: number): EnemyUpdate {
  const x = needle.x + course.velocityXPxPerSecond * STEP_SECONDS;
  const y = needle.y + course.velocityYPxPerSecond * STEP_SECONDS;
  if (x > NEEDLE.exitXPx) return { enemy: { ...needle, x, y }, seed };
  if (course.chargesLeft === 0) return { enemy: undefined, seed };
  const { value, nextSeed } = nextRandom(seed);
  return {
    enemy: {
      ...needle,
      x: SOLO.enterXPx,
      y: SOLO.minYPx + value * (SOLO.maxYPx - SOLO.minYPx),
      course: { kind: 'lining', chargesLeft: course.chargesLeft },
      act: { step: 'waiting', seconds: 0 },
    },
    seed: nextSeed,
  };
}

/** What a destroyed enemy lets out. The caller gives each its id. */
export function releasedBy({ kind, x, y }: Enemy): Omit<Enemy, 'id'>[] {
  if (kind !== 'brood') return [];
  return BROOD_MITES.offsetsYPx.map((offsetYPx, i) => ({
    kind: 'mite',
    x: x + BROOD_MITES.offsetXPx,
    y: y + offsetYPx,
    row: 0,
    health: ENEMIES.mite.health,
    course: {
      kind: 'homing',
      velocityXPxPerSecond: BROOD_MITES.velocityXPxPerSecond,
      velocityYPxPerSecond: BROOD_MITES.velocitiesYPxPerSecond[i] ?? 0,
    },
    act: { step: 'waiting', seconds: 0 },
  }));
}

/** One from a brood follows the player. One from a cloud circles, and then flies at the player once. */
export function moveMite(mite: Enemy, scene: EnemyScene): EnemyUpdate {
  switch (mite.course.kind) {
    case 'homing':
      return followPlayer(mite, mite.course, scene);
    case 'circling':
      return circle(mite, mite.course, scene);
    case 'straight':
      return flyPast(mite, mite.course, scene.seed);
    default:
      throw new Error(`A mite can't be ${mite.course.kind}`);
  }
}

/** Keeps to its place in the cloud. When its turn comes, it leaves for where the player is then. */
function circle(
  mite: Enemy,
  course: CourseOf<'circling'>,
  { player, seed }: EnemyScene,
): EnemyUpdate {
  const peelSeconds = MITE_CLOUD.peelSeconds + course.slot * MITE_CLOUD.peelGapSeconds;
  const act = tickAct(mite.act, peelSeconds, 'attacking');
  const isLeaving = act.step === 'attacking';
  const place = placeInCloud(course, isLeaving ? peelSeconds : act.seconds);
  const { x, y } = moveTowards(mite, place, MITE_CLOUD.followSpeedPxPerSecond);
  if (!isLeaving) return { enemy: { ...mite, x, y, act }, seed };
  const angle = Math.atan2(player.y - y, player.x - x);
  return {
    enemy: {
      ...mite,
      x,
      y,
      act,
      course: {
        kind: 'straight',
        ...velocityAtAngle(angle, MITE_CLOUD.peelSpeedPxPerSecond),
        chargesLeft: 0,
      },
    },
    seed,
  };
}

function placeInCloud({ slot, cloudYPx }: CourseOf<'circling'>, seconds: number): Point {
  const { count, holdXPx, driftSpeedPxPerSecond, radiusXPx, radiusYPx, wobbleXPx } = MITE_CLOUD;
  const centreXPx = Math.max(holdXPx, SOLO.enterXPx - driftSpeedPxPerSecond * seconds);
  const angle = (slot / count) * Math.PI * 2 + MITE_CLOUD.turnRadiansPerSecond * seconds;
  const wobble = Math.sin(MITE_CLOUD.wobbleRadiansPerSecond * seconds + slot);
  return {
    x: centreXPx + Math.cos(angle) * (radiusXPx + wobbleXPx * wobble),
    y: cloudYPx + Math.sin(angle) * radiusYPx,
  };
}

/** It may leave at any edge, because the player can be on any side of the cloud. */
function flyPast(mite: Enemy, course: CourseOf<'straight'>, seed: number): EnemyUpdate {
  const { widthPx, heightPx } = ENEMIES.mite.size;
  const x = mite.x + course.velocityXPxPerSecond * STEP_SECONDS;
  const y = mite.y + course.velocityYPxPerSecond * STEP_SECONDS;
  const hasLeft =
    x < -widthPx / 2 ||
    x > FIELD.widthPx + widthPx / 2 ||
    y < FIELD.playTopPx - heightPx / 2 ||
    y > FIELD.heightPx + heightPx / 2;
  return { enemy: hasLeft ? undefined : { ...mite, x, y }, seed };
}

/** Curves towards the player. It never turns back once it has passed, so it always leaves. */
function followPlayer(
  mite: Enemy,
  course: CourseOf<'homing'>,
  { player, seed }: EnemyScene,
): EnemyUpdate {
  const { widthPx, heightPx } = ENEMIES.mite.size;
  const velocity = steerMite(mite, course, player);
  const x = mite.x + velocity.velocityXPxPerSecond * STEP_SECONDS;
  const y = mite.y + velocity.velocityYPxPerSecond * STEP_SECONDS;
  if (x < -widthPx / 2) return { enemy: undefined, seed };
  // Its limits are those of the player and not of a formation, or the edges would be safe from it.
  const limitedY = Math.max(
    FIELD.playTopPx + heightPx / 2,
    Math.min(FIELD.playBottomPx - heightPx / 2, y),
  );
  return { enemy: { ...mite, x, y: limitedY, course: { kind: 'homing', ...velocity } }, seed };
}

export function steerMite(from: Point, velocity: Velocity, player: Point): Velocity {
  const { speedPxPerSecond, turnSharePerSecond, passDistancePx } = HOMING_MITE;
  const wanted = velocityAtAngle(Math.atan2(player.y - from.y, player.x - from.x), speedPxPerSecond);
  const share = turnSharePerSecond * STEP_SECONDS;
  const blend = (now: number, goal: number): number => now + (goal - now) * share;
  const velocityXPxPerSecond = blend(velocity.velocityXPxPerSecond, wanted.velocityXPxPerSecond);
  return {
    velocityXPxPerSecond:
      from.x < player.x + passDistancePx
        ? Math.min(velocityXPxPerSecond, -speedPxPerSecond)
        : velocityXPxPerSecond,
    velocityYPxPerSecond: blend(velocity.velocityYPxPerSecond, wanted.velocityYPxPerSecond),
  };
}

/** Sits still, jumps forward to another height, and fires straight ahead as it lands. */
export function moveSkipper(skipper: Enemy, { seed }: EnemyScene): EnemyUpdate {
  if (skipper.course.kind !== 'jumping') throw new Error(`A skipper can't be ${skipper.course.kind}`);
  if (skipper.act.step !== 'attacking') {
    const act = tickAct(skipper.act, SKIPPER.sitSeconds, 'attacking');
    if (act.step !== 'attacking') return { enemy: { ...skipper, act }, seed };
    const { targetYPx, nextSeed } = chooseJump(skipper.y, seed);
    return { enemy: { ...skipper, act, course: { kind: 'jumping', targetYPx } }, seed: nextSeed };
  }

  const act = tickAct(skipper.act, SKIPPER.jumpSeconds, 'waiting');
  // The jump isn't a whole number of steps long, so the last one covers what is left.
  const share = Math.min(1, STEP_SECONDS / (SKIPPER.jumpSeconds - skipper.act.seconds));
  const x = skipper.x - SKIPPER.jumpSpeedXPxPerSecond * STEP_SECONDS;
  const y = skipper.y + (skipper.course.targetYPx - skipper.y) * share;
  if (x < -ENEMIES.skipper.size.widthPx / 2) return { enemy: undefined, seed };
  const hasLanded = act.step === 'waiting';
  return {
    enemy: { ...skipper, x, y, act },
    bullets:
      hasLanded && x < FIELD.widthPx ? [droneBullet({ x: x + SKIPPER.muzzleOffsetXPx, y })] : [],
    seed,
  };
}

function chooseJump(fromYPx: number, seed: number): { targetYPx: number; nextSeed: number } {
  const { minJumpYPx, maxJumpYPx } = SKIPPER;
  const direction = nextRandom(seed);
  const height = nextRandom(direction.nextSeed);
  const jumpYPx = minJumpYPx + height.value * (maxJumpYPx - minJumpYPx);
  const targetYPx = fromYPx + (direction.value < 0.5 ? -jumpYPx : jumpYPx);
  return {
    targetYPx: Math.max(SOLO.minYPx, Math.min(SOLO.maxYPx, targetYPx)),
    nextSeed: height.nextSeed,
  };
}

function moveTowards(from: Point, target: Point, speedPxPerSecond: number): Point {
  const distancePx = Math.hypot(target.x - from.x, target.y - from.y);
  const stepPx = speedPxPerSecond * STEP_SECONDS;
  if (distancePx <= stepPx) return target;
  const share = stepPx / distancePx;
  return { x: from.x + (target.x - from.x) * share, y: from.y + (target.y - from.y) * share };
}
