import type { Act } from '../game/types';
import { PALETTE } from './palette';
import { bombardierPose, warningBeat } from './poses';
import { AMBER, drawEye, drawPart, panelLines, VIOLET } from './shipParts';
import { fillCircle, offsetCelShape, symmetric } from './shapes';
import type { CelShape } from './shapes';

/** A fat beetle behind one wide, flared horn. */
const BOMBARDIER = {
  legs: offsetCelShape(
    symmetric('M2 14 L0 22 L6 21 L9 13 Z M13 12 L16 19 L21 16 L18 9 Z'),
    AMBER,
    [],
    3,
    2,
  ),
  body: offsetCelShape(
    'M-11 -8 C-4 -19 22 -17 24 0 C22 17 -4 19 -11 8 Z',
    VIOLET,
    [
      { path: 'M10 -11 L16 -8 L18 -3 L10 -3 Z', colour: PALETTE.plum },
      { path: 'M10 11 L16 8 L18 3 L10 3 Z', colour: PALETTE.plumShade },
      panelLines('M4 0 L24 0 M4 -16 C6 -6 6 6 4 16'),
    ],
    8,
    3,
  ),
  horn: offsetCelShape(
    'M-9 -5 L-28 -15 L-23 0 L-28 15 L-9 5 Z',
    AMBER,
    [panelLines('M-16 -9 L-14 0 L-16 9')],
    6,
    2.5,
  ),
} satisfies Record<string, CelShape>;

export function drawBombardier(context: CanvasRenderingContext2D, act: Act, frame: number): void {
  const pose = bombardierPose(act, frame);
  drawPart(context, BOMBARDIER.legs, pose.legs);
  drawPart(context, BOMBARDIER.body, pose.body);
  drawPart(context, BOMBARDIER.horn, pose.horn);
  fillCircle(context, 1, 0, 6.5, PALETTE.outline);
  fillCircle(context, 1, 0, 5.6, PALETTE.amberLight);
  drawEye(context, 1, 0, 3.4);
  if (act.step === 'warning') {
    fillCircle(context, -25, 0, 3 + warningBeat(frame) * 2, PALETTE.bulletCore);
  }
}
