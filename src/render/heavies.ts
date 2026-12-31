import { NEST } from '../game/config';
import { openness } from '../game/defenders';
import type { Act } from '../game/types';
import { PALETTE } from './palette';
import { nestPose, warningBeat } from './poses';
import { AMBER, drawEye, drawPart, panelLines, VIOLET } from './shipParts';
import { drawCel, fillCircle, offsetCelShape, symmetric } from './shapes';
import type { CelShape } from './shapes';

/** A flying hive with cells along its body, and a round hatch in two halves at its front. */
const NEST_PARTS = {
  horns: offsetCelShape(
    symmetric('M-4 -36 L-12 -50 L-3 -49 L8 -39 Z M24 -32 L32 -46 L38 -41 L36 -24 Z'),
    AMBER,
    [],
    4,
    2,
  ),
  body: offsetCelShape(
    'M-38 -14 L-26 -34 L8 -42 L38 -28 L50 0 L38 28 L8 42 L-26 34 L-38 14 L-24 0 Z',
    VIOLET,
    [
      {
        path: 'M10 -30 l9 5 v10 l-9 5 l-9 -5 v-10 Z M31 -20 l8 5 v9 l-8 5 l-8 -5 v-9 Z M10 10 l9 5 v10 l-9 5 l-9 -5 v-10 Z M31 1 l8 5 v9 l-8 5 l-8 -5 v-9 Z',
        colour: PALETTE.violetLine,
      },
      {
        path: 'M10 -25 l4 2 v5 l-4 2 l-4 -2 v-5 Z M31 -15 l4 2 v4 l-4 2 l-4 -2 v-4 Z M10 15 l4 2 v5 l-4 2 l-4 -2 v-5 Z M31 6 l4 2 v4 l-4 2 l-4 -2 v-4 Z',
        colour: PALETTE.amber,
      },
      panelLines('M-14 -37 C-6 -14 -6 14 -14 37', 1.6),
    ],
    11,
    4,
  ),
  upperDoor: offsetCelShape(
    'M-46 0 L-43 -15 L-29 -22 L-14 -15 L-13 0 Z',
    AMBER,
    [panelLines('M-31 -22 L-28 0')],
    0,
    3,
  ),
} satisfies Record<string, CelShape>;

export function drawNest(context: CanvasRenderingContext2D, act: Act, frame: number): void {
  const { horns, upperDoor, hatch } = nestPose(openness(act, NEST), frame);
  drawPart(context, NEST_PARTS.horns, horns);
  fillCircle(context, -24, 0, 18, PALETTE.outline);
  fillCircle(context, -22, 0, 10, warningBeat(frame) === 0 ? PALETTE.plumShade : PALETTE.plum);
  drawCel(context, NEST_PARTS.body, 2);
  if (hatch > 0) fillCircle(context, -23, 0, 14 * hatch, PALETTE.outline);
  // The lower door is the upper one upside down, and moves as its mirror image.
  for (const side of [1, -1]) {
    context.save();
    context.scale(1, side);
    drawPart(context, NEST_PARTS.upperDoor, upperDoor);
    context.restore();
  }
  drawEye(context, -2, -9, 4);
  drawEye(context, -2, 9, 4);
}
