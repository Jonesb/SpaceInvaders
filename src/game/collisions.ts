import { BEAM, ENEMIES, MINE, PLAYER, WEAPONS } from './config';
import type { SizePx } from './config';
import { defenceOf } from './defenders';
import { canBeHurt } from './player';
import { isPlayerShot, projectileSize } from './projectiles';
import type { Beam, Enemy, GameEvent, Mine, Player, Point, Projectile, Shot } from './types';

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
  /** Volleys that did damage or destroyed a mine in this step. One can be listed more than once. */
  readonly hitVolleyIds: readonly number[];
  readonly events: readonly GameEvent[];
}

/** Applies the player's shots and beams to the enemies and mines. Most stop at the first one they meet. */
export function hitEnemies(
  startingEnemies: readonly Enemy[],
  startingProjectiles: readonly Projectile[],
): EnemyHits {
  let enemies = startingEnemies;
  let hazards = startingProjectiles.filter((projectile) => !isPlayerShot(projectile));
  let points = 0;
  const shots: (Shot | Beam)[] = [];
  const destroyed: Enemy[] = [];
  const hitVolleyIds: number[] = [];
  const events: GameEvent[] = [];

  /** Does nothing to an enemy that is hidden or behind a shield, however the damage reaches it. */
  const damage = (target: Enemy, amount: number, by: Shot | Beam): void => {
    if (defenceOf(target) !== 'open') return;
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

  /** Destroys a mine, which then doesn't burst. It is worth no points. */
  const defuse = (mine: Mine, by: Shot | Beam): void => {
    hazards = hazards.filter((hazard) => hazard !== mine);
    hitVolleyIds.push(by.volleyId);
    events.push({ kind: 'explosion', x: mine.x, y: mine.y, sizePx: MINE.size.widthPx });
  };

  for (const projectile of startingProjectiles.filter(isPlayerShot)) {
    const size = projectileSize(projectile);
    const touched = enemies.filter(
      (enemy) =>
        defenceOf(enemy) !== 'hidden' &&
        overlaps(projectile, size, enemy, ENEMIES[enemy.kind].size),
    );
    const touchedMines = hazards
      .filter((hazard) => hazard.kind === 'mine')
      .filter((mine) => overlaps(projectile, size, mine, MINE.size));

    const weapon = projectile.kind === 'shot' ? WEAPONS[projectile.weapon] : undefined;
    if (weapon === undefined || weapon.isPiercing) {
      const newlyHit = touched.filter((enemy) => !projectile.hitEnemyIds.includes(enemy.id));
      for (const enemy of newlyHit) strike(enemy, weapon?.damage ?? BEAM.damage, projectile);
      for (const mine of touchedMines) defuse(mine, projectile);
      shots.push({
        ...projectile,
        hitEnemyIds: [...projectile.hitEnemyIds, ...newlyHit.map((enemy) => enemy.id)],
      });
      continue;
    }

    const [first, ...others] = [...touched, ...touchedMines];
    if (first === undefined) {
      shots.push(projectile);
      continue;
    }
    const target = others.reduce(
      (leftmost, other) => (other.x < leftmost.x ? other : leftmost),
      first,
    );
    if (target.kind === 'mine') defuse(target, projectile);
    else strike(target, weapon.damage, projectile);
    if (weapon.splash !== undefined) {
      const { radiusPx, damage: splashDamage } = weapon.splash;
      events.push({ kind: 'shellBurst', x: target.x, y: target.y, radiusPx });
      const isInReach = ({ x, y }: Point): boolean =>
        Math.hypot(x - target.x, y - target.y) <= radiusPx;
      const splashed = enemies.filter(
        (enemy) => !(target.kind !== 'mine' && enemy.id === target.id) && isInReach(enemy),
      );
      const splashedMines = hazards.filter((hazard) => hazard.kind === 'mine').filter(isInReach);
      for (const enemy of splashed) damage(enemy, splashDamage, projectile);
      for (const mine of splashedMines) defuse(mine, projectile);
    }
  }

  return { enemies, projectiles: [...shots, ...hazards], points, destroyed, hitVolleyIds, events };
}

/** True when a bullet, a mine or an enemy that isn't hidden touches a player who can be hurt. */
export function isPlayerHit(
  player: Player,
  enemies: readonly Enemy[],
  projectiles: readonly Projectile[],
): boolean {
  if (!canBeHurt(player)) return false;
  return (
    enemies.some(
      (enemy) =>
        defenceOf(enemy) !== 'hidden' &&
        overlaps(player, PLAYER.hitbox, enemy, ENEMIES[enemy.kind].size),
    ) ||
    projectiles.some(
      (projectile) =>
        !isPlayerShot(projectile) &&
        overlaps(player, PLAYER.hitbox, projectile, projectileSize(projectile)),
    )
  );
}
