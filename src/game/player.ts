import { BEAM, FIELD, PLAYER, SHOT, STEP_SECONDS } from './config';
import { countDown, countUp } from './timers';
import type { GameEvent, Input, Player, Projectile } from './types';

const LIMITS = {
  left: FIELD.defenceLineXPx + PLAYER.drawing.widthPx / 2,
  right: FIELD.widthPx - PLAYER.drawing.widthPx / 2,
  top: FIELD.playTopPx + PLAYER.drawing.heightPx / 2,
  bottom: FIELD.playBottomPx - PLAYER.drawing.heightPx / 2,
};

export function createPlayer(invulnerableSeconds = 0): Player {
  return {
    x: PLAYER.startXPx,
    y: PLAYER.startYPx,
    shotCooldownSeconds: 0,
    chargedSeconds: 0,
    invulnerableSeconds,
  };
}

export function isFullyCharged(player: Player): boolean {
  return player.chargedSeconds >= BEAM.chargeSeconds;
}

export interface PlayerUpdate {
  readonly player: Player;
  readonly fired: readonly Projectile[];
  readonly events: readonly GameEvent[];
}

export function updatePlayer(player: Player, input: Input): PlayerUpdate {
  const moved = move(player, input);
  const rested: Player = {
    ...moved,
    shotCooldownSeconds: countDown(player.shotCooldownSeconds),
    invulnerableSeconds: countDown(player.invulnerableSeconds),
  };
  const noseX = moved.x + PLAYER.drawing.widthPx / 2;

  if (input.charge) {
    const chargedSeconds = countUp(player.chargedSeconds, BEAM.chargeSeconds);
    return { player: { ...rested, chargedSeconds }, fired: [], events: [] };
  }

  const released: Player = { ...rested, chargedSeconds: 0 };
  if (isFullyCharged(player)) {
    return {
      player: released,
      fired: [{ kind: 'beam', x: noseX + BEAM.size.widthPx / 2, y: moved.y, hitEnemyIds: [] }],
      events: [{ kind: 'beamFired', x: noseX, y: moved.y }],
    };
  }

  if (input.fire && released.shotCooldownSeconds === 0) {
    return {
      player: { ...released, shotCooldownSeconds: SHOT.intervalSeconds },
      fired: [{ kind: 'shot', x: noseX, y: moved.y }],
      events: [{ kind: 'shotFired', x: noseX, y: moved.y }],
    };
  }

  return { player: released, fired: [], events: [] };
}

function move(player: Player, input: Input): Player {
  const length = Math.max(1, Math.hypot(input.moveX, input.moveY));
  const distancePx = (PLAYER.speedPxPerSecond * STEP_SECONDS) / length;
  return {
    ...player,
    x: clamp(player.x + input.moveX * distancePx, LIMITS.left, LIMITS.right),
    y: clamp(player.y + input.moveY * distancePx, LIMITS.top, LIMITS.bottom),
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
