import { visibility } from '../game/tricksters';
import type { Act } from '../game/types';
import { PALETTE } from './palette';
import { phantomPose } from './poses';
import { DARK_VIOLET, drawEye, drawWire, panelLines, PLUM, VIOLET } from './shipParts';
import { drawCel, drawPosed, fillCircle, offsetCelShape, symmetric } from './shapes';
import type { CelShape } from './shapes';

/** A moth with tall wings, and an eyespot on each. */
const PHANTOM = {
  frontWings: offsetCelShape(
    symmetric('M-7 -4 C-9 -20 -20 -28 -14 -31 C2 -32 20 -24 22 -10 L10 -3 Z'),
    VIOLET,
    [panelLines(symmetric('M-6 -5 L-8 -30 M2 -4 L12 -26'), 1)],
    6,
    3,
  ),
  backWings: offsetCelShape(
    symmetric('M6 -3 L22 -9 L31 -17 L30 -5 L17 0 Z'),
    DARK_VIOLET,
    [],
    3,
    2,
  ),
  body: offsetCelShape(
    'M-14 0 L-7 -5 L16 -3 L22 0 L16 3 L-7 5 Z',
    PLUM,
    [panelLines('M2 -5 L2 5 M8 -4 L8 4', 1)],
    4,
    2,
  ),
} satisfies Record<string, CelShape>;

const PHANTOM_ANTENNAE = new Path2D('M-11 -4 Q-15 -12 -24 -13 M-11 4 Q-15 12 -24 13');

/** Leaves the context as faint as the phantom is, so call it inside `drawAt`. */
export function drawPhantom(context: CanvasRenderingContext2D, act: Act, frame: number): void {
  context.globalAlpha = visibility(act);
  drawPosed(context, phantomPose(frame).wings, () => {
    drawCel(context, PHANTOM.backWings, 2);
    drawCel(context, PHANTOM.frontWings, 2);
    for (const y of [-17, 17]) {
      fillCircle(context, 5, y, 6, PALETTE.outline);
      fillCircle(context, 5, y, 4.8, PALETTE.amberLight);
      fillCircle(context, 4, y, 2.4, PALETTE.outline);
    }
  });
  drawCel(context, PHANTOM.body, 2);
  drawWire(context, PHANTOM_ANTENNAE, PALETTE.amberLight, 1.4);
  drawEye(context, -8, 0, 2.8);
}
