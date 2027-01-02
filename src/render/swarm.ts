import type { Act, Enemy } from '../game/types';
import { PALETTE } from './palette';
import { broodPose, mitePose, needlePose, skipperPose, warningBeat } from './poses';
import { AMBER, drawEye, drawFlame, drawPart, panelLines, PLUM, VIOLET } from './shipParts';
import { drawCel, drawPosed, fillCircle, offsetCelShape, symmetric } from './shapes';
import type { CelShape } from './shapes';

/** A flea, and the smallest ship of all. */
const MITE = {
  legs: offsetCelShape(
    symmetric('M-2 5 L-6 11 L-1 10 L2 5 Z M4 5 L7 11 L10 9 L8 4 Z'),
    AMBER,
    [],
    3,
    1.5,
  ),
  body: offsetCelShape(
    'M-9 0 C-9 -8 2 -9 9 -4 L14 0 L9 4 C2 9 -9 8 -9 0 Z',
    PLUM,
    [panelLines('M4 -7 L4 7', 1)],
    4,
    2,
  ),
} satisfies Record<string, CelShape>;

/** A beetle with three round eggs on its back. */
const BROOD = {
  body: offsetCelShape(
    'M-20 0 C-17 -10 -6 -13 3 -11 L3 11 C-6 13 -17 10 -20 0 Z',
    VIOLET,
    [panelLines('M-3 -12 L-3 12')],
    6,
  ),
  horns: offsetCelShape(
    'M-15 -8 L-23 -14 L-19 -15 L-9 -11 Z M-15 8 L-23 14 L-19 15 L-9 11 Z',
    PLUM,
    [],
    2,
    1,
  ),
  egg: offsetCelShape('M-9 0 C-9 -12 9 -12 9 0 C9 12 -9 12 -9 0 Z', AMBER),
} satisfies Record<string, CelShape>;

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

/** A grasshopper with one pair of long, bent legs. */
const SKIPPER = {
  legs: offsetCelShape(
    symmetric('M1 4 L13 9 L4 19 L8 22 L21 9 L8 2 Z'),
    AMBER,
    [panelLines('M13 9 L17 6', 1)],
    3,
    2,
  ),
  body: offsetCelShape(
    'M-15 0 L-9 -6 L4 -6 L15 0 L4 6 L-9 6 Z',
    VIOLET,
    [panelLines('M2 -6 L2 6 M7 -5 L7 5', 1)],
    4,
    2,
  ),
} satisfies Record<string, CelShape>;

export function drawMite(context: CanvasRenderingContext2D, frame: number): void {
  drawPart(context, MITE.legs, mitePose(frame).legs);
  drawCel(context, MITE.body, 2);
  drawEye(context, -3, 0, 3.4);
}

export function drawBrood(
  context: CanvasRenderingContext2D,
  { health }: Enemy,
  frame: number,
): void {
  for (const pose of broodPose(health === 1, frame).eggs) {
    drawPosed(context, pose, () => {
      drawCel(context, BROOD.egg, 2);
      fillCircle(context, -2, 0, 2.4, PALETTE.amberShade);
    });
  }
  drawCel(context, BROOD.horns, 2);
  drawCel(context, BROOD.body, 2);
  drawEye(context, -11, 0, 3.8);
}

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

export function drawSkipper(context: CanvasRenderingContext2D, act: Act, frame: number): void {
  drawPart(context, SKIPPER.legs, skipperPose(act, frame).legs);
  if (act.step === 'attacking') drawFlame(context, 14, 8, frame);
  drawCel(context, SKIPPER.body, 2);
  drawEye(context, -6, 0, 3);
}
