import type { EnemyKind } from '../game/types';
import { PALETTE } from './palette';
import { celShape, drawCel, fillCircle, fillPolygon } from './shapes';
import type { CelColours, CelShape } from './shapes';

const WHITE: CelColours = { base: PALETTE.hull, shade: PALETTE.hullShade, light: PALETTE.hullLight };
const STEEL: CelColours = { base: PALETTE.hullShade, shade: PALETTE.hullLine, light: PALETTE.hull };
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
    [
      { path: 'M-32 -13.4 L-6 -13.4 L-6 -11.4 L-32 -11.4 Z', colour: PALETTE.hull },
      { path: 'M-14 -11 L0 -3', colour: PALETTE.coralShade, lineWidthPx: 1 },
    ],
  ),
  celShape(
    'M-22 -6 L-31 -7 L-31 5 L-22 4 Z',
    'M-32 0 L-20 0 L-20 6 L-32 6 Z',
    'M-31 -7 L-22 -6 L-22 -4 L-31 -5 Z',
    STEEL,
    [{ path: 'M-28 -8 L-28 6', colour: PALETTE.outline, lineWidthPx: 1 }],
  ),
  celShape(
    'M-12 -5 L-21 -12.5 L-28 -12.5 L-24 -4 Z',
    'M-14 -4 L-19 -9 L-30 -9 L-24 -3 Z',
    'M-21 -13 L-28 -13 L-27 -11 L-19 -11 Z',
    CYAN,
  ),
  celShape(
    'M32 2 C24 -4 14 -7 2 -8 L-18 -6 L-29 -10 L-25 0 L-29 7 L-10 9 L14 8 Z',
    'M34 3 L6 4 L-30 2 L-32 12 L34 12 Z',
    'M20 -5 L2 -8 L-18 -6 L-18 -4 L4 -5 Z',
    WHITE,
    [
      { path: 'M23.5 -6 L26 -6 L26 6 L23.5 6 Z', colour: PALETTE.coral },
      { path: 'M-11 -4.5 L-16 -5 L-18 0 L-11 0.5 Z', colour: PALETTE.outline },
      { path: 'M-12.5 -3 L-15 -3.4 L-16 -1 L-12.5 -0.6 Z', colour: PALETTE.cyanShade },
      {
        path: 'M-21 -10 L-20 10 M-20 2 L-10 2.5 M18 2 L31 2',
        colour: PALETTE.hullLine,
        lineWidthPx: 1,
      },
    ],
  ),
  celShape(
    'M21 -2 C17 -13 -3 -15 -9 -5 L-6 0 L12 1 Z',
    'M22 -3 L4 -3 L-10 -5 L-8 4 L22 4 Z',
    'M12 -8 C8 -12 1 -12 -2 -9 L6 -7 Z',
    CYAN,
    [
      { path: 'M12.5 -7.5 L16 -5 L15 -3.5 L11.5 -5 Z', colour: PALETTE.cyanLight },
      { path: 'M7 -14 L9.5 2 M-3 -11 L-1 1', colour: PALETTE.outline, lineWidthPx: 1.2 },
    ],
  ),
  celShape(
    'M12 4 L-13 16 L-28 16 L-14 4 Z',
    'M4 9 L-13 16 L-28 16 L-22 11 Z',
    'M10 4 L-13 4 L-16 6 L6 6 Z',
    CORAL,
    [
      { path: 'M2 11.6 L-32 11.6 L-32 13.6 L2 13.6 Z', colour: PALETTE.hull },
      { path: 'M0 4 L-13 11.5 M-16 7.5 L2 7.5', colour: PALETTE.coralShade, lineWidthPx: 1 },
    ],
  ),
];

const ENEMY_PARTS: Readonly<Record<EnemyKind, readonly CelShape[]>> = {
  /** A round beetle with two open jaws. */
  drone: [
    celShape('M-3 11 L-5 18.5 L1 18.5 L4 11 Z M7 11 L7 18 L12 17 L14 9 Z', 'M0 11 L14 11 L14 19 L0 19 Z', 'M0 0 Z', AMBER),
    celShape('M-3 -11 L-5 -18.5 L1 -18.5 L4 -11 Z M7 -11 L7 -18 L12 -17 L14 -9 Z', 'M0 0 Z', 'M-6 -19 L14 -19 L14 -16.5 L-6 -16.5 Z', AMBER),
    celShape(
      'M-8 -5 L-5 -14 L-13 -17 L-21 -13 L-16 -11 L-17.5 -7 L-12.5 -7 L-11 -3 Z',
      'M-4 -9 L-12 -10 L-22 -6 L-10 -2 Z',
      'M-6 -14 L-13 -17 L-20 -14 L-13 -14 Z',
      AMBER,
    ),
    celShape(
      'M-8 5 L-5 14 L-13 17 L-21 13 L-16 11 L-17.5 7 L-12.5 7 L-11 3 Z',
      'M-4 13 L-22 12 L-14 19 L-4 16 Z',
      'M-10 5 L-12.5 7 L-18 7 L-17 9 L-10 8 Z',
      AMBER,
    ),
    celShape(
      'M-9 -10 C-2 -17 17 -15 17 0 C17 15 -2 17 -9 10 C-13 5 -13 -5 -9 -10 Z',
      'M-14 5 C-2 8 8 6 18 -6 L18 18 L-14 18 Z',
      'M-6 -11 C0 -15 8 -14 11 -10 C6 -11 0 -10 -5 -7 Z',
      VIOLET,
      [
        { path: 'M7 -10 L12 -8 L14 -3 L7 -3 Z', colour: PALETTE.plum },
        { path: 'M7 10 L12 8 L14 3 L7 3 Z', colour: PALETTE.plumShade },
        {
          path: 'M3 0 L18 0 M2 -17 C5 -8 5 8 2 17',
          colour: PALETTE.outline,
          lineWidthPx: 1.4,
        },
      ],
    ),
  ],
  /** A tall, narrow weevil behind one long barrel. */
  gunner: [
    celShape('M10 -7 L19 -5 L19 5 L10 7 Z', 'M10 1 L20 1 L20 8 L10 8 Z', 'M10 -7 L19 -5 L19 -4 L10 -5 Z', VIOLET, [
      { path: 'M14 -2.5 L20 -2.5 M14 0 L20 0 M14 2.5 L20 2.5', colour: PALETTE.outline, lineWidthPx: 1.2 },
    ]),
    celShape('M-20 -4 L2 -4 L2 4 L-20 4 Z', 'M-20 1 L2 1 L2 5 L-20 5 Z', 'M-20 -4 L-2 -4 L-2 -2 L-20 -2 Z', VIOLET, [
      { path: 'M-12 -5 L-12 5 M-7 -5 L-7 5', colour: PALETTE.outline, lineWidthPx: 1.6 },
    ]),
    celShape(
      'M-22 -5.5 L-16 -5.5 L-16 5.5 L-22 5.5 Z',
      'M-23 1 L-15 1 L-15 6 L-23 6 Z',
      'M-22 -6 L-16 -6 L-16 -3.5 L-22 -3.5 Z',
      AMBER,
      [{ path: 'M-23 -2.5 L-18.5 -2.5 L-18.5 2.5 L-23 2.5 Z', colour: PALETTE.outline }],
    ),
    celShape(
      'M-3 -8 L6 -18 L20 -15 L13 -4 L13 4 L20 15 L6 18 L-3 8 Z',
      'M-4 5 L10 2 L22 -2 L22 20 L-4 20 Z',
      'M0 -9 L7 -16 L15 -14 L8 -12 L3 -7 Z',
      AMBER,
      [
        {
          path: 'M-3 -7.5 L16 -9 M-3 7.5 L16 9 M5 -13 L18 -11.5 M5 13 L18 11.5',
          colour: PALETTE.outline,
          lineWidthPx: 1.1,
        },
        {
          path: 'M12 -14.5 h1.8 v1.8 h-1.8 Z M7.5 -11 h1.8 v1.8 h-1.8 Z M7.5 9.2 h1.8 v1.8 h-1.8 Z M12 12.8 h1.8 v1.8 h-1.8 Z',
          colour: PALETTE.amberLight,
        },
      ],
    ),
  ],
  /** A flat wasp with wings swept behind it. */
  diver: [
    celShape('M-3 -3 L10 -14 L22 -13 L13 -3 Z', 'M2 -5 L18 -9 L14 -2 L-3 -2 Z', 'M9 -12 L20 -12 L16 -11 L8 -10 Z', PLUM, [
      { path: 'M3 -4 L20 -13 M8 -3 L17 -8 M8 -7 L11 -14', colour: PALETTE.outline, lineWidthPx: 1 },
    ]),
    celShape('M-3 3 L10 14 L22 13 L13 3 Z', 'M4 9 L20 9 L22 15 L9 15 Z', 'M0 4 L10 4 L9 6 L2 6 Z', PLUM, [
      { path: 'M3 4 L20 13 M8 3 L17 8 M8 7 L11 14', colour: PALETTE.outline, lineWidthPx: 1 },
    ]),
    celShape(
      'M-22 0 L-7 -6 L12 -4 L20 0 L12 4 L-7 6 Z',
      'M-22 1 L20 1 L12 7 L-7 7 Z',
      'M-14 -2 L-7 -5 L4 -4 L-6 -2 Z',
      PLUM,
      [
        { path: 'M2 -7 L4.5 -7 L6 0 L4.5 7 L2 7 L3.5 0 Z M7.5 -7 L10 -7 L11.5 0 L10 7 L7.5 7 L9 0 Z M13 -7 L15 -7 L16.5 0 L15 7 L13 7 L14.5 0 Z', colour: PALETTE.amber },
      ],
    ),
    celShape('M-22 0 L-12 -4 L-9 0 L-12 4 Z', 'M-22 1 L-8 1 L-12 5 Z', 'M-18 -1 L-12 -3 L-12 -2 Z', AMBER),
  ],
};

const DIVER_ANTENNAE = new Path2D('M-11 -4 Q-9 -11 1 -13 M-11 4 Q-9 11 1 13');

export function drawPlayerShip(context: CanvasRenderingContext2D, seconds: number): void {
  const flamePx = 10 + Math.sin(seconds * 40) * 3;
  fillPolygon(context, [[-30, -6], [-35 - flamePx, -1], [-30, 4]], PALETTE.cyanShade);
  fillPolygon(context, [[-30, -4.5], [-33 - flamePx * 0.75, -1], [-30, 2.5]], PALETTE.cyan);
  fillPolygon(context, [[-30, -3], [-32 - flamePx * 0.4, -1], [-30, 1]], PALETTE.hullLight);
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
    fillPolygon(context, [[17, -4.5], [23 + flamePx, 0], [17, 4.5]], PALETTE.plum);
    fillPolygon(context, [[17, -3], [20 + flamePx * 0.6, 0], [17, 3]], PALETTE.plumLight);
  }
  for (const part of ENEMY_PARTS[kind]) drawCel(context, part, 2);

  switch (kind) {
    case 'drone':
      fillCircle(context, -4, 0, 7.6, PALETTE.outline);
      fillCircle(context, -4, 0, 6.6, PALETTE.amberLight);
      drawEye(context, -4, 0, 4);
      return;
    case 'gunner':
      drawEye(context, 5, 0, 4);
      return;
    case 'diver':
      context.lineCap = 'round';
      for (const [lineWidthPx, colour] of [[4, PALETTE.outline], [1.6, PALETTE.amberLight]] as const) {
        context.lineWidth = lineWidthPx;
        context.strokeStyle = colour;
        context.stroke(DIVER_ANTENNAE);
      }
      drawEye(context, -4, -1, 2.5);
      return;
  }
}

function drawEye(context: CanvasRenderingContext2D, x: number, y: number, radiusPx: number): void {
  fillCircle(context, x, y, radiusPx + 1.5, PALETTE.outline);
  fillCircle(context, x, y, radiusPx, PALETTE.coral);
  fillCircle(context, x - radiusPx * 0.3, y - radiusPx * 0.3, radiusPx * 0.4, PALETTE.hullLight);
}
