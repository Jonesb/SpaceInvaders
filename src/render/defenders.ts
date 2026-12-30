import { openness } from '../game/defenders';
import type { Act } from '../game/types';
import { PALETTE } from './palette';
import { bulwarkPose } from './poses';
import { AMBER, drawEye, drawPart, panelLines, VIOLET } from './shipParts';
import { drawCel, fillCircle, offsetCelShape } from './shapes';
import type { CelShape } from './shapes';

/** A shield bug behind a tall, round plate in two halves. */
const BULWARK = {
  body: offsetCelShape(
    'M-10 -9 L8 -13 L15 -21 L24 -19 L18 -6 L25 0 L18 6 L24 19 L15 21 L8 13 L-10 9 Z',
    VIOLET,
    [panelLines('M8 -13 L8 13 M8 0 L25 0')],
    7,
    3,
  ),
  upperPlate: offsetCelShape(
    'M-10 0 L-22 0 C-24 -14 -16 -27 0 -31 L4 -23 C-6 -19 -10 -10 -10 0 Z',
    AMBER,
    [
      panelLines('M-22 -7 L-10 -6 M-17 -19 L-7 -14', 1.2),
      { path: 'M-12 -23 h2.4 v2.4 h-2.4 Z M-18 -12 h2.4 v2.4 h-2.4 Z', colour: PALETTE.amberLight },
    ],
    5,
    3,
  ),
} satisfies Record<string, CelShape>;

export function drawBulwark(context: CanvasRenderingContext2D, act: Act, frame: number): void {
  drawCel(context, BULWARK.body, 2);
  fillCircle(context, -2, 0, 8, PALETTE.outline);
  fillCircle(context, -2, 0, 6.8, PALETTE.amberLight);
  drawEye(context, -2, 0, 4.4);
  const { upperPlate } = bulwarkPose(openness(act), frame);
  // The lower half is the upper one upside down, and moves as its mirror image.
  for (const side of [1, -1]) {
    context.save();
    context.scale(1, side);
    drawPart(context, BULWARK.upperPlate, upperPlate);
    context.restore();
  }
}
