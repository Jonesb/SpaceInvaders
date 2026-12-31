import { BEAM, BULLET, FIELD, SHELL, WEAPONS } from '../game/config';
import type { Point, Projectile } from '../game/types';
import { drawWeaponShot } from './arsenal';
import { PALETTE } from './palette';
import { poseFrame } from './poses';
import { fillCircle, fillPolygon, fillStar } from './shapes';
import { drawMine } from './shooters';
import { drawWeb } from './tricksters';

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
      fillPolygon(context, [[-widthPx * 0.3, -1.8], [-widthPx * 1.5, 0], [-widthPx * 0.3, 1.8]], PALETTE.cyanShade);
      fillPolygon(context, [[-widthPx * 0.3, -0.9], [-widthPx, 0], [-widthPx * 0.3, 0.9]], PALETTE.cyanLight);
      fillDart(context, widthPx, heightPx, PALETTE.cyan);
      fillDart(context, widthPx * 0.7, heightPx * 0.5, PALETTE.hullLight);
      return;
    }
    case 'beam': {
      const { widthPx, heightPx } = BEAM.size;
      const ripplePx = Math.sin(seconds * 50) * 2;
      fillDart(context, widthPx, heightPx + ripplePx, PALETTE.cyanShade);
      fillDart(context, widthPx * 0.94, heightPx * 0.72, PALETTE.cyan);
      fillDart(context, widthPx * 0.84, heightPx * 0.4, PALETTE.cyanLight);
      fillDart(context, widthPx * 0.8, heightPx * 0.24, PALETTE.hullLight);
      drawRibbons(context, seconds);
      return;
    }
    case 'bullet':
      drawBall(context, BULLET.size.widthPx / 2);
      return;
    case 'shell':
      drawBall(context, SHELL.size.widthPx / 2);
      return;
    case 'mine':
      drawMine(context, projectile, poseFrame(seconds));
      return;
    case 'web':
      drawWeb(context, poseFrame(seconds));
      return;
  }
}

/** Points up from just under the status bar at a shell that the bar hides, so that its fall is no surprise. */
export function drawHiddenShellMark(context: CanvasRenderingContext2D, { x, y }: Point): void {
  if (y + SHELL.size.heightPx / 2 > FIELD.playTopPx) return;
  const tipY = FIELD.playTopPx + 3;
  fillPolygon(context, [[x, tipY], [x + 12, tipY + 14], [x - 12, tipY + 14]], PALETTE.outline);
  fillPolygon(context, [[x, tipY + 4], [x + 7, tipY + 12], [x - 7, tipY + 12]], PALETTE.bulletRing);
}

/** What every plain bullet looks like, at any size. */
function drawBall(context: CanvasRenderingContext2D, radiusPx: number): void {
  fillCircle(context, 0, 0, radiusPx + 3, PALETTE.outline);
  fillCircle(context, 0, 0, radiusPx + 1.5, PALETTE.bulletRing);
  fillCircle(context, 0, 0, radiusPx - 1, PALETTE.bulletCore);
  fillCircle(context, -radiusPx * 0.24, -radiusPx * 0.26, radiusPx * 0.24, PALETTE.hullLight);
}

/** Two strands that wind around the beam. */
function drawRibbons(context: CanvasRenderingContext2D, seconds: number): void {
  const { widthPx, heightPx } = BEAM.size;
  for (const [side, colour] of [[1, PALETTE.cyanLight], [-1, PALETTE.hullLight]] as const) {
    context.beginPath();
    for (let x = -widthPx * 0.32; x <= widthPx * 0.36; x += 6) {
      context.lineTo(x, side * Math.sin(x * 0.11 - seconds * 30) * heightPx * 0.42);
    }
    context.strokeStyle = colour;
    context.lineWidth = 1.8;
    context.lineJoin = 'round';
    context.stroke();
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
  context.save();
  context.rotate(-seconds * 2);
  context.beginPath();
  for (let segment = 0; segment < 6; segment++) {
    const from = (segment * Math.PI) / 3;
    const ringPx = 26 - charge * 8;
    context.moveTo(Math.cos(from) * ringPx, Math.sin(from) * ringPx);
    context.arc(0, 0, ringPx, from, from + 0.2 + charge * 0.5);
  }
  context.strokeStyle = PALETTE.cyanLight;
  context.lineWidth = 2;
  context.stroke();
  context.restore();
  if (charge >= 1) {
    context.save();
    context.rotate(seconds * 3);
    fillStar(context, 0, 0, 22, 6, PALETTE.cyan);
    context.restore();
  }
  fillCircle(context, 0, 0, 3 + charge * 8, PALETTE.cyan);
  fillCircle(context, 0, 0, 1 + charge * 5, PALETTE.hullLight);
}
