import type { BossScene, BossUpdate } from './boss';
import { BOSSES, STEP_SECONDS, STINGER } from './config';
import type { PartBox } from './config';
import { driftVertically } from './courses';
import { nextPlateAct, openness } from './defenders';
import { lobShell } from './hazards';
import { fanOfBullets } from './projectiles';
import { isDue } from './timers';
import type { Point, Shell, Stinger } from './types';

export function areClawsOpen({ act }: Stinger): boolean {
  return openness(act, STINGER) > 0.5;
}

export function stingerHull(stinger: Stinger): readonly PartBox[] {
  const claws = areClawsOpen(stinger) ? STINGER.openClaws : [STINGER.shutClaws];
  return [STINGER.body, ...claws];
}

/**
 * Lobs two shells while its claws are shut, and then opens them to fire three fans. From half
 * health down it also lunges at the player as they open.
 */
export function updateStinger(stinger: Stinger, { player, isAngry }: BossScene): BossUpdate {
  const { act } = stinger;
  const { yPx: y, direction } = driftVertically(
    stinger.y,
    stinger.direction,
    STINGER.driftSpeedPxPerSecond,
    BOSSES.stinger,
  );
  const x = nextX(stinger, isAngry);
  const next = nextPlateAct(act, STINGER);
  const boss: Stinger = { ...stinger, x, y, direction, act: next };
  switch (act.step) {
    case 'waiting': {
      const hasOpened = next.step === 'attacking';
      return {
        boss,
        shells: shellsDue(boss, stinger, player),
        events: isAngry && hasOpened ? [{ kind: 'enemyCharged', x, y }] : [],
      };
    }
    case 'attacking': {
      const muzzle = { x: x + STINGER.muzzleOffsetXPx, y: y + STINGER.muzzleOffsetYPx };
      return {
        boss,
        bullets: STINGER.fanSeconds
          .filter((seconds) => isDue(seconds, act))
          .flatMap(() =>
            fanOfBullets(muzzle, STINGER.fanAnglesDegrees, STINGER.bulletSpeedPxPerSecond),
          ),
      };
    }
    default:
      return { boss };
  }
}

function shellsDue({ x, y }: Point, { act }: Stinger, player: Point): Shell[] {
  const tail = { x: x + STINGER.tailOffsetXPx, y: y + STINGER.tailOffsetYPx };
  return STINGER.shells
    .filter(({ atSeconds }) => isDue(atSeconds, act))
    .map(({ offsetXPx, offsetYPx }) => {
      const targetY = player.y + offsetYPx;
      const target = {
        x: Math.min(STINGER.maxShellXPx, player.x + offsetXPx),
        y: Math.max(STINGER.minShellYPx, Math.min(STINGER.maxShellYPx, targetY)),
      };
      return lobShell(tail, target, STINGER.burst);
    });
}

function nextX({ x, act }: Stinger, isAngry: boolean): number {
  const isOpen = act.step === 'attacking';
  const isLunging = isAngry && isOpen && act.seconds < STINGER.lungeSeconds;
  const targetX = isLunging ? STINGER.lungeXPx : BOSSES.stinger.holdXPx;
  const ease = isOpen ? STINGER.openEasePerSecond : STINGER.shutEasePerSecond;
  return x + (targetX - x) * ease * STEP_SECONDS;
}
