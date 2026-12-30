import { NEEDLE, SOLO, STEP_SECONDS } from './config';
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

function moveTowards(from: Point, target: Point, speedPxPerSecond: number): Point {
  const distancePx = Math.hypot(target.x - from.x, target.y - from.y);
  const stepPx = speedPxPerSecond * STEP_SECONDS;
  if (distancePx <= stepPx) return target;
  const share = stepPx / distancePx;
  return { x: from.x + (target.x - from.x) * share, y: from.y + (target.y - from.y) * share };
}
