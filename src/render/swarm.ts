import type { Act } from '../game/types';
import { PALETTE } from './palette';
import { needlePose, warningBeat } from './poses';
import { AMBER, drawEye, drawFlame, drawPart, panelLines, PLUM, VIOLET } from './shipParts';
import { drawCel, fillCircle, offsetCelShape, symmetric } from './shapes';
import type { CelShape } from './shapes';

/** A dragonfly as thin as its name, with two pairs of wings. */
const NEEDLE = {
  wings: offsetCelShape(
    symmetric('M-6 -3 L-13 -24 L-6 -25 L0 -3 Z M4 -3 L5 -20 L12 -20 L10 -2 Z'),
    PLUM,
    [panelLines(symmetric('M-3 -4 L-9 -24 M7 -3 L8 -20'), 1)],
    3,
    2,
  ),
  body: offsetCelShape(
    'M-36 0 L-14 -4 L-4 -6 L5 -3.5 L34 -2 L34 2 L5 3.5 L-4 6 L-14 4 Z',
    VIOLET,
    [panelLines('M12 -3 L12 3 M19 -3 L19 3 M26 -3 L26 3', 1)],
    4,
    2,
  ),
  snout: offsetCelShape('M-36 0 L-20 -3 L-17 0 L-20 3 Z', AMBER, [], 2, 1),
} satisfies Record<string, CelShape>;

export function drawNeedle(context: CanvasRenderingContext2D, act: Act, frame: number): void {
  if (act.step === 'attacking') drawFlame(context, 33, 18, frame);
  drawPart(context, NEEDLE.wings, needlePose(act, frame).wings);
  drawCel(context, NEEDLE.body, 2);
  drawCel(context, NEEDLE.snout, 2);
  drawEye(context, -10, 0, 3.2);
  if (act.step === 'warning') {
    fillCircle(context, -36, 0, 4 + warningBeat(frame) * 2, PALETTE.bulletCore);
  }
}
