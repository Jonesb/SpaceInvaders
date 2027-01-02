import { NEST } from '../game/config';
import { openness } from '../game/defenders';
import { headingOfLink, isHead } from '../game/heavies';
import type { Act, Enemy } from '../game/types';
import { PALETTE } from './palette';
import { chainPose, nestPose, twinSparkRadiusPx, warningBeat } from './poses';
import { AMBER, drawEye, drawFlame, drawPart, panelLines, PLUM, VIOLET } from './shipParts';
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

/** A millipede. Its head has long jaws, and every other link has four short legs. */
const CHAIN = {
  jaws: offsetCelShape(
    symmetric('M-10 -6 L-14 -15 L-27 -13 L-30 -5 L-23 -8 L-16 -8 L-15 -3 Z'),
    AMBER,
    [],
    3,
    2,
  ),
  head: offsetCelShape(
    'M-17 0 L-9 -12 L8 -13 L15 0 L8 13 L-9 12 Z',
    PLUM,
    [panelLines('M4 -13 L4 13')],
    6,
    2.5,
  ),
  legs: offsetCelShape(
    symmetric('M-6 -10 L-10 -19 L-4 -19 L1 -10 Z M5 -10 L6 -18 L11 -16 L10 -8 Z'),
    AMBER,
    [],
    3,
    2,
  ),
  link: offsetCelShape(
    'M-13 -9 L7 -12 L14 0 L7 12 L-13 9 L-8 0 Z',
    VIOLET,
    [panelLines('M2 -12 L7 0 L2 12')],
    6,
    2.5,
  ),
} satisfies Record<string, CelShape>;

/** Turns with the chain, so call it inside `drawAt`. */
export function drawLink(
  context: CanvasRenderingContext2D,
  link: Enemy,
  enemies: readonly Enemy[],
  frame: number,
): void {
  // The drawings face left, which is a heading of 180 degrees.
  context.rotate(headingOfLink(link, enemies) - Math.PI);
  if (isHead(link, enemies)) drawChainHead(context, frame);
  else drawChainLink(context, frame);
}

/** A coil draws its ring with these two, only larger, so it needs thinner outlines. */
export function drawChainHead(
  context: CanvasRenderingContext2D,
  frame: number,
  outlineWidthPx = 2,
): void {
  drawPart(context, CHAIN.jaws, chainPose(frame).jaws, outlineWidthPx);
  drawCel(context, CHAIN.head, outlineWidthPx);
  drawEye(context, -6, -5, 3);
  drawEye(context, -6, 5, 3);
}

export function drawChainLink(
  context: CanvasRenderingContext2D,
  frame: number,
  outlineWidthPx = 2,
): void {
  drawPart(context, CHAIN.legs, chainPose(frame).legs, outlineWidthPx);
  drawCel(context, CHAIN.link, outlineWidthPx);
  fillCircle(context, -1, 0, 3.6, PALETTE.outline);
  fillCircle(context, -1, 0, 2.6, PALETTE.amberLight);
}

/** A weevil with one antenna. This is the upper of the two, whose antenna points down. */
const TWIN = {
  antenna: offsetCelShape(
    'M-7 5 L-3 21 L6 21 L9 4 Z',
    AMBER,
    [panelLines('M-5 11 L8 11 M-4 16 L7 16')],
    3,
    2,
  ),
  body: offsetCelShape(
    'M-24 0 C-17 -17 11 -20 25 -8 L18 -4 L22 5 L10 8 L-13 7 Z',
    VIOLET,
    [panelLines('M8 -16 L12 8 M-9 -13 L-6 7')],
    7,
    3,
  ),
} satisfies Record<string, CelShape>;

/** Its spark goes out with its partner, and then it is all flame and a wider eye. */
export function drawTwin(
  context: CanvasRenderingContext2D,
  { row, course }: Enemy,
  frame: number,
): void {
  const isAlone = course.kind === 'lining' || course.kind === 'straight';
  // The lower twin is the upper one upside down.
  context.scale(1, row === 0 ? 1 : -1);
  if (isAlone) drawFlame(context, 22, 14, frame);
  drawCel(context, TWIN.antenna, 2);
  drawCel(context, TWIN.body, 2);
  if (!isAlone) fillCircle(context, 1.5, 22, twinSparkRadiusPx(frame), PALETTE.bulletCore);
  drawEye(context, -10, -2, isAlone ? 5 : 3.8);
}
