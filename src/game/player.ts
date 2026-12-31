import { BEAM, FIELD, PLAYER, STEP_SECONDS, WEAPONS, WEB } from './config';
import { velocityAtAngle } from './projectiles';
import { countDown, countUp } from './timers';
import type { Beam, GameEvent, Input, Player, Point, Shot, WeaponKind } from './types';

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
    shieldSeconds: 0,
    slowSeconds: 0,
  };
}

export function isFullyCharged(player: Player): boolean {
  return player.chargedSeconds >= BEAM.chargeSeconds;
}

/** False for a moment after losing a life, and while a shield is active. */
export function canBeHurt(player: Player): boolean {
  return player.invulnerableSeconds === 0 && player.shieldSeconds === 0;
}

export interface PlayerUpdate {
  readonly player: Player;
  readonly fired: readonly (Shot | Beam)[];
  readonly events: readonly GameEvent[];
}

/** What the next trigger pull fires. */
export interface Trigger {
  readonly weapon: WeaponKind;
  readonly volleyId: number;
}

export function updatePlayer(player: Player, input: Input, trigger: Trigger): PlayerUpdate {
  const moved = movePlayer(player, input);
  const rested: Player = {
    ...moved,
    shotCooldownSeconds: countDown(player.shotCooldownSeconds),
    invulnerableSeconds: countDown(player.invulnerableSeconds),
    shieldSeconds: countDown(player.shieldSeconds),
    slowSeconds: countDown(player.slowSeconds),
  };
  const noseX = moved.x + PLAYER.drawing.widthPx / 2;

  if (input.charge) {
    const chargedSeconds = countUp(player.chargedSeconds, BEAM.chargeSeconds);
    const charging: Player = { ...rested, chargedSeconds };
    const isNowReady = isFullyCharged(charging) && !isFullyCharged(player);
    return {
      player: charging,
      fired: [],
      events: isNowReady ? [{ kind: 'beamReady', x: noseX, y: moved.y }] : [],
    };
  }

  const released: Player = { ...rested, chargedSeconds: 0 };
  if (isFullyCharged(player)) {
    return {
      player: released,
      fired: [
        {
          kind: 'beam',
          volleyId: trigger.volleyId,
          x: noseX + BEAM.size.widthPx / 2,
          y: moved.y,
          cameFrom: { x: noseX, y: moved.y },
          hitEnemyIds: [],
        },
      ],
      events: [{ kind: 'beamFired', x: noseX, y: moved.y }],
    };
  }

  if (input.fire && released.shotCooldownSeconds === 0) {
    return {
      player: { ...released, shotCooldownSeconds: WEAPONS[trigger.weapon].intervalSeconds },
      fired: fireWeapon(trigger, { x: noseX, y: moved.y }),
      events: [{ kind: 'shotFired', x: noseX, y: moved.y, weapon: trigger.weapon }],
    };
  }

  return { player: released, fired: [], events: [] };
}

function fireWeapon({ weapon, volleyId }: Trigger, from: Point): Shot[] {
  const { anglesDegrees, speedPxPerSecond, rangePx } = WEAPONS[weapon];
  return anglesDegrees.map((degrees) => ({
    kind: 'shot',
    weapon,
    volleyId,
    x: from.x,
    y: from.y,
    ...velocityAtAngle((degrees * Math.PI) / 180, speedPxPerSecond),
    rangeLeftPx: rangePx,
    cameFrom: from,
    hitEnemyIds: [],
  }));
}

export function movePlayer(player: Player, input: Input): Player {
  const length = Math.max(1, Math.hypot(input.moveX, input.moveY));
  const speedShare = player.slowSeconds > 0 ? WEB.speedShare : 1;
  const distancePx = (PLAYER.speedPxPerSecond * speedShare * STEP_SECONDS) / length;
  return {
    ...player,
    x: clamp(player.x + input.moveX * distancePx, LIMITS.left, LIMITS.right),
    y: clamp(player.y + input.moveY * distancePx, LIMITS.top, LIMITS.bottom),
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
