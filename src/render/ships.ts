import type { EnemyKind } from '../game/types';
import { PALETTE } from './palette';
import { celShape, drawCel, fillCircle, fillPolygon } from './shapes';
import type { CelColours, CelShape } from './shapes';

const WHITE: CelColours = { base: PALETTE.hull, shade: PALETTE.hullShade, light: PALETTE.hullLight };
const CYAN: CelColours = { base: PALETTE.cyan, shade: PALETTE.cyanShade, light: PALETTE.cyanLight };
const CORAL: CelColours = { base: PALETTE.coral, shade: PALETTE.coralShade, light: PALETTE.coralLight };
const VIOLET: CelColours = { base: PALETTE.violet, shade: PALETTE.violetShade, light: PALETTE.violetLight };
const PLUM: CelColours = { base: PALETTE.plum, shade: PALETTE.plumShade, light: PALETTE.plumLight };
const AMBER: CelColours = { base: PALETTE.amber, shade: PALETTE.amberShade, light: PALETTE.amberLight };

/** All ships are drawn around their centre. The player faces right and the enemies face left. */
const PLAYER_PARTS: readonly CelShape[] = [
  celShape(
    'M6 -4 L-14 -16 L-27 -16 L-16 -3 Z',
    'M6 -4 L-20 -9 L-30 -2 Z',
    'M-12 -16 L-27 -16 L-24 -14 L-10 -14 Z',
    CORAL,
  ),
  celShape(
    'M32 2 C24 -4 14 -7 2 -8 L-18 -6 L-29 -10 L-25 0 L-29 7 L-10 9 L14 8 Z',
    'M34 3 L6 4 L-30 2 L-32 12 L34 12 Z',
    'M20 -5 L2 -8 L-18 -6 L-18 -4 L4 -5 Z',
    WHITE,
  ),
  celShape(
    'M21 -2 C17 -13 -3 -15 -9 -5 L-6 0 L12 1 Z',
    'M22 -3 L4 -3 L-10 -5 L-8 4 L22 4 Z',
    'M12 -8 C8 -12 1 -12 -2 -9 L6 -7 Z',
    CYAN,
  ),
  celShape(
    'M12 4 L-13 16 L-28 16 L-14 4 Z',
    'M4 9 L-13 16 L-28 16 L-22 11 Z',
    'M10 4 L-13 4 L-16 6 L6 6 Z',
    CORAL,
  ),
];

const ENEMY_PARTS: Readonly<Record<EnemyKind, readonly CelShape[]>> = {
  /** A round beetle with two open jaws. */
  drone: [
    celShape('M-4 -9 L-18 -13 L-11 -3 Z', 'M-4 -6 L-14 -8 L-11 -2 Z', 'M-6 -10 L-15 -12 L-8 -9 Z', AMBER),
    celShape('M-4 9 L-18 13 L-11 3 Z', 'M-4 10 L-18 13 L-12 8 Z', 'M-6 5 L-11 4 L-9 7 Z', AMBER),
    celShape(
      'M-9 -10 C-2 -17 17 -15 17 0 C17 15 -2 17 -9 10 C-13 5 -13 -5 -9 -10 Z',
      'M-14 5 C-2 8 8 6 18 -6 L18 18 L-14 18 Z',
      'M-6 -11 C0 -15 8 -14 11 -10 C6 -11 0 -10 -5 -7 Z',
      VIOLET,
    ),
  ],
  /** A tall, narrow weevil behind one long barrel. */
  gunner: [
    celShape('M-20 -4 L2 -4 L2 4 L-20 4 Z', 'M-20 1 L2 1 L2 5 L-20 5 Z', 'M-20 -4 L-2 -4 L-2 -2 L-20 -2 Z', VIOLET),
    celShape(
      'M-3 -8 L6 -18 L20 -15 L13 -4 L13 4 L20 15 L6 18 L-3 8 Z',
      'M-4 5 L10 2 L22 -2 L22 20 L-4 20 Z',
      'M0 -9 L7 -16 L15 -14 L8 -12 L3 -7 Z',
      AMBER,
    ),
  ],
  /** A flat wasp with wings swept behind it. */
  diver: [
    celShape('M-3 -3 L10 -14 L22 -13 L13 -3 Z', 'M2 -5 L18 -9 L14 -2 L-3 -2 Z', 'M9 -12 L20 -12 L16 -11 L8 -10 Z', PLUM),
    celShape('M-3 3 L10 14 L22 13 L13 3 Z', 'M4 9 L20 9 L22 15 L9 15 Z', 'M0 4 L10 4 L9 6 L2 6 Z', PLUM),
    celShape(
      'M-22 0 L-7 -6 L12 -4 L20 0 L12 4 L-7 6 Z',
      'M-22 1 L20 1 L12 7 L-7 7 Z',
      'M-14 -2 L-7 -5 L4 -4 L-6 -2 Z',
      PLUM,
    ),
    celShape('M-22 0 L-12 -4 L-9 0 L-12 4 Z', 'M-22 1 L-8 1 L-12 5 Z', 'M-18 -1 L-12 -3 L-12 -2 Z', AMBER),
  ],
};

export function drawPlayerShip(context: CanvasRenderingContext2D, seconds: number): void {
  const flamePx = 10 + Math.sin(seconds * 40) * 3;
  fillPolygon(context, [[-26, -6], [-30 - flamePx, -1], [-26, 5]], PALETTE.cyan);
  fillPolygon(context, [[-26, -3], [-28 - flamePx / 2, -1], [-26, 2]], PALETTE.hullLight);
  for (const part of PLAYER_PARTS) drawCel(context, part, 2);
}

export function drawEnemyShip(
  context: CanvasRenderingContext2D,
  kind: EnemyKind,
  isDiving: boolean,
  seconds: number,
): void {
  if (isDiving) {
    const flamePx = 10 + Math.sin(seconds * 40) * 3;
    fillPolygon(context, [[18, -4], [22 + flamePx, 0], [18, 4]], PALETTE.plumLight);
  }
  for (const part of ENEMY_PARTS[kind]) drawCel(context, part, 2);

  switch (kind) {
    case 'drone':
      drawEye(context, -4, 0, 4.5);
      return;
    case 'gunner':
      drawEye(context, 5, 0, 4);
      return;
    case 'diver':
      drawEye(context, -4, -1, 2.5);
      return;
  }
}

function drawEye(context: CanvasRenderingContext2D, x: number, y: number, radiusPx: number): void {
  fillCircle(context, x, y, radiusPx + 1.5, PALETTE.outline);
  fillCircle(context, x, y, radiusPx, PALETTE.coral);
  fillCircle(context, x - radiusPx * 0.3, y - radiusPx * 0.3, radiusPx * 0.4, PALETTE.hullLight);
}
