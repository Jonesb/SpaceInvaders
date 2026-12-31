import { isBossAngry } from '../game/boss';
import { BOSSES } from '../game/config';
import type { Boss } from '../game/types';
import { PALETTE } from './palette';
import { drawWire } from './shipParts';

export interface CoreLook {
  /** From 0 to 1, for a core that was just hit. */
  readonly coreGlow: number;
  readonly seconds: number;
  /** How much of its height shows, for a boss that can hide its core. 1 if it is left out. */
  readonly heightScale?: number;
}

/** The bright core marks the only place that takes damage. It turns coral at half health. */
export function drawCore(
  context: CanvasRenderingContext2D,
  boss: Boss,
  { coreGlow, seconds, heightScale = 1 }: CoreLook,
): void {
  const { offsetXPx, offsetYPx, widthPx, heightPx } = BOSSES[boss.kind].core;
  const isAngry = isBossAngry(boss);
  const halfWidthPx = widthPx / 2;
  const halfHeightPx = heightPx / 2;
  const pulse = 0.85 + Math.sin(seconds * (isAngry ? 9 : 4)) * 0.1;
  const ellipse = (scale: number, colour: string): void => {
    context.beginPath();
    context.ellipse(0, 0, halfWidthPx * scale, halfHeightPx * scale, 0, 0, Math.PI * 2);
    context.fillStyle = colour;
    context.fill();
  };
  context.save();
  context.translate(offsetXPx, offsetYPx);
  context.scale(1, heightScale);
  if (coreGlow > 0) ellipse(1.12 + coreGlow * 0.14, isAngry ? PALETTE.coralLight : PALETTE.cyanLight);
  ellipse(1.12, PALETTE.outline);
  ellipse(1, isAngry ? PALETTE.coralShade : PALETTE.cyanShade);

  context.save();
  context.beginPath();
  context.ellipse(0, 0, halfWidthPx * 0.9, halfHeightPx * 0.92, 0, 0, Math.PI * 2);
  context.setLineDash([9, 4]);
  context.lineDashOffset = -seconds * 10;
  context.lineWidth = 2.2;
  context.strokeStyle = isAngry ? PALETTE.coralLight : PALETTE.cyanLight;
  context.stroke();
  context.restore();

  ellipse(pulse * 0.78, isAngry ? PALETTE.coral : PALETTE.cyan);

  context.beginPath();
  for (let blade = 0; blade < 8; blade++) {
    const angle = (blade * Math.PI) / 4 + 0.2;
    const [innerX, innerY] = [Math.cos(angle) * halfWidthPx, Math.sin(angle) * halfHeightPx];
    const outerX = Math.cos(angle + 0.5) * halfWidthPx;
    const outerY = Math.sin(angle + 0.5) * halfHeightPx;
    context.moveTo(innerX * pulse * 0.4, innerY * pulse * 0.4);
    context.lineTo(outerX * pulse * 0.78, outerY * pulse * 0.78);
  }
  context.lineWidth = 1.5;
  context.strokeStyle = isAngry ? PALETTE.coralShade : PALETTE.cyanShade;
  context.stroke();

  ellipse(pulse * (0.45 + coreGlow * 0.2), PALETTE.hullLight);
  context.restore();
}

/** Battle damage from half health down. */
export function drawCracks(context: CanvasRenderingContext2D, cracks: Path2D): void {
  drawWire(context, cracks, PALETTE.coral, 1.6);
}
