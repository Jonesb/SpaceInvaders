import { BOMBARDIER, ENEMIES, LAYER, LOBBER, PINWHEEL, SOLO, STEP_SECONDS } from './config';
import { hold } from './courses';
import type { CourseOf } from './courses';
import { layMine, lobShell } from './hazards';
import { bulletAtAngle } from './projectiles';
import { nextRandom } from './rng';
import type { EnemyScene, EnemyUpdate } from './solos';
import { countUp, intervalsIn, tickAct } from './timers';
import type { Act, Bullet, Enemy, Point } from './types';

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
