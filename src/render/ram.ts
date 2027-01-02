import { isBossAngry } from '../game/boss';
import { wingCaseOpenness } from '../game/ram';
import type { Ram } from '../game/types';
import { drawCore, drawCracks } from './bossParts';
import type { CoreLook } from './bossParts';
import { PALETTE } from './palette';
import { ramPose, warningBeat } from './poses';
import { AMBER, drawEye, drawFlame, drawPart, panelLines, PLUM, VIOLET } from './shipParts';
import { drawAt, drawCel, drawPosed, fillCircle, offsetCelShape } from './shapes';
import type { CelShape } from './shapes';

/** A rhinoceros beetle with a forked horn. Its core is on its back, under its wing cases. */
const RAM_PARTS = {
  legs: offsetCelShape(
    'M-22 38 L-34 78 L-20 78 L-4 42 Z M24 44 L20 82 L34 82 L44 44 Z M66 38 L78 74 L92 70 L84 32 Z',
    AMBER,
    [],
    6,
    3,
  ),
  body: offsetCelShape(
    'M-34 -34 C10 -56 92 -40 106 6 C98 48 50 62 0 58 L-40 44 Z',
    PLUM,
    [panelLines('M10 -46 C18 -10 18 26 8 58 M50 -42 C58 -10 56 26 48 54', 2)],
    14,
    5,
  ),
  wingCase: offsetCelShape(
    'M-36 -36 C-20 -86 92 -96 112 6 C84 -6 20 -2 -20 6 Z',
    VIOLET,
    [
      panelLines('M4 -62 C14 -40 14 -20 10 0 M46 -68 C62 -46 66 -22 62 -2', 2),
      {
        path: 'M22 -50 L38 -52 L44 -34 L28 -32 Z M70 -48 L82 -40 L88 -24 L74 -30 Z',
        colour: PALETTE.plum,
      },
    ],
    12,
    6,
  ),
  brow: offsetCelShape('M-58 -34 L-74 -76 L-62 -72 L-40 -40 Z', AMBER, [], 5, 2),
  horn: offsetCelShape(
    'M-66 -16 L-102 -28 L-126 -66 L-132 -42 L-146 -36 L-124 -14 L-102 4 L-68 16 Z',
    AMBER,
    [panelLines('M-102 -28 L-102 4 M-84 -22 L-84 11')],
    9,
    4,
  ),
  head: offsetCelShape(
    'M-28 -42 L-66 -32 L-80 6 L-62 40 L-24 48 Z',
    VIOLET,
    [panelLines('M-44 -38 C-36 -10 -38 20 -44 44')],
    10,
    4,
  ),
} satisfies Record<string, CelShape>;

const CRACKS = new Path2D('M20 16 L32 28 L26 42 M66 10 L58 24 L70 36');

/** The flame behind its body is that of a small ship, drawn larger. */
const FLAME_X_PX = 78;
const FLAME_SCALE = 2.6;
/** Under its horn, as it paws the ground. */
const GLOW = { x: -92, y: 24 };

export function drawRam(
  context: CanvasRenderingContext2D,
  ram: Ram,
  frame: number,
  look: CoreLook,
): void {
  const { step } = ram.act;
  const { legs, wingCase, head, openness } = ramPose(ram.act, wingCaseOpenness(ram.act), frame);
  if (step === 'charging') {
    drawAt(context, FLAME_X_PX, 0, () => {
      drawFlame(context, 12, 14, frame);
    }, FLAME_SCALE);
  }
  drawPart(context, RAM_PARTS.legs, legs);
  drawCel(context, RAM_PARTS.body, 2);
  if (openness > 0) drawCore(context, ram, { ...look, heightScale: openness });
  drawPart(context, RAM_PARTS.wingCase, wingCase);
  drawPosed(context, head, () => {
    drawCel(context, RAM_PARTS.brow, 2);
    drawCel(context, RAM_PARTS.horn, 2);
    drawCel(context, RAM_PARTS.head, 2);
    drawEye(context, -60, -6, 7);
    if (step === 'warning') {
      const radiusPx = 5 + warningBeat(frame) * 3;
      fillCircle(context, GLOW.x, GLOW.y, radiusPx + 2, PALETTE.outline);
      fillCircle(context, GLOW.x, GLOW.y, radiusPx, PALETTE.bulletCore);
    }
  });
  if (isBossAngry(ram)) drawCracks(context, CRACKS);
}
