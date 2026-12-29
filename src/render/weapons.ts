import { BEAM, BULLET, WEAPONS } from '../game/config';
import type { Projectile } from '../game/types';
import { drawWeaponShot } from './arsenal';
import { PALETTE } from './palette';
import { fillCircle, fillPolygon, fillStar } from './shapes';

/** Draws a projectile around its centre. */
export function drawProjectile(
  context: CanvasRenderingContext2D,
  projectile: Projectile,
  seconds: number,
): void {
  switch (projectile.kind) {
    case 'shot': {
      if (projectile.weapon !== 'pulse') {
        drawWeaponShot(context, projectile, projectile.weapon, seconds);
        return;
      }
      const { widthPx, heightPx } = WEAPONS.pulse.size;
      fillDart(context, widthPx, heightPx, PALETTE.cyan);
      fillDart(context, widthPx * 0.7, heightPx * 0.5, PALETTE.hullLight);
      return;
    }
    case 'beam': {
      const { widthPx, heightPx } = BEAM.size;
      const ripplePx = Math.sin(seconds * 50) * 2;
      fillDart(context, widthPx, heightPx + ripplePx, PALETTE.cyanShade);
      fillDart(context, widthPx * 0.94, heightPx * 0.72, PALETTE.cyan);
      fillDart(context, widthPx * 0.84, heightPx * 0.34, PALETTE.hullLight);
      return;
    }
    case 'bullet': {
      const radiusPx = BULLET.size.widthPx / 2;
      fillCircle(context, 0, 0, radiusPx + 3, PALETTE.outline);
      fillCircle(context, 0, 0, radiusPx + 1.5, PALETTE.bulletRing);
      fillCircle(context, 0, 0, radiusPx - 1, PALETTE.bulletCore);
      return;
    }
  }
}

function fillDart(
  context: CanvasRenderingContext2D,
  widthPx: number,
  heightPx: number,
  colour: string,
): void {
  const x = widthPx / 2;
  const y = heightPx / 2;
  const shoulderX = x - Math.min(y * 1.4, widthPx * 0.4);
  fillPolygon(context, [[x, 0], [shoulderX, -y], [-x * 0.6, -y * 0.8], [-x, 0], [-x * 0.6, y * 0.8], [shoulderX, y]], colour);
}

/** Light gathering at the nose of the ship. `charge` runs from 0 to 1. */
export function drawCharge(
  context: CanvasRenderingContext2D,
  charge: number,
  seconds: number,
): void {
  if (charge <= 0) return;
  const FLECKS = 8;
  for (let i = 0; i < FLECKS; i++) {
    const travel = 1 - ((seconds * 2 + i / FLECKS) % 1);
    const angle = i * 2.4;
    const reachPx = 8 + travel * 34;
    fillCircle(
      context,
      Math.cos(angle) * reachPx,
      Math.sin(angle) * reachPx,
      1 + charge * 1.8,
      i % 2 === 0 ? PALETTE.cyan : PALETTE.cyanLight,
    );
  }
  if (charge >= 1) {
    context.save();
    context.rotate(seconds * 3);
    fillStar(context, 0, 0, 22, 6, PALETTE.cyan);
    context.restore();
  }
  fillCircle(context, 0, 0, 3 + charge * 8, PALETTE.cyan);
  fillCircle(context, 0, 0, 1 + charge * 5, PALETTE.hullLight);
}
