import { LAYER } from '../game/config';
import { lineOfFire } from '../game/shooters';
import type { Act, Enemy, Mine } from '../game/types';
import { PALETTE } from './palette';
import { bombardierPose, layerPose, lobberPose, minePose, pinwheelPose, poseFrame, sniperPose, warningBeat } from './poses';
import { AMBER, DARK_VIOLET, drawEye, drawPart, panelLines, PLUM, VIOLET } from './shipParts';
import { drawCel, fillCircle, offsetCelShape, symmetric } from './shapes';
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

/** A seed with four curved blades around an eight-sided hub. */
const PINWHEEL = {
  blade: offsetCelShape(
    'M-6 -7 C-9 -20 2 -30 18 -25 C9 -21 6 -15 7 -7 Z',
    PLUM,
    [panelLines('M0 -8 C-1 -17 4 -22 12 -24', 1)],
    4,
    2.5,
  ),
  hub: offsetCelShape(
    'M0 -12 L8.5 -8.5 L12 0 L8.5 8.5 L0 12 L-8.5 8.5 L-12 0 L-8.5 -8.5 Z',
    AMBER,
  ),
} satisfies Record<string, CelShape>;

/** A long moth with square wings, and a wide tail that holds the next mine. */
const LAYER_SHIP = {
  wings: offsetCelShape(
    symmetric('M-8 -8 L-2 -21 L8 -21 L10 -8 Z'),
    PLUM,
    [panelLines(symmetric('M1 -8 L4 -21'), 1)],
    4,
    2,
  ),
  body: offsetCelShape(
    'M-26 0 L-17 -9 L12 -10 L20 0 L12 10 L-17 9 Z',
    VIOLET,
    [panelLines('M-6 -10 L-6 10 M4 -10 L4 10')],
    6,
  ),
  tail: offsetCelShape(
    'M16 -7 L31 -15 L31 15 L16 7 Z',
    AMBER,
    [panelLines('M21 -10 L21 10')],
    6,
  ),
} satisfies Record<string, CelShape>;

/** A star with eight points. No ship has an outline like it. */
const MINE_SHELL = offsetCelShape(
  'M0 -13 L3.5 -7 L9 -9 L7 -3.5 L13 0 L7 3.5 L9 9 L3.5 7 L0 13 L-3.5 7 L-9 9 L-7 3.5 L-13 0 L-7 -3.5 L-9 -9 L-3.5 -7 Z',
  DARK_VIOLET,
  [],
  4,
  2,
);

/** A tick with a short, fat mortar on its back. */
const LOBBER = {
  legs: offsetCelShape(
    'M-14 9 L-19 20 L-13 20 L-7 10 Z M-1 11 L-2 21 L4 21 L5 11 Z M12 9 L17 20 L22 18 L18 8 Z',
    AMBER,
    [],
    3,
    2,
  ),
  barrel: offsetCelShape(
    'M-11 0 L-21 -21 L-4 -27 L6 -5 Z',
    PLUM,
    [panelLines('M-17 -13 L1 -19')],
    6,
    3,
  ),
  muzzle: offsetCelShape('M-23 -20 L-4 -28 L-1 -23 L-21 -15 Z', AMBER, [], 3, 2),
  body: offsetCelShape(
    'M-21 4 L-12 -5 L14 -6 L25 2 L19 11 L-14 12 Z',
    VIOLET,
    [panelLines('M5 -6 L8 12 M14 -6 L17 11')],
    6,
  ),
} satisfies Record<string, CelShape>;

/** A stick insect along one long, thin barrel. */
const SNIPER = {
  legs: offsetCelShape(
    symmetric('M8 -5 L-6 -20 L-22 -14 L-20 -10 L-7 -14 L1 -4 Z'),
    AMBER,
    [panelLines(symmetric('M-6 -20 L-7 -14'), 1)],
    3,
    2,
  ),
  barrel: offsetCelShape(
    'M-42 -2.6 L4 -2.6 L4 2.6 L-42 2.6 Z',
    DARK_VIOLET,
    [panelLines('M-30 -3 L-30 3 M-18 -3 L-18 3', 1.2)],
    2,
    1.5,
  ),
  muzzle: offsetCelShape('M-42 -5 L-36 -5 L-36 5 L-42 5 Z', PLUM, [], 3, 2),
  body: offsetCelShape(
    'M-6 0 L0 -8 L16 -6 L32 0 L16 6 L0 8 Z',
    VIOLET,
    [panelLines('M13 -7 L13 7 M19 -5 L19 5')],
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

export function drawPinwheel(context: CanvasRenderingContext2D, act: Act, frame: number): void {
  for (const blade of pinwheelPose(act, frame).blades) drawPart(context, PINWHEEL.blade, blade);
  drawCel(context, PINWHEEL.hub, 2);
  drawEye(context, -1, 0, 5);
}

export function drawLayer(
  context: CanvasRenderingContext2D,
  { act, x }: Enemy,
  frame: number,
): void {
  const pose = layerPose(act, frame);
  drawPart(context, LAYER_SHIP.wings, pose.wings);
  if (x > LAYER.lastMineXPx) {
    fillCircle(context, 28, 0, 8, PALETTE.outline);
    fillCircle(context, 28, 0, 6.5, warningBeat(frame) === 0 ? PALETTE.violetShade : PALETTE.violet);
  }
  drawPart(context, LAYER_SHIP.tail, pose.tail);
  drawCel(context, LAYER_SHIP.body, 2);
  drawEye(context, -14, 0, 3.8);
}

export function drawLobber(context: CanvasRenderingContext2D, act: Act, frame: number): void {
  const pose = lobberPose(act, frame);
  drawPart(context, LOBBER.legs, pose.legs);
  drawPart(context, LOBBER.barrel, pose.mortar);
  drawPart(context, LOBBER.muzzle, pose.mortar);
  drawCel(context, LOBBER.body, 2);
  drawEye(context, -9, 3, 3.8);
}

/** Turns the whole drawing along the line of fire, so call it inside `drawAt`. */
export function drawSniper(context: CanvasRenderingContext2D, sniper: Enemy, frame: number): void {
  const line = lineOfFire(sniper);
  // The drawing faces left, which is an angle of 180 degrees.
  if (line !== undefined) context.rotate(line.angleRadians - Math.PI);
  const pose = sniperPose(sniper.act, frame);
  drawPart(context, SNIPER.legs, pose.legs);
  drawPart(context, SNIPER.barrel, pose.barrel);
  drawPart(context, SNIPER.muzzle, pose.barrel);
  drawCel(context, SNIPER.body, 2);
  drawEye(context, 3, 0, 4.6);
  if (sniper.act.step === 'warning') {
    fillCircle(context, -43, 0, 4 + warningBeat(frame) * 2, PALETTE.bulletCore);
  }
}

/** Its light blinks once it is about to burst. */
export function drawMine(
  context: CanvasRenderingContext2D,
  { armedSeconds }: Mine,
  frame: number,
): void {
  drawPart(context, MINE_SHELL, minePose(frame).shell);
  const isLit = armedSeconds !== undefined && warningBeat(poseFrame(armedSeconds)) === 0;
  fillCircle(context, 0, 0, 4.6, PALETTE.outline);
  fillCircle(context, 0, 0, 3.4, isLit ? PALETTE.bulletCore : PALETTE.amber);
}
