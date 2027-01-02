import { BULWARK, MIRROR } from '../game/config';
import { openness } from '../game/defenders';
import type { Act } from '../game/types';
import { PALETTE } from './palette';
import { bulwarkPose, glintShiftPx, menderPose, mirrorPose, wardenPose } from './poses';
import { AMBER, drawEye, drawPart, drawWire, panelLines, PLUM, VIOLET } from './shipParts';
import { drawCel, drawPosed, fillCircle, fillPolygon, offsetCelShape, symmetric } from './shapes';
import type { CelShape } from './shapes';

/** A shield bug behind a tall, round plate in two halves. */
const BULWARK_PARTS = {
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
  drawCel(context, BULWARK_PARTS.body, 2);
  fillCircle(context, -2, 0, 8, PALETTE.outline);
  fillCircle(context, -2, 0, 6.8, PALETTE.amberLight);
  drawEye(context, -2, 0, 4.4);
  const { upperPlate } = bulwarkPose(openness(act, BULWARK), frame);
  // The lower half is the upper one upside down, and moves as its mirror image.
  for (const side of [1, -1]) {
    context.save();
    context.scale(1, side);
    drawPart(context, BULWARK_PARTS.upperPlate, upperPlate);
    context.restore();
  }
}

/** A jewel beetle under a polished shell in two halves. */
const MIRROR_PARTS = {
  body: offsetCelShape(
    'M-11 -7 L10 -9 L16 0 L10 9 L-11 7 Z',
    AMBER,
    [panelLines('M4 -9 L4 9')],
    5,
    2,
  ),
  // Cut like a gem, so its facets take the place of the usual shadow and highlight.
  upperShell: offsetCelShape(
    'M-24 0 L-11 -20 L14 -23 L27 0 Z',
    VIOLET,
    [
      { path: 'M-24 0 L-11 -20 L-4 0 Z', colour: PALETTE.violetLight },
      { path: 'M-11 -20 L14 -23 L8 0 L-4 0 Z', colour: PALETTE.violet },
      { path: 'M14 -23 L27 0 L8 0 Z', colour: PALETTE.violetShade },
      { path: 'M-15 -7 L-9 -16 L-6 -16 L-12 -7 Z', colour: PALETTE.hullLight },
      panelLines('M-11 -20 L-4 0 M14 -23 L8 0'),
    ],
    0,
    0,
  ),
} satisfies Record<string, CelShape>;

/** A glint runs along the shell while it is shut, which is when it returns shots. */
export function drawMirror(context: CanvasRenderingContext2D, act: Act, frame: number): void {
  drawCel(context, MIRROR_PARTS.body, 2);
  drawEye(context, -3, 0, 4);
  const open = openness(act, MIRROR);
  const { upperShell } = mirrorPose(open);
  for (const side of [1, -1]) {
    context.save();
    context.scale(1, side);
    drawPosed(context, upperShell, () => {
      drawCel(context, MIRROR_PARTS.upperShell, 2);
      if (open === 0) drawGlint(context, frame);
    });
    context.restore();
  }
}

function drawGlint(context: CanvasRenderingContext2D, frame: number): void {
  const x = -20 + glintShiftPx(frame);
  context.save();
  context.clip(MIRROR_PARTS.upperShell.outline);
  fillPolygon(context, [[x, 0], [x + 8, -24], [x + 12, -24], [x + 4, 0]], PALETTE.hullLight);
  context.restore();
}

/** A tuning fork: two long prongs that point left, around a glowing core. */
const WARDEN = {
  prongs: offsetCelShape(
    symmetric('M14 -4 L10 -13 L-18 -12 L-24 -20 L-18 -25 L14 -24 L24 -11 L24 -4 Z'),
    VIOLET,
    [panelLines(symmetric('M10 -24 L10 -13 M-12 -25 L-12 -12'))],
    5,
    2.5,
  ),
  body: offsetCelShape(
    'M6 -7 L22 -8 L30 0 L22 8 L6 7 L2 0 Z',
    AMBER,
    [panelLines('M17 -8 L17 8')],
    5,
    2,
  ),
} satisfies Record<string, CelShape>;

export function drawWarden(context: CanvasRenderingContext2D, frame: number): void {
  const { prongs, coreGrowthPx } = wardenPose(frame);
  drawPart(context, WARDEN.prongs, prongs);
  drawCel(context, WARDEN.body, 2);
  fillCircle(context, -8, 0, 9 + coreGrowthPx, PALETTE.outline);
  fillCircle(context, -8, 0, 7.5 + coreGrowthPx, PALETTE.plumLight);
  fillCircle(context, -10, -2, 3, PALETTE.hullLight);
  drawEye(context, 13, 0, 3.8);
}

/** A honeybee with a probe under its head. */
const MENDER = {
  wings: offsetCelShape(
    symmetric('M-1 -7 C-13 -20 -1 -31 12 -25 C20 -20 13 -9 6 -5 Z'),
    PLUM,
    [panelLines(symmetric('M2 -7 L6 -25 M4 -7 L14 -20'), 1)],
    5,
    2.5,
  ),
  tail: offsetCelShape(
    'M8 -7 C22 -13 34 -6 34 0 C34 6 22 13 8 7 Z',
    AMBER,
    [],
    6,
    3,
  ),
  head: offsetCelShape(
    'M-13 0 C-13 -9 -2 -12 6 -9 L11 0 L6 9 C-2 12 -13 9 -13 0 Z',
    VIOLET,
    [panelLines('M4 -9 L4 9')],
    6,
    2.5,
  ),
} satisfies Record<string, CelShape>;

const MENDER_PROBE = new Path2D('M-12 1 Q-20 -2 -27 5');

/** The tip of its probe glows while it repairs. */
export function drawMender(context: CanvasRenderingContext2D, { step }: Act, frame: number): void {
  drawPart(context, MENDER.wings, menderPose(frame).wings);
  drawCel(context, MENDER.tail, 2);
  drawWire(context, MENDER_PROBE, PALETTE.amberLight, 2.2);
  drawCel(context, MENDER.head, 2);
  const tipRadiusPx = step === 'attacking' ? 5 - (frame % 2) * 1.5 : 3;
  fillCircle(context, -27, 5, tipRadiusPx, PALETTE.plumLight);
  drawEye(context, -5, -1, 4);
}
