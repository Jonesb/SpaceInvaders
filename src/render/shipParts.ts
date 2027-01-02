import { PALETTE } from './palette';
import type { PartPose } from './poses';
import { drawCel, drawPosed, fillCircle, fillPolygon } from './shapes';
import type { CelColours, CelShape, MarkData } from './shapes';

export const VIOLET: CelColours = { base: PALETTE.violet, shade: PALETTE.violetShade, light: PALETTE.violetLight };
export const PLUM: CelColours = { base: PALETTE.plum, shade: PALETTE.plumShade, light: PALETTE.plumLight };
/** For parts that lie in the shadow of the others. */
export const DARK_VIOLET: CelColours = {
  base: PALETTE.violetShade,
  shade: PALETTE.violetLine,
  light: PALETTE.violet,
};
export const AMBER: CelColours = { base: PALETTE.amber, shade: PALETTE.amberShade, light: PALETTE.amberLight };

export function panelLines(path: string, lineWidthPx = 1.3): MarkData {
  return { path, colour: PALETTE.outline, lineWidthPx };
}

export function drawPart(
  context: CanvasRenderingContext2D,
  part: CelShape,
  pose: PartPose,
  outlineWidthPx = 2,
): void {
  drawPosed(context, pose, () => {
    drawCel(context, part, outlineWidthPx);
  });
}

/** A jet behind a ship that charges. It starts at `x` and grows and shrinks from pose to pose. */
export function drawFlame(
  context: CanvasRenderingContext2D,
  x: number,
  lengthPx: number,
  frame: number,
): void {
  const reachPx = lengthPx + (frame % 2) * 4;
  fillPolygon(context, [[x, -4.5], [x + 6 + reachPx, 0], [x, 4.5]], PALETTE.plum);
  fillPolygon(context, [[x, -3], [x + 3 + reachPx * 0.6, 0], [x, 3]], PALETTE.plumLight);
}

/** A line with rounded ends and the dark edge that every part of a ship has. */
export function drawWire(
  context: CanvasRenderingContext2D,
  path: Path2D,
  colour: string,
  widthPx: number,
): void {
  context.lineCap = 'round';
  context.lineJoin = 'round';
  for (const [lineWidthPx, strokeStyle] of [[widthPx + 2.6, PALETTE.outline], [widthPx, colour]] as const) {
    context.lineWidth = lineWidthPx;
    context.strokeStyle = strokeStyle;
    context.stroke(path);
  }
}

export function drawEye(context: CanvasRenderingContext2D, x: number, y: number, radiusPx: number): void {
  fillCircle(context, x, y, radiusPx + 1.5, PALETTE.outline);
  fillCircle(context, x, y, radiusPx, PALETTE.coral);
  fillCircle(context, x - radiusPx * 0.3, y - radiusPx * 0.3, radiusPx * 0.4, PALETTE.hullLight);
}
