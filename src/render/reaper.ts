import { isBossAngry } from '../game/boss';
import { wholeArms } from '../game/reaper';
import type { Reaper } from '../game/types';
import { drawCore, drawCracks } from './bossParts';
import type { CoreLook } from './bossParts';
import { PALETTE } from './palette';
import { reaperArmTurn } from './poses';
import { AMBER, drawEye, drawWire, panelLines, PLUM, VIOLET } from './shipParts';
import { drawCel, fillCircle, offsetCelShape } from './shapes';
import type { CelShape } from './shapes';

/** A mantis with a tall body, a three-cornered head and two long scythes. */
const REAPER_PARTS = {
  legs: offsetCelShape(
    'M14 74 L-2 116 L14 116 L32 82 Z M52 84 L58 118 L72 116 L72 82 Z',
    AMBER,
    [],
    6,
    3,
  ),
  tail: offsetCelShape(
    'M8 36 C42 14 98 26 118 62 C98 94 40 96 4 80 Z',
    VIOLET,
    [
      panelLines('M42 22 C54 44 54 70 42 92 M76 25 C88 46 88 66 78 91', 2),
      { path: 'M59 21 C71 44 71 70 60 93', colour: PALETTE.amber, lineWidthPx: 7 },
    ],
    12,
    5,
  ),
  body: offsetCelShape(
    'M-8 -66 L16 -70 L38 36 L14 86 L-18 62 L-26 0 Z',
    PLUM,
    [panelLines('M-22 -34 L24 -34 M-20 36 L36 34', 2)],
    10,
    5,
  ),
  head: offsetCelShape(
    'M-70 -66 L-26 -106 L22 -96 L8 -62 L-32 -50 Z',
    VIOLET,
    [panelLines('M-26 -106 L-18 -54')],
    10,
    5,
  ),
  scythe: offsetCelShape(
    'M8 -9 L-38 -30 L-58 -25 C-94 -18 -118 6 -126 44 C-104 18 -80 6 -54 1 L-36 -8 L0 9 Z',
    AMBER,
    [panelLines('M-38 -30 L-36 -8 M-58 -25 L-54 1 M-76 -20 C-94 -8 -108 10 -118 30', 1.8)],
    8,
    4,
  ),
} satisfies Record<string, CelShape>;

const ANTENNAE = new Path2D('M-30 -102 Q-52 -122 -84 -116 M-20 -104 Q-30 -128 -60 -132');
const CRACKS = new Path2D('M4 -40 L14 -26 L8 -12 M60 40 L70 54 L62 70');

/** The lower arm is the upper one upside down, and swings as its mirror image. */
const SHOULDERS = [
  { side: 'upper', x: -4, y: -30, scaleY: 1 },
  { side: 'lower', x: 2, y: 38, scaleY: -1 },
] as const;

export function drawReaper(
  context: CanvasRenderingContext2D,
  reaper: Reaper,
  frame: number,
  look: CoreLook,
): void {
  drawCel(context, REAPER_PARTS.legs, 2);
  drawCel(context, REAPER_PARTS.tail, 2);
  drawCel(context, REAPER_PARTS.body, 2);
  drawWire(context, ANTENNAE, PALETTE.amberLight, 2);
  drawCel(context, REAPER_PARTS.head, 2);
  drawEye(context, -44, -74, 8);
  drawEye(context, -8, -86, 6);
  if (isBossAngry(reaper)) drawCracks(context, CRACKS);
  drawCore(context, reaper, look);
  const whole = wholeArms(reaper);
  for (const { side, x, y, scaleY } of SHOULDERS) {
    if (!whole.includes(side)) {
      fillCircle(context, x, y, 9, PALETTE.outline);
      fillCircle(context, x, y, 6, PALETTE.amberShade);
      continue;
    }
    context.save();
    context.translate(x, y);
    context.scale(1, scaleY);
    context.rotate(reaperArmTurn(reaper, side, frame));
    drawCel(context, REAPER_PARTS.scythe, 2);
    context.restore();
    fillCircle(context, x, y, 7, PALETTE.outline);
    fillCircle(context, x, y, 5, PALETTE.amberLight);
  }
}
