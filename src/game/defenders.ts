import { BULWARK, ENEMIES, MENDER, MIRROR, PHANTOM, SOLO } from './config';
import { hold, startLeaving } from './courses';
import { aimedBullet, bulletAtAngle } from './projectiles';
import type { EnemyScene, EnemyUpdate } from './solos';
import { hasCrossed, tickAct } from './timers';
import { visibility } from './tricksters';
import type { Act, Bullet, Enemy, Point } from './types';

/**
 * What happens to a shot that reaches an enemy: it does damage, stops without any, stops and comes
 * back as a bullet, or flies through.
 */
export type Defence = 'open' | 'blocks' | 'returns' | 'hidden';

/** Takes every enemy there is now, because a ship is shielded only while its warden is there. */
export function defenceOf(enemy: Enemy, enemies: readonly Enemy[]): Defence {
  const { kind, act } = enemy;
  if (kind === 'mirror' && openness(act, MIRROR) <= 0.5) return 'returns';
  if (kind === 'bulwark' && openness(act, BULWARK) <= 0.5) return 'blocks';
  if (kind === 'phantom' && visibility(act) < PHANTOM.solidVisibility) return 'hidden';
  return wardenOf(enemy, enemies) === undefined ? 'open' : 'blocks';
}

/** The warden that shields an enemy now, if there is one. */
export function wardenOf({ wardenId }: Enemy, enemies: readonly Enemy[]): Enemy | undefined {
  return wardenId === undefined ? undefined : enemies.find(({ id }) => id === wardenId);
}

/** The cycle of a plate, a shell or a hatch that opens and shuts. */
interface PlateTiming {
  readonly shutSeconds: number;
  readonly openingSeconds: number;
  readonly openSeconds: number;
  readonly closingSeconds: number;
}

/** How far a plate is open, from 0 (shut) to 1. Its cycle rests while it closes. */
export function openness({ step, seconds }: Act, timing: PlateTiming): number {
  switch (step) {
    case 'attacking':
      return Math.min(1, seconds / timing.openingSeconds);
    case 'resting':
      return Math.max(0, 1 - seconds / timing.closingSeconds);
    case 'waiting':
    case 'warning':
      return 0;
  }
}

/** Marches with the formation, which moves it. It opens its plate to fire, and then shuts it. */
export function fireBulwark(bulwark: Enemy, { player, seed }: EnemyScene): EnemyUpdate {
  const act = nextPlateAct(bulwark.act, BULWARK);
  const enemy = { ...bulwark, act };
  if (act.step !== 'attacking' || bulwark.act.step !== 'attacking') return { enemy, seed };
  const muzzle = { x: bulwark.x + BULWARK.muzzleOffsetXPx, y: bulwark.y };
  return {
    enemy,
    bullets: BULWARK.shotSeconds
      .filter((shotSeconds) => hasCrossed(shotSeconds, bulwark.act.seconds, act.seconds))
      .map(() => aimedBullet(muzzle, player, BULWARK.bulletSpeedPxPerSecond)),
    seed,
  };
}

/** Runs the cycle of a plate, a shell or a hatch on by one step. */
export function nextPlateAct(act: Act, timing: PlateTiming): Act {
  switch (act.step) {
    case 'waiting':
      return tickAct(act, timing.shutSeconds, 'attacking');
    case 'attacking':
      return tickAct(act, timing.openSeconds, 'resting');
    default:
      return tickAct(act, timing.closingSeconds, 'waiting');
  }
}

/** Marches with the formation, which moves it. It only opens and shuts its shell, and never fires. */
export function turnMirror(mirror: Enemy, { seed }: EnemyScene): EnemyUpdate {
  return { enemy: { ...mirror, act: nextPlateAct(mirror.act, MIRROR) }, seed };
}

/** What a shut mirror makes of a shot that hits it at this height. */
export function returnedBullet(mirror: Point, shotYPx: number): Bullet {
  const angle = Math.PI - (shotYPx - mirror.y) * MIRROR.slantRadiansPerPx;
  const from = { x: mirror.x + MIRROR.returnOffsetXPx, y: shotYPx };
  return bulletAtAngle(from, angle, MIRROR.returnedSpeedPxPerSecond);
}

/** Flies behind the ship with the least health left, and gives it back one hit a second. */
export function moveMender(mender: Enemy, { enemies, waiting, seed }: EnemyScene): EnemyUpdate {
  const { course } = mender;
  if (course.kind !== 'holding' || course.extra.kind !== 'repair') {
    throw new Error(`A mender can't be ${course.kind} without its work`);
  }
  // With nobody left to repair, it would only make the player wait.
  if (![...enemies, ...waiting].some(canBeRepaired)) return { enemy: startLeaving(mender), seed };

  const { homeYPx } = course.extra;
  const patient = mostDamaged(enemies);
  const holdPoint =
    patient === undefined ? idlePlace(homeYPx, course.stayedSeconds) : workPlace(patient);
  const moved = hold(
    mender,
    { ...course, holdPoint, extra: { kind: 'repair', homeYPx, targetId: patient?.id } },
    patient === undefined ? MENDER.idleSpeedPxPerSecond : MENDER.speedPxPerSecond,
  );
  if (moved.course.kind !== 'holding') return { enemy: moved, seed };

  if (patient === undefined || distanceBetween(moved, holdPoint) >= MENDER.linkDistancePx) {
    return { enemy: { ...moved, act: { step: 'waiting', seconds: 0 } }, seed };
  }
  if (mender.act.step !== 'attacking') {
    return { enemy: { ...moved, act: { step: 'attacking', seconds: 0 } }, seed };
  }
  const act = tickAct(mender.act, MENDER.healIntervalSeconds, 'attacking');
  if (act.seconds > 0) return { enemy: { ...moved, act }, seed };
  return {
    enemy: { ...moved, act },
    healedIds: [patient.id],
    events: [{ kind: 'enemyMended', x: patient.x, y: patient.y }],
    seed,
  };
}

/** Menders help each other as little as themselves, and can't follow a turret on the ground. */
function canBeRepaired({ kind, course }: Enemy): boolean {
  return kind !== 'mender' && kind !== 'turret' && course.kind !== 'leaving';
}

/** The damaged ship with the least health left. */
function mostDamaged(enemies: readonly Enemy[]): Enemy | undefined {
  return enemies
    .filter((enemy) => canBeRepaired(enemy) && enemy.health < ENEMIES[enemy.kind].health)
    .sort((a, b) => a.health - b.health)[0];
}

function idlePlace(homeYPx: number, stayedSeconds: number): Point {
  const swayPx = Math.sin(stayedSeconds * MENDER.idleRadiansPerSecond) * MENDER.idleSwayPx;
  return { x: MENDER.idleXPx, y: withinHeights(homeYPx + swayPx) };
}

function workPlace(patient: Point): Point {
  return { x: patient.x + MENDER.workOffsetXPx, y: withinHeights(patient.y + MENDER.workOffsetYPx) };
}

function withinHeights(yPx: number): number {
  return Math.max(SOLO.minYPx, Math.min(SOLO.maxYPx, yPx));
}

function distanceBetween(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Gives ships their hits back, up to the full health of their kind. */
export function healShips(enemies: readonly Enemy[], healedIds: readonly number[]): readonly Enemy[] {
  if (healedIds.length === 0) return enemies;
  return enemies.map((enemy) => {
    const hits = healedIds.filter((id) => id === enemy.id).length;
    return { ...enemy, health: Math.min(ENEMIES[enemy.kind].health, enemy.health + hits) };
  });
}
