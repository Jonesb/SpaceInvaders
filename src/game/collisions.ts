import { BEAM, ENEMIES, PLAYER, WEAPONS } from './config';
import type { SizePx } from './config';
import { defenceOf } from './defenders';
import { canBeHurt } from './player';
import { projectileSize } from './projectiles';
import type { Beam, Enemy, GameEvent, Player, Point, Projectile, Shot } from './types';

export function overlaps(a: Point, aSize: SizePx, b: Point, bSize: SizePx): boolean {
  return (
    Math.abs(a.x - b.x) < (aSize.widthPx + bSize.widthPx) / 2 &&
    Math.abs(a.y - b.y) < (aSize.heightPx + bSize.heightPx) / 2
  );
}

export interface EnemyHits {
  readonly enemies: readonly Enemy[];
  readonly projectiles: readonly Projectile[];
  readonly points: number;
  readonly destroyed: readonly Enemy[];
  /** Volleys that did damage in this step. A volley can be listed more than once. */
  readonly hitVolleyIds: readonly number[];
  readonly events: readonly GameEvent[];
}

/** Applies the player's shots and beams to the enemies. Most shots stop at the first enemy they meet. */
export function hitEnemies(
  startingEnemies: readonly Enemy[],
  startingProjectiles: readonly Projectile[],
): EnemyHits {
  let enemies = startingEnemies;
  let points = 0;
  const projectiles: Projectile[] = [];
  const destroyed: Enemy[] = [];
  const hitVolleyIds: number[] = [];
  const events: GameEvent[] = [];

  /** Does nothing to an enemy behind a shield, however the damage reaches it. */
  const damage = (target: Enemy, amount: number, by: Shot | Beam): void => {
    if (defenceOf(target) === 'blocks') return;
    hitVolleyIds.push(by.volleyId);
    const health = target.health - amount;
    if (health > 0) {
      enemies = enemies.map((enemy) => (enemy.id === target.id ? { ...enemy, health } : enemy));
      events.push({ kind: 'hit', x: target.x, y: target.y });
      return;
    }
    const { points: reward, size } = ENEMIES[target.kind];
    enemies = enemies.filter((enemy) => enemy.id !== target.id);
    points += reward;
    destroyed.push(target);
    events.push({ kind: 'explosion', x: target.x, y: target.y, sizePx: size.widthPx });
  };

  /** What a direct hit does. Splash is quieter: a shield stops it without a sign. */
  const strike = (target: Enemy, amount: number, by: Shot | Beam): void => {
    if (defenceOf(target) === 'blocks') {
      const x = target.x - ENEMIES[target.kind].size.widthPx / 2;
      events.push({ kind: 'shotBlocked', x, y: by.y });
    }
    damage(target, amount, by);
  };

  for (const projectile of startingProjectiles) {
    if (projectile.kind === 'bullet') {
      projectiles.push(projectile);
      continue;
    }

    const touched = enemies.filter((enemy) =>
      overlaps(projectile, projectileSize(projectile), enemy, ENEMIES[enemy.kind].size),
    );

    const weapon = projectile.kind === 'shot' ? WEAPONS[projectile.weapon] : undefined;
    if (weapon === undefined || weapon.isPiercing) {
      const newlyHit = touched.filter((enemy) => !projectile.hitEnemyIds.includes(enemy.id));
      for (const enemy of newlyHit) strike(enemy, weapon?.damage ?? BEAM.damage, projectile);
      projectiles.push({
        ...projectile,
        hitEnemyIds: [...projectile.hitEnemyIds, ...newlyHit.map((enemy) => enemy.id)],
      });
      continue;
    }

    const [first, ...others] = touched;
    if (first === undefined) {
      projectiles.push(projectile);
      continue;
    }
    const target = others.reduce(
      (leftmost, enemy) => (enemy.x < leftmost.x ? enemy : leftmost),
      first,
    );
    strike(target, weapon.damage, projectile);
    if (weapon.splash !== undefined) {
      const { radiusPx, damage: splashDamage } = weapon.splash;
      events.push({ kind: 'shellBurst', x: target.x, y: target.y, radiusPx });
      const splashed = enemies.filter(
        (enemy) =>
          enemy.id !== target.id &&
          Math.hypot(enemy.x - target.x, enemy.y - target.y) <= radiusPx,
      );
      for (const enemy of splashed) damage(enemy, splashDamage, projectile);
    }
  }

  return { enemies, projectiles, points, destroyed, hitVolleyIds, events };
}

/** True when a bullet or an enemy touches a player who can be hurt. */
export function isPlayerHit(
  player: Player,
  enemies: readonly Enemy[],
  projectiles: readonly Projectile[],
): boolean {
  if (!canBeHurt(player)) return false;
  return (
    enemies.some((enemy) => overlaps(player, PLAYER.hitbox, enemy, ENEMIES[enemy.kind].size)) ||
    projectiles.some(
      (projectile) =>
        projectile.kind === 'bullet' &&
        overlaps(player, PLAYER.hitbox, projectile, projectileSize(projectile)),
    )
  );
}
