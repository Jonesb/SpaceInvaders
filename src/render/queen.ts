import { isBossAngry } from '../game/boss';
import type { Queen } from '../game/types';
import { drawCore, drawCracks } from './bossParts';
import type { CoreLook } from './bossParts';
import { PALETTE } from './palette';
import { queenPose, warningBeat } from './poses';
import { AMBER, DARK_VIOLET, drawEye, drawPart, panelLines, PLUM, VIOLET } from './shipParts';
import { drawCel, drawPosed, fillCircle, offsetCelShape } from './shapes';
import type { CelShape } from './shapes';

/** A wasp queen with a crown and a long, striped tail that curls down and forward. */
const QUEEN_PARTS = {
  upperWing: offsetCelShape(
    'M-10 -30 C0 -90 60 -118 112 -100 C104 -70 60 -45 20 -22 Z',
    PLUM,
    [panelLines('M0 -34 C30 -70 60 -88 100 -94 M14 -32 C50 -54 70 -62 98 -72', 1.6)],
    12,
    5,
  ),
  lowerWing: offsetCelShape(
    'M0 -22 C45 -66 95 -66 124 -48 C104 -24 55 -8 20 -10 Z',
    DARK_VIOLET,
    [panelLines('M14 -22 C50 -44 80 -50 110 -46', 1.6)],
    9,
    4,
  ),
  tail: offsetCelShape(
    'M8 -20 C60 -44 114 0 94 55 C78 98 20 114 -28 98 L-42 82 C-2 78 8 55 -2 30 C-8 10 -2 -10 8 -20 Z',
    VIOLET,
    [
      {
        path: 'M38 -34 C24 -4 28 14 0 34 M80 -18 C58 12 44 26 2 58 M104 24 C74 40 52 58 -8 78 M96 66 C66 72 40 88 14 108',
        colour: PALETTE.amber,
        lineWidthPx: 10,
      },
      panelLines('M46 -34 C32 -4 34 18 2 42 M88 -14 C66 16 50 32 2 66 M108 32 C78 46 56 64 0 84', 2),
    ],
    16,
    6,
  ),
  sting: offsetCelShape(
    'M-20 104 L-54 96 L-62 82 L-38 76 L-22 82 Z',
    AMBER,
    [panelLines('M-36 78 L-34 100')],
    7,
    3,
  ),
  body: offsetCelShape(
    'M-46 -20 C-36 -48 12 -52 27 -26 C36 0 12 24 -14 22 C-42 18 -52 0 -46 -20 Z',
    PLUM,
    [panelLines('M2 -46 C8 -24 8 0 2 20')],
    10,
    4,
  ),
  crown: offsetCelShape(
    'M-86 -38 L-96 -68 L-79 -54 L-70 -78 L-60 -54 L-44 -66 L-48 -34 Z',
    AMBER,
    [],
    6,
    3,
  ),
  head: offsetCelShape(
    'M-98 -20 C-98 -48 -60 -54 -40 -34 C-34 -16 -48 2 -66 4 L-90 -2 Z',
    VIOLET,
    [panelLines('M-58 -46 C-50 -30 -52 -12 -60 2')],
    8,
    4,
  ),
  jaws: offsetCelShape(
    'M-90 -8 L-112 4 L-104 18 L-94 10 L-78 2 Z M-72 0 L-86 16 L-76 26 L-68 16 L-60 2 Z',
    AMBER,
    [],
    4,
    2,
  ),
} satisfies Record<string, CelShape>;

const CRACKS = new Path2D('M24 -10 L38 8 L30 24 L44 40 M70 10 L62 28 L74 40');

/** The end of the tail glows while she lays. */
const GLOW = { x: -56, y: 90 };

export function drawQueen(
  context: CanvasRenderingContext2D,
  queen: Queen,
  frame: number,
  look: CoreLook,
): void {
  const { wings, sting, jaws } = queenPose(queen.act, frame);
  drawPosed(context, wings, () => {
    drawCel(context, QUEEN_PARTS.upperWing, 2);
    drawCel(context, QUEEN_PARTS.lowerWing, 2);
  });
  drawPart(context, QUEEN_PARTS.sting, sting);
  drawCel(context, QUEEN_PARTS.tail, 2);
  if (queen.act.step === 'laying') {
    const radiusPx = 5 + warningBeat(frame) * 3;
    fillCircle(context, GLOW.x, GLOW.y, radiusPx + 2, PALETTE.outline);
    fillCircle(context, GLOW.x, GLOW.y, radiusPx, PALETTE.bulletCore);
  }
  drawCel(context, QUEEN_PARTS.body, 2);
  drawCel(context, QUEEN_PARTS.crown, 2);
  drawCel(context, QUEEN_PARTS.head, 2);
  drawPart(context, QUEEN_PARTS.jaws, jaws);
  drawEye(context, -76, -24, 8);
  if (isBossAngry(queen)) drawCracks(context, CRACKS);
  drawCore(context, queen, look);
}
