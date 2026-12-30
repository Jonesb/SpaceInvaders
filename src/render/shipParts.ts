import { PALETTE } from './palette';
import type { PartPose } from './poses';
import { drawCel, drawPosed, fillCircle } from './shapes';
import type { CelColours, CelShape } from './shapes';

export const VIOLET: CelColours = { base: PALETTE.violet, shade: PALETTE.violetShade, light: PALETTE.violetLight };
export const PLUM: CelColours = { base: PALETTE.plum, shade: PALETTE.plumShade, light: PALETTE.plumLight };
export const AMBER: CelColours = { base: PALETTE.amber, shade: PALETTE.amberShade, light: PALETTE.amberLight };

export function drawPart(context: CanvasRenderingContext2D, part: CelShape, pose: PartPose): void {
  drawPosed(context, pose, () => {
    drawCel(context, part, 2);
  });
}

export function drawEye(context: CanvasRenderingContext2D, x: number, y: number, radiusPx: number): void {
  fillCircle(context, x, y, radiusPx + 1.5, PALETTE.outline);
  fillCircle(context, x, y, radiusPx, PALETTE.coral);
  fillCircle(context, x - radiusPx * 0.3, y - radiusPx * 0.3, radiusPx * 0.4, PALETTE.hullLight);
}
