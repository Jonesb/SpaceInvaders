import { MINE, SHELL, WEB } from './config';
import { bulletAtAngle, velocityAtAngle } from './projectiles';
import { countDown, countUp } from './timers';
import type { Bullet, GameEvent, Mine, Point, Projectile, Shell, Web } from './types';

export function layMine({ x, y }: Point): Mine {
  return { kind: 'mine', x, y, ageSeconds: 0, armedSeconds: undefined };
}

/** Lobs a shell so that it is level with the target, and right beside it, when its fuse runs out. */
export function lobShell({ x, y }: Point, target: Point): Shell {
  const { fuseSeconds, fallPxPerSecondSquared, landingOffsetXPx } = SHELL;
  return {
    kind: 'shell',
    x,
    y,
    velocityXPxPerSecond: (target.x + landingOffsetXPx - x) / fuseSeconds,
    velocityYPxPerSecond: (target.y - y) / fuseSeconds - (fallPxPerSecondSquared * fuseSeconds) / 2,
    fuseSeconds,
  };
}

/** Flies straight at where the target is now. */
export function spitWeb({ x, y }: Point, target: Point): Web {
  const angle = Math.atan2(target.y - y, target.x - x);
  return { kind: 'web', x, y, ...velocityAtAngle(angle, WEB.speedPxPerSecond) };
}

export interface HazardUpdate {
  readonly projectiles: readonly Projectile[];
  readonly events: readonly GameEvent[];
}

/** Runs the timers of whatever bursts by itself. `moveProjectiles` moves it. */
export function updateHazards(projectiles: readonly Projectile[], player: Point): HazardUpdate {
  const events: GameEvent[] = [];
  const updated = projectiles.flatMap((projectile): readonly Projectile[] => {
    const { x, y } = projectile;
    switch (projectile.kind) {
      case 'mine': {
        const mine = tickMine(projectile, player);
        if (mine === undefined) {
          events.push({ kind: 'ringBurst', x, y });
          return burstAt(projectile, MINE);
        }
        if (projectile.armedSeconds === undefined && mine.armedSeconds !== undefined) {
          events.push({ kind: 'enemyWarning', x, y });
        }
        return [mine];
      }
      case 'shell': {
        const fuseSeconds = countDown(projectile.fuseSeconds);
        if (fuseSeconds > 0) return [{ ...projectile, fuseSeconds }];
        events.push({ kind: 'ringBurst', x, y });
        return burstAt(projectile, SHELL);
      }
      default:
        return [projectile];
    }
  });
  return { projectiles: updated, events };
}

/** A mine that is near the player, or old enough, starts to blink. Returns nothing once it bursts. */
function tickMine(mine: Mine, player: Point): Mine | undefined {
  if (mine.armedSeconds !== undefined) {
    const armedSeconds = countUp(mine.armedSeconds, MINE.blinkSeconds);
    return armedSeconds === MINE.blinkSeconds ? undefined : { ...mine, armedSeconds };
  }
  const ageSeconds = countUp(mine.ageSeconds, MINE.maxAgeSeconds);
  const isNear = Math.hypot(player.x - mine.x, player.y - mine.y) < MINE.triggerDistancePx;
  const isArmed = isNear || ageSeconds === MINE.maxAgeSeconds;
  return { ...mine, ageSeconds, armedSeconds: isArmed ? 0 : undefined };
}

interface Ring {
  readonly bulletCount: number;
  readonly firstAngleRadians: number;
  readonly bulletSpeedPxPerSecond: number;
}

export function burstAt(centre: Point, ring: Ring): Bullet[] {
  const { bulletCount, firstAngleRadians, bulletSpeedPxPerSecond } = ring;
  return Array.from({ length: bulletCount }, (_, i) =>
    bulletAtAngle(
      centre,
      firstAngleRadians + (i / bulletCount) * Math.PI * 2,
      bulletSpeedPxPerSecond,
    ),
  );
}
