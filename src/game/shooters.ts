import { BOMBARDIER, ENEMIES, LAYER, LOBBER, PINWHEEL, SNIPER, SOLO, STEP_SECONDS } from './config';
import { hold } from './courses';
import type { CourseOf } from './courses';
import { layMine, lobShell } from './hazards';
import { bulletAtAngle } from './projectiles';
import { nextRandom } from './rng';
import type { EnemyScene, EnemyUpdate } from './solos';
import { countUp, intervalsIn, tickAct } from './timers';
import type { Act, Bullet, Enemy, HoldingExtra, Point } from './types';

/** Marches with the formation, which moves it. It swells up, and then sprays a fan of bullets. */
export function fireBombardier(bombardier: Enemy, { seed }: EnemyScene): EnemyUpdate {
  const act = nextAct(bombardier.act);
  const enemy = { ...bombardier, act };
  if (act.step === bombardier.act.step) return { enemy, seed };
  const { x, y } = bombardier;
  switch (act.step) {
    case 'warning':
      return { enemy, events: [{ kind: 'enemyWarning', x, y }], seed };
    case 'resting': {
      const muzzle = { x: x + BOMBARDIER.muzzleOffsetXPx, y };
      const bullets = BOMBARDIER.fanAnglesDegrees.map((degrees) =>
        bulletAtAngle(muzzle, Math.PI + (degrees * Math.PI) / 180, BOMBARDIER.bulletSpeedPxPerSecond),
      );
      return { enemy, bullets, seed };
    }
    default:
      return { enemy, seed };
  }
}

function nextAct(act: Act): Act {
  switch (act.step) {
    case 'waiting':
      return tickAct(act, BOMBARDIER.waitSeconds, 'warning');
    case 'warning':
      return tickAct(act, BOMBARDIER.swellSeconds, 'resting');
    default:
      return tickAct(act, BOMBARDIER.restSeconds, 'waiting');
  }
}

/** Marches with the formation, which moves it. It lobs a shell over the ships in front of it. */
export function fireLobber(lobber: Enemy, { player, seed }: EnemyScene): EnemyUpdate {
  // Each turn of `attacking` starts with a shell.
  const act = tickAct(lobber.act, LOBBER.lobIntervalSeconds, 'attacking');
  const isLobbing = act.step === 'attacking' && act.seconds === 0;
  const muzzle = { x: lobber.x + LOBBER.muzzleOffsetXPx, y: lobber.y + LOBBER.muzzleOffsetYPx };
  return {
    enemy: { ...lobber, act },
    hazards: isLobbing ? [lobShell(muzzle, player)] : [],
    seed,
  };
}

/** Drifts to its place, rests, and then spins and fires two arms of bullets. Then it moves on. */
export function movePinwheel(pinwheel: Enemy, { seed }: EnemyScene): EnemyUpdate {
  if (pinwheel.course.kind !== 'holding') throw new Error(`A pinwheel can't be ${pinwheel.course.kind}`);
  const enemy = hold(pinwheel, pinwheel.course, PINWHEEL.driftSpeedPxPerSecond);
  if (enemy.course.kind !== 'holding') return { enemy, seed };
  const { course } = enemy;
  if (pinwheel.act.step === 'attacking') return spin(enemy, course, seed);

  const seconds = countUp(pinwheel.act.seconds, PINWHEEL.restSeconds);
  const hasArrived = enemy.x === course.holdPoint.x && enemy.y === course.holdPoint.y;
  const act: Act =
    hasArrived && seconds === PINWHEEL.restSeconds
      ? { step: 'attacking', seconds: 0 }
      : { step: 'waiting', seconds };
  return { enemy: { ...enemy, act }, seed };
}

/** Each pair of bullets leaves at a slightly larger angle, which bends the two arms into spirals. */
function spin(pinwheel: Enemy, course: CourseOf<'holding'>, seed: number): EnemyUpdate {
  const act = tickAct(pinwheel.act, PINWHEEL.spinSeconds, 'waiting');
  if (act.step === 'waiting') {
    const { value, nextSeed } = nextRandom(seed);
    const holdPoint = {
      x: PINWHEEL.holdXPx,
      y: SOLO.minYPx + value * (SOLO.maxYPx - SOLO.minYPx),
    };
    return { enemy: { ...pinwheel, act, course: { ...course, holdPoint } }, seed: nextSeed };
  }
  if (course.extra.kind !== 'spiral') throw new Error('A pinwheel needs the angle of its spiral');
  const angleRadians = course.extra.angleRadians + PINWHEEL.turnRadiansPerSecond * STEP_SECONDS;
  const shotCountAt = (seconds: number): number =>
    intervalsIn(seconds, PINWHEEL.fireIntervalSeconds);
  return {
    enemy: { ...pinwheel, act, course: { ...course, extra: { kind: 'spiral', angleRadians } } },
    bullets:
      shotCountAt(act.seconds) > shotCountAt(pinwheel.act.seconds)
        ? [angleRadians, angleRadians + Math.PI].map((angle) => bulletFromRim(pinwheel, angle))
        : [],
    seed,
  };
}

function bulletFromRim({ x, y }: Point, angleRadians: number): Bullet {
  const muzzle = {
    x: x + Math.cos(angleRadians) * PINWHEEL.muzzleRadiusPx,
    y: y + Math.sin(angleRadians) * PINWHEEL.muzzleRadiusPx,
  };
  return bulletAtAngle(muzzle, angleRadians, PINWHEEL.bulletSpeedPxPerSecond);
}

/** Weaves across the field once, and leaves a mine behind it every second. */
export function moveLayer(layer: Enemy, { seed }: EnemyScene): EnemyUpdate {
  if (layer.course.kind !== 'crossing') throw new Error(`A layer can't be ${layer.course.kind}`);
  const x = layer.x - LAYER.speedPxPerSecond * STEP_SECONDS;
  if (x < -ENEMIES.layer.size.widthPx / 2) return { enemy: undefined, seed };
  const y = layer.course.centreYPx + Math.sin(x / LAYER.waveLengthPx) * LAYER.waveHeightPx;
  // Each turn of `attacking` starts with a mine.
  const act = tickAct(
    layer.act,
    layer.act.step === 'attacking' ? LAYER.mineIntervalSeconds : LAYER.firstMineSeconds,
    'attacking',
  );
  const isDropping = act.step === 'attacking' && act.seconds === 0 && x > LAYER.lastMineXPx;
  return {
    enemy: { ...layer, x, y, act },
    hazards: isDropping ? [layMine({ x: x + LAYER.mineOffsetXPx, y })] : [],
    seed,
  };
}

/** Follows the player with its aim, stops turning, and then fires a beam along that line. */
export function moveSniper(sniper: Enemy, { player, seed }: EnemyScene): EnemyUpdate {
  const { course } = sniper;
  if (course.kind !== 'holding' || course.extra.kind !== 'aim') {
    throw new Error(`A sniper can't be ${course.kind} without its aim`);
  }
  // It holds everything still from the moment that its aim is locked until it aims again.
  const isAiming = sniper.act.step === 'waiting';
  const aimed = isAiming ? followWithAim(sniper, course, course.extra, player) : course;
  const moved = hold(sniper, aimed, SNIPER.arrivalSpeedPxPerSecond);
  if (moved.course.kind !== 'holding') return { enemy: moved, seed };

  const act = nextSniperAct(sniper.act);
  const enemy = { ...moved, act };
  if (act.step === sniper.act.step) return { enemy, seed };
  switch (act.step) {
    case 'warning':
      return { enemy, events: [{ kind: 'enemyWarning', x: enemy.x, y: enemy.y }], seed };
    case 'attacking': {
      const { x, y } = lineOfFire(enemy) ?? enemy;
      return { enemy, events: [{ kind: 'enemyBeamFired', x, y }], seed };
    }
    default:
      return { enemy, seed };
  }
}

function nextSniperAct(act: Act): Act {
  switch (act.step) {
    case 'waiting':
      return tickAct(act, SNIPER.aimSeconds, 'warning');
    case 'warning':
      return tickAct(act, SNIPER.lockedSeconds, 'attacking');
    case 'attacking':
      return tickAct(act, SNIPER.beamSeconds, 'resting');
    case 'resting':
      return tickAct(act, SNIPER.restSeconds, 'waiting');
  }
}

type Aim = Extract<HoldingExtra, { kind: 'aim' }>;

/** Turns towards the player and drifts on, up or down. */
function followWithAim(
  sniper: Point,
  course: CourseOf<'holding'>,
  { angleRadians, direction }: Aim,
  player: Point,
): CourseOf<'holding'> {
  const wanted = Math.atan2(player.y - sniper.y, player.x - sniper.x) - angleRadians;
  // The short way round.
  const turn = Math.atan2(Math.sin(wanted), Math.cos(wanted));
  const limit = SNIPER.turnRadiansPerSecond * STEP_SECONDS;
  const y = course.holdPoint.y + direction * SNIPER.driftSpeedPxPerSecond * STEP_SECONDS;
  return {
    ...course,
    holdPoint: { x: course.holdPoint.x, y: Math.max(SOLO.minYPx, Math.min(SOLO.maxYPx, y)) },
    extra: {
      kind: 'aim',
      angleRadians: angleRadians + Math.max(-limit, Math.min(limit, turn)),
      direction: y >= SOLO.maxYPx ? -1 : y <= SOLO.minYPx ? 1 : direction,
    },
  };
}

/** A line that starts here and goes on for ever. */
export interface Ray extends Point {
  readonly angleRadians: number;
}

/** The line from the end of a sniper's barrel, whether or not it fires. Nothing for any other enemy. */
export function lineOfFire({ course, x, y }: Enemy): Ray | undefined {
  if (course.kind !== 'holding' || course.extra.kind !== 'aim') return undefined;
  const { angleRadians } = course.extra;
  return {
    x: x + Math.cos(angleRadians) * SNIPER.muzzleDistancePx,
    y: y + Math.sin(angleRadians) * SNIPER.muzzleDistancePx,
    angleRadians,
  };
}

/** The beam that a sniper is firing now, if it is. */
export function beamOf(enemy: Enemy): Ray | undefined {
  return enemy.act.step === 'attacking' ? lineOfFire(enemy) : undefined;
}

/** Whether a ship here is close enough to a beam to be hurt by it. */
export function isInBeam({ x, y }: Point, beam: Ray): boolean {
  const [cos, sin] = [Math.cos(beam.angleRadians), Math.sin(beam.angleRadians)];
  const [xPx, yPx] = [x - beam.x, y - beam.y];
  return xPx * cos + yPx * sin > 0 && Math.abs(xPx * sin - yPx * cos) < SNIPER.beamReachPx;
}
