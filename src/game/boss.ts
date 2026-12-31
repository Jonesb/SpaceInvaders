import { updateCarrier } from './carrier';
import { overlaps } from './collisions';
import { BEAM, BOSSES, CARRIER, FIELD, PLAYER, STEP_SECONDS, WEAPONS } from './config';
import type { PartBox, SizePx } from './config';
import type { BossAttack } from './levels';
import { canBeHurt } from './player';
import { isPlayerShot, projectileSize } from './projectiles';
import type { Boss, BossKind, Bullet, GameEvent, Player, Point, Projectile } from './types';

export function createBoss(kind: BossKind): Boss {
  const { spawnXPx: x, health } = BOSSES[kind];
  const y = (FIELD.playTopPx + FIELD.playBottomPx) / 2;
  return { kind, x, y, health, direction: 1, fireCooldownSeconds: CARRIER.calmFireIntervalSeconds };
}

/** A part of a boss, where it is on the field now. */
export interface BossPart extends Point {
  readonly size: SizePx;
}

function partOf(boss: Point, { offsetXPx, offsetYPx, widthPx, heightPx }: PartBox): BossPart {
  return { x: boss.x + offsetXPx, y: boss.y + offsetYPx, size: { widthPx, heightPx } };
}

/** Where the core is, whether or not anything can reach it now. */
export function corePlace(boss: Boss): BossPart {
  return partOf(boss, BOSSES[boss.kind].core);
}

/** The core, for as long as it can be hurt. */
export function bossCore(boss: Boss): BossPart | undefined {
  return corePlace(boss);
}

/** Everything that stops shots without taking damage. */
export function bossHull(boss: Boss): readonly BossPart[] {
  return CARRIER.hull.map((box) => partOf(boss, box));
}

/** The second phase, from half health down. */
export function isBossAngry(boss: Boss): boolean {
  return boss.health <= BOSSES[boss.kind].health / 2;
}

/** What the rules of one kind of boss can look at. */
export interface BossScene {
  readonly player: Point;
  readonly isAngry: boolean;
}

/** What a boss did in one step. */
export interface BossUpdate {
  readonly boss: Boss;
  readonly bullets?: readonly Bullet[];
}

/** Brings a boss in from the right. Once it is in place, the rules of its own kind take over. */
export function updateBoss(boss: Boss, player: Point, attack: BossAttack): BossUpdate {
  const { holdXPx, arrivalSpeedPxPerSecond } = BOSSES[boss.kind];
  if (boss.x > holdXPx) {
    const x = Math.max(holdXPx, boss.x - arrivalSpeedPxPerSecond * STEP_SECONDS);
    return { boss: { ...boss, x } };
  }
  return updateCarrier(boss, { player, isAngry: isBossAngry(boss) }, attack);
}

export interface BossHits {
  readonly boss: Boss;
  readonly projectiles: readonly Projectile[];
  readonly events: readonly GameEvent[];
}

/** Stops shots and beams at the boss. Only the ones that reach an open core do damage. */
export function hitBoss(boss: Boss, startingProjectiles: readonly Projectile[]): BossHits {
  const core = bossCore(boss);
  const hull = bossHull(boss);
  let health = boss.health;
  const events: GameEvent[] = [];
  const projectiles = startingProjectiles.filter((projectile) => {
    if (!isPlayerShot(projectile)) return true;
    const size = projectileSize(projectile);
    const noseX = projectile.x + size.widthPx / 2;
    if (core !== undefined && overlaps(projectile, size, core, core.size)) {
      health -= projectile.kind === 'beam' ? BEAM.damage : WEAPONS[projectile.weapon].damage;
      events.push({ kind: 'coreHit', x: noseX, y: projectile.y, by: projectile.kind });
      return false;
    }
    return !hull.some((part) => overlaps(projectile, size, part, part.size));
  });
  const damaged: Boss = { ...boss, health: Math.max(0, health) };
  if (!isBossAngry(boss) && isBossAngry(damaged) && damaged.health > 0) {
    const { x, y } = corePlace(boss);
    events.push({ kind: 'bossAngered', x, y });
  }
  return { boss: damaged, projectiles, events };
}

export function isPlayerTouchingBoss(player: Player, boss: Boss): boolean {
  const core = bossCore(boss);
  const parts = core === undefined ? bossHull(boss) : [...bossHull(boss), core];
  return (
    canBeHurt(player) &&
    parts.some((part) => overlaps(player, PLAYER.hitbox, part, part.size))
  );
}
