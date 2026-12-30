import { SHIELD } from '../game/config';
import { PALETTE } from './palette';
import { celShape, drawCel, fillPolygon } from './shapes';

/** Half blinks, so the bubble blinks twice a second. */
const PHASES_PER_SECOND = 4;

const ORB = celShape(
  'M18 0 A18 18 0 1 1 -18 0 A18 18 0 1 1 18 0 Z',
  'M20 -6 C15 9 3 14 -14 10 L-14 20 L20 20 Z',
  'M-15 -2 C-14 -10 -8 -15 1 -15 L1 -19 L-19 -19 L-19 -2 Z',
  { base: PALETTE.cyan, shade: PALETTE.cyanShade, light: PALETTE.cyanLight },
);

const CREST = celShape(
  'M0 -11 L9 -7 L9 0 C9 6 5 9 0 12 C-5 9 -9 6 -9 0 L-9 -7 Z',
  'M0 -12 L10 -8 L10 12 L0 12 Z',
  'M0 -11 L-9 -7 L-9 -4 L0 -8 Z',
  { base: PALETTE.hull, shade: PALETTE.hullShade, light: PALETTE.hullLight },
);

/** A round orb, unlike the six-sided capsule that holds a weapon. */
export function drawShieldPickup(context: CanvasRenderingContext2D): void {
  drawCel(context, ORB);
  drawCel(context, CREST, 2);
}

/** Whether the bubble is drawn. It blinks near the end, and shows right up to the last step. */
export function isBubbleShown(secondsLeft: number): boolean {
  if (secondsLeft <= 0) return false;
  return (
    secondsLeft > SHIELD.warningSeconds || Math.floor(secondsLeft * PHASES_PER_SECOND) % 2 === 0
  );
}

const BUBBLE = [[46, 0], [27, -28], [-27, -28], [-46, 0], [-27, 28], [27, 28]] as const;

/** Draws the active shield around the centre of the ship. It has no fill, so the ship stays clear. */
export function drawShieldBubble(context: CanvasRenderingContext2D, secondsLeft: number): void {
  if (!isBubbleShown(secondsLeft)) return;
  context.beginPath();
  for (const [x, y] of BUBBLE) context.lineTo(x, y);
  context.closePath();
  context.lineJoin = 'round';
  for (const [lineWidthPx, colour] of [[6, PALETTE.outline], [3, PALETTE.cyan]] as const) {
    context.strokeStyle = colour;
    context.lineWidth = lineWidthPx;
    context.stroke();
  }
  fillPolygon(context, [[-24, -29.5], [-2, -29.5], [-5, -26.5], [-24, -26.5]], PALETTE.hullLight);
  fillPolygon(context, [[24, 29.5], [8, 29.5], [11, 26.5], [24, 26.5]], PALETTE.hullLight);
}
