import { WEAPON_ORDER } from '../game/config';
import { isJumping, mimicOpenness, visibility } from '../game/tricksters';
import type { Act, Enemy } from '../game/types';
import { drawEmptyWindow, drawPickup, WHITE } from './arsenal';
import { PALETTE } from './palette';
import {
  dodgerPose,
  isMimicPeeking,
  mimicPose,
  phantomPose,
  snareLegShiftsPx,
  webPose,
} from './poses';
import { AMBER, DARK_VIOLET, drawEye, drawPart, drawWire, panelLines, PLUM, VIOLET } from './shipParts';
import { drawCel, drawPosed, fillCircle, fillPolygon, offsetCelShape, symmetric } from './shapes';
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

/** A horsefly with two broad wings that reach far up and down. */
const DODGER = {
  wings: offsetCelShape(
    'M-24 0 L-2 -8 L5 -22 L20 -24 L13 -8 L16 0 L13 8 L20 24 L5 22 L-2 8 Z',
    PLUM,
    [
      panelLines('M-2 -8 L13 -8 M-2 8 L13 8'),
      { path: 'M8 -20 L16 -21 L13 -14 L6 -14 Z', colour: PALETTE.amber },
      { path: 'M8 20 L16 21 L13 14 L6 14 Z', colour: PALETTE.amberShade },
    ],
    6,
  ),
  snout: offsetCelShape('M-24 0 L-9 -5 L-5 0 L-9 5 Z', AMBER, [], 3, 1.5),
} satisfies Record<string, CelShape>;

export function drawDodger(
  context: CanvasRenderingContext2D,
  { course }: Enemy,
  frame: number,
): void {
  if (course.kind === 'holding' && course.extra.kind === 'jets' && isJumping(course.extra)) {
    // The jet fires from the wing on the far side of the jump.
    const side = -course.extra.direction;
    const tipYPx = side * (38 + (frame % 2) * 6);
    fillPolygon(context, [[8, side * 20], [12.5, tipYPx], [17, side * 20]], PALETTE.plumLight);
  }
  drawPart(context, DODGER.wings, dodgerPose(frame).wings);
  drawCel(context, DODGER.snout, 2);
  for (const y of [-4.5, 4.5]) drawEye(context, 3, y, 3);
}

/** A spider with a round body and eight long legs. */
const SNARE = {
  body: offsetCelShape(
    'M2 0 C2 -16 30 -16 30 0 C30 16 2 16 2 0 Z',
    VIOLET,
    [{ path: 'M12 -5 L17 0 L12 5 L22 5 L18 0 L22 -5 Z', colour: PALETTE.amberLight }],
    7,
    3,
  ),
  head: offsetCelShape('M-13 0 L-8 -8 L4 -7 L8 0 L4 7 L-8 8 Z', PLUM, [], 5, 2),
} satisfies Record<string, CelShape>;

/** The upper leg of each pair, from its hip over its knee to its foot. */
const SNARE_LEGS = [
  [-6, -6, -14, -20, -27, -16],
  [-2, -7, -4, -26, -16, -33],
  [3, -7, 12, -27, 8, -37],
  [6, -5, 24, -22, 33, -32],
] as const;

/** The legs in each pose of their cycle, made once because there are eight of them. */
const SNARE_LEG_PATHS = [0, 1, 2, 3].map((frame) => {
  const shifts = snareLegShiftsPx(frame);
  const upper = SNARE_LEGS.map(([hipX, hipY, kneeX, kneeY, footX, footY], pair) => {
    const shift = shifts[pair] ?? 0;
    return `M${hipX} ${hipY} L${kneeX + shift} ${kneeY + shift} L${footX + shift} ${footY}`;
  });
  return new Path2D(symmetric(upper.join(' ')));
});

export function drawSnare(context: CanvasRenderingContext2D, frame: number): void {
  const legs = SNARE_LEG_PATHS[frame % SNARE_LEG_PATHS.length];
  if (legs !== undefined) drawWire(context, legs, PALETTE.amberLight, 2.4);
  drawCel(context, SNARE.body, 2);
  drawCel(context, SNARE.head, 2);
  drawEye(context, -7, -3, 2.2);
  drawEye(context, -7, 3, 2.2);
  drawEye(context, -1, 0, 2.6);
}

/** A hermit crab in the capsule of a weapon pickup, which splits in two. */
const MIMIC = {
  claws: offsetCelShape(
    symmetric('M2 -8 L-12 -26 L-24 -22 L-27 -13 L-19 -17 L-12 -18 L-4 -4 Z M8 -8 L16 -24 L25 -22 L20 -16 L15 -5 Z'),
    AMBER,
    [],
    3,
    2,
  ),
  /** They hang from the upper half. The lower half has the same ones upside down. */
  fangs: offsetCelShape('M-17 0 L-12 9 L-9 0 L-4 9 L0 0 L4 8 L8 0 L11 7 L16 0 Z', AMBER, [], 3, 2),
  upperHalf: offsetCelShape(
    'M20 0 L11 -19 L-11 -19 L-20 0 Z',
    WHITE,
    [{ path: 'M-20 0 L-15 0 M20 0 L15 0', colour: PALETTE.coral, lineWidthPx: 3 }],
    0,
    2,
  ),
  lowerHalf: offsetCelShape('M20 0 L11 19 L-11 19 L-20 0 Z', WHITE, [], 5, 0),
} satisfies Record<string, CelShape>;

/** A real pickup never holds a pulse. */
const DISGUISES = WEAPON_ORDER.filter((weapon) => weapon !== 'pulse');

/** Shut, it is drawn as a real pickup, except that an eye looks out of the window now and then. */
export function drawMimic(context: CanvasRenderingContext2D, { id, act }: Enemy, frame: number): void {
  const { claws, upperHalf } = mimicPose(mimicOpenness(act), frame);
  if (claws.scaleY === 0) {
    drawPickup(context, { kind: 'weapon', x: 0, y: 0, weapon: DISGUISES[id % DISGUISES.length] ?? 'trident' });
    if (isMimicPeeking(frame)) {
      drawEmptyWindow(context);
      drawEye(context, 0, 0, 3);
    }
    return;
  }
  drawPart(context, MIMIC.claws, claws);
  fillPolygon(context, [[-15, -9], [15, -9], [15, 9], [-15, 9]], PALETTE.outline);
  drawPosed(context, upperHalf, () => {
    drawCel(context, MIMIC.fangs, 2);
    drawCel(context, MIMIC.upperHalf, 2);
    drawHalfWindow(context, -1);
  });
  drawPosed(context, { ...upperHalf, shiftYPx: -upperHalf.shiftYPx }, () => {
    context.save();
    context.scale(1, -1);
    drawCel(context, MIMIC.fangs, 2);
    context.restore();
    drawCel(context, MIMIC.lowerHalf, 2);
    drawHalfWindow(context, 1);
  });
  drawEye(context, 0, 0, 5);
}

function drawHalfWindow(context: CanvasRenderingContext2D, side: 1 | -1): void {
  fillPolygon(context, [[16, 0], [8, 14 * side], [-8, 14 * side], [-16, 0]], PALETTE.cyan);
  fillPolygon(context, [[14, 0], [7, 12 * side], [-7, 12 * side], [-14, 0]], PALETTE.outline);
}

const WEB_RADIUS_PX = 24;

/** Six threads from the middle, joined by two rings with six corners. */
const WEB_THREADS = new Path2D(
  [
    ...cornersOfWeb(1).map((corner) => `M0 0 L${corner}`),
    ...[0.5, 0.9].map((share) => `M${cornersOfWeb(share).join(' L')} Z`),
  ].join(' '),
);

function cornersOfWeb(share: number): string[] {
  return Array.from({ length: 6 }, (_, i) => {
    const angle = (i * Math.PI) / 3;
    const reachPx = WEB_RADIUS_PX * share;
    return `${(Math.cos(angle) * reachPx).toFixed(2)} ${(Math.sin(angle) * reachPx).toFixed(2)}`;
  });
}

/** Violet and not warm, because a web costs no life. */
export function drawWeb(context: CanvasRenderingContext2D, frame: number): void {
  drawPosed(context, webPose(frame).threads, () => {
    drawWire(context, WEB_THREADS, PALETTE.violetLight, 1.8);
  });
}
