import { BEAM, ENEMIES, PLAYER, SHOT_HAZARD_SIZE_PX, WEAPONS, WEB } from './config';
import type { SizePx } from './config';
import { defenceOf, returnedBullet } from './defenders';
import { arcOf, isInArc } from './heavies';
import { canBeHurt } from './player';
import { isPlayerShot, projectileSize } from './projectiles';
import { beamOf, isInBeam } from './shooters';
import type {
  Beam,
  Bullet,
  Enemy,
  GameEvent,
  Mine,
  Player,
  Point,
  Projectile,
  Shot,
  Web,
} from './types';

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
  /** Volleys that did damage or destroyed a mine or a web in this step. One can be listed more than once. */
  readonly hitVolleyIds: readonly number[];
  readonly events: readonly GameEvent[];
}

/** What an enemy left or threw that one shot destroys. */
type Fragile = Mine | Web;

function isFragile(projectile: Projectile): projectile is Fragile {
  return projectile.kind === 'mine' || projectile.kind === 'web';
}

/** Applies the player's shots and beams to enemies, mines and webs. Most stop at the first one they meet. */
export function hitEnemies(
  startingEnemies: readonly Enemy[],
  startingProjectiles: readonly Projectile[],
): EnemyHits {
  let enemies = startingEnemies;
  let hazards = startingProjectiles.filter((projectile) => !isPlayerShot(projectile));
  let points = 0;
  const shots: (Shot | Beam)[] = [];
  const returned: Bullet[] = [];
  const destroyed: Enemy[] = [];
  const hitVolleyIds: number[] = [];
  const events: GameEvent[] = [];

  /** Does nothing to an enemy that is hidden or behind a shield, however the damage reaches it. */
  const damage = (target: Enemy, amount: number, by: Shot | Beam): void => {
    if (defenceOf(target, enemies) !== 'open') return;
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

  /** What a direct hit does. Splash is quieter: a shield stops it without a sign, and never returns it. */
  const strike = (target: Enemy, amount: number, by: Shot | Beam): void => {
    const defence = defenceOf(target, enemies);
    if (defence === 'blocks' || defence === 'returns') {
      const x = target.x - ENEMIES[target.kind].size.widthPx / 2;
      events.push({ kind: 'shotBlocked', x, y: by.y });
    }
    if (defence === 'returns') returned.push(returnedBullet(target, by.y));
    damage(target, amount, by);
  };

  /** Destroys a web, or a mine, which then doesn't burst. Neither is worth any points. */
  const clear = (target: Fragile, by: Shot | Beam): void => {
    hazards = hazards.filter((hazard) => hazard !== target);
    hitVolleyIds.push(by.volleyId);
    events.push({ kind: 'explosion', x: target.x, y: target.y, sizePx: SHOT_HAZARD_SIZE_PX });
  };

  for (const projectile of startingProjectiles.filter(isPlayerShot)) {
    const size = projectileSize(projectile);
    const touched = enemies.filter(
      (enemy) =>
        defenceOf(enemy, enemies) !== 'hidden' &&
        overlaps(projectile, size, enemy, ENEMIES[enemy.kind].size),
    );
    const touchedHazards = hazards
      .filter(isFragile)
      .filter((hazard) => overlaps(projectile, size, hazard, projectileSize(hazard)));

    const weapon = projectile.kind === 'shot' ? WEAPONS[projectile.weapon] : undefined;
    if (weapon === undefined || weapon.isPiercing) {
      const newlyHit = touched.filter((enemy) => !projectile.hitEnemyIds.includes(enemy.id));
      for (const enemy of newlyHit) strike(enemy, weapon?.damage ?? BEAM.damage, projectile);
      for (const hazard of touchedHazards) clear(hazard, projectile);
      shots.push({
        ...projectile,
        hitEnemyIds: [...projectile.hitEnemyIds, ...newlyHit.map((enemy) => enemy.id)],
      });
      continue;
    }

    const [first, ...others] = [...touched, ...touchedHazards];
    if (first === undefined) {
      shots.push(projectile);
      continue;
    }
    const target = others.reduce(
      (leftmost, other) => (other.x < leftmost.x ? other : leftmost),
      first,
    );
    const struckId = 'health' in target ? target.id : undefined;
    if ('health' in target) strike(target, weapon.damage, projectile);
    else clear(target, projectile);
    if (weapon.splash !== undefined) {
      const { radiusPx, damage: splashDamage } = weapon.splash;
      events.push({ kind: 'shellBurst', x: target.x, y: target.y, radiusPx });
      const isInReach = ({ x, y }: Point): boolean =>
        Math.hypot(x - target.x, y - target.y) <= radiusPx;
      const splashed = enemies.filter((enemy) => enemy.id !== struckId && isInReach(enemy));
      const splashedHazards = hazards.filter(isFragile).filter(isInReach);
      for (const enemy of splashed) damage(enemy, splashDamage, projectile);
      for (const hazard of splashedHazards) clear(hazard, projectile);
    }
  }

  return {
    enemies,
    projectiles: [...shots, ...hazards, ...returned],
    points,
    destroyed,
    hitVolleyIds,
    events,
  };
}

export interface WebCatch {
  readonly player: Player;
  readonly projectiles: readonly Projectile[];
  readonly events: readonly GameEvent[];
}

/** Uses up the webs that a player flies into. They fly on through one who can't be hurt. */
export function catchWebs(player: Player, projectiles: readonly Projectile[]): WebCatch {
  const isCaught = (projectile: Projectile): boolean =>
    projectile.kind === 'web' && overlaps(player, PLAYER.hitbox, projectile, WEB.size);
  if (!canBeHurt(player) || !projectiles.some(isCaught)) return { player, projectiles, events: [] };
  return {
    player: { ...player, slowSeconds: WEB.slowSeconds },
    projectiles: projectiles.filter((projectile) => !isCaught(projectile)),
    events: [{ kind: 'webCaught', x: player.x, y: player.y }],
  };
}

/**
 * True when a bullet, a mine, a shell, a beam, an arc or an enemy that isn't hidden touches a player who
 * can be hurt.
 */
export function isPlayerHit(
  player: Player,
  enemies: readonly Enemy[],
  projectiles: readonly Projectile[],
): boolean {
  if (!canBeHurt(player)) return false;
  return (
    enemies.some((enemy) => {
      const beam = beamOf(enemy);
      const arc = arcOf(enemy, enemies);
      return (
        (beam !== undefined && isInBeam(player, beam)) ||
        (arc !== undefined && isInArc(player, arc)) ||
        (defenceOf(enemy, enemies) !== 'hidden' &&
          overlaps(player, PLAYER.hitbox, enemy, ENEMIES[enemy.kind].size))
      );
    }) ||
    projectiles.some(
      (projectile) =>
        !isPlayerShot(projectile) &&
        projectile.kind !== 'web' &&
        overlaps(player, PLAYER.hitbox, projectile, projectileSize(projectile)),
    )
  );
}
