import { isBossAngry } from '../game/boss';
import { STINGER } from '../game/config';
import { openness } from '../game/defenders';
import type { Stinger } from '../game/types';
import { drawCore, drawCracks } from './bossParts';
import type { CoreLook } from './bossParts';
import { PALETTE } from './palette';
import { REST, stingerLegShiftsPx, stingerPose } from './poses';
import { AMBER, drawEye, drawPart, drawWire, panelLines, VIOLET } from './shipParts';
import { drawAt, drawCel, drawPosed, offsetCelShape } from './shapes';
import type { CelShape } from './shapes';

/** A scorpion that hides its core behind two claws and arches its tail over its back. */
const STINGER_PARTS = {
  segment: offsetCelShape(
    'M-17 -13 L10 -16 L19 0 L10 16 L-17 13 L-10 0 Z',
    VIOLET,
    [panelLines('M3 -16 L10 0 L3 16')],
    7,
    3,
  ),
  sting: offsetCelShape(
    'M24 -13 C8 -20 -14 -14 -26 0 C-34 10 -36 22 -34 36 C-26 20 -10 14 8 15 L24 12 Z',
    AMBER,
    [panelLines('M8 -16 L8 15')],
    7,
    3,
  ),
  body: offsetCelShape(
    'M-62 12 C-60 -18 -10 -30 50 -18 L92 4 L78 38 L-28 46 C-52 42 -62 32 -62 12 Z',
    VIOLET,
    [
      panelLines('M-14 -26 C-6 0 -6 24 -14 46 M22 -24 C30 0 30 20 22 42 M54 -17 C62 0 60 20 54 40', 2),
      { path: 'M30 -12 L48 -9 L52 2 L34 0 Z', colour: PALETTE.plum },
    ],
    14,
    5,
  ),
  claw: offsetCelShape(
    'M34 -9 L4 -16 C-18 -34 -52 -30 -66 -6 L-38 -11 L-30 0 L-62 9 C-44 25 -12 20 6 9 L34 9 Z',
    AMBER,
    [
      panelLines('M4 -16 L6 9 M20 -13 L20 9'),
      { path: 'M-40 -22 h5 v5 h-5 Z M-24 -21 h5 v5 h-5 Z', colour: PALETTE.amberLight },
    ],
    9,
    4,
  ),
} satisfies Record<string, CelShape>;

/** From the body to the tip. Only the last two sway, so the tail bends in its upper half. */
const SEGMENTS = [
  { x: 84, y: 8, turnRadians: 0.6, sways: false },
  { x: 108, y: -18, turnRadians: -1, sways: false },
  { x: 116, y: -52, turnRadians: -1.5, sways: false },
  { x: 104, y: -84, turnRadians: -2.2, sways: true },
  { x: 76, y: -104, turnRadians: -2.8, sways: true },
] as const;
const STING_PLACE = { x: 48, y: -104 };

const CLAWS_X_PX = -64;
const CLAWS_Y_PX = 14;
/** From the middle of the core to each shut claw. */
const CLAW_GAP_PX = 13;

/** The legs in each pose of their cycle, made once because there are four of them. */
const LEG_PATHS = [0, 1, 2, 3].map((frame) => {
  const legs = stingerLegShiftsPx(frame).map((shift, leg) => {
    const hipX = -34 + leg * 30;
    return `M${hipX} 38 L${hipX - 14 + shift} 62 L${hipX - 22 + shift} 88`;
  });
  return new Path2D(legs.join(' '));
});

const CRACKS = new Path2D('M10 0 L22 14 L14 28 L30 38 M66 0 L60 14 L70 24');

export function drawStinger(
  context: CanvasRenderingContext2D,
  stinger: Stinger,
  frame: number,
  look: CoreLook,
): void {
  const pose = stingerPose(stinger.act, openness(stinger.act, STINGER), frame);
  const legs = LEG_PATHS[frame % LEG_PATHS.length];
  if (legs !== undefined) drawWire(context, legs, PALETTE.amberLight, 6);
  for (const { x, y, turnRadians, sways } of SEGMENTS) {
    drawPosed(context, sways ? pose.tail : REST, () => {
      const place = { ...REST, shiftXPx: x, shiftYPx: y, turnRadians: turnRadians + Math.PI };
      drawPart(context, STINGER_PARTS.segment, place);
    });
  }
  drawPosed(context, pose.tail, () => {
    drawAt(context, STING_PLACE.x, STING_PLACE.y, () => {
      drawPart(context, STINGER_PARTS.sting, pose.sting);
    });
  });
  drawCel(context, STINGER_PARTS.body, 2);
  drawEye(context, -30, -10, 6);
  drawEye(context, -12, -15, 4);
  if (isBossAngry(stinger)) drawCracks(context, CRACKS);
  drawCore(context, stinger, { ...look, heightScale: 0.35 + pose.openness * 0.65 });
  for (const side of [-1, 1]) {
    const place = {
      ...REST,
      shiftXPx: CLAWS_X_PX,
      shiftYPx: CLAWS_Y_PX + side * CLAW_GAP_PX,
      scaleY: -side,
    };
    drawPosed(context, place, () => {
      drawPart(context, STINGER_PARTS.claw, pose.claw);
    });
  }
}
