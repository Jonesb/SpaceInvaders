import { MINE } from './config';
import { bulletAtAngle } from './projectiles';
import { countUp } from './timers';
import type { Bullet, GameEvent, Mine, Point, Projectile } from './types';

export function layMine({ x, y }: Point): Mine {
  return { kind: 'mine', x, y, ageSeconds: 0, armedSeconds: undefined };
}

export interface HazardUpdate {
  readonly projectiles: readonly Projectile[];
  readonly events: readonly GameEvent[];
}

/** Runs the timers of whatever bursts by itself. `moveProjectiles` moves it. */
export function updateHazards(projectiles: readonly Projectile[], player: Point): HazardUpdate {
  const events: GameEvent[] = [];
  const updated = projectiles.flatMap((projectile): readonly Projectile[] => {
    if (projectile.kind !== 'mine') return [projectile];
    const { x, y } = projectile;
    const mine = tickMine(projectile, player);
    if (mine === undefined) {
      events.push({ kind: 'ringBurst', x, y });
      return burstOf(projectile);
    }
    if (projectile.armedSeconds === undefined && mine.armedSeconds !== undefined) {
      events.push({ kind: 'enemyWarning', x, y });
    }
    return [mine];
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

function burstOf(mine: Mine): Bullet[] {
  const { bulletCount, firstAngleRadians, bulletSpeedPxPerSecond } = MINE;
  return Array.from({ length: bulletCount }, (_, i) =>
    bulletAtAngle(
      mine,
      firstAngleRadians + (i / bulletCount) * Math.PI * 2,
      bulletSpeedPxPerSecond,
    ),
  );
}
