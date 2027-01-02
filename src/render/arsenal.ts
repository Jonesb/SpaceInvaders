import { FIELD, WEAPON_ORDER } from '../game/config';
import type { Arsenal, Shot, WeaponKind, WeaponPickup } from '../game/types';
import { PALETTE } from './palette';
import { celShape, drawAt, drawCel, drawText, fillPolygon } from './shapes';
import type { CelColours, CelShape } from './shapes';

export const WHITE: CelColours = { base: PALETTE.hull, shade: PALETTE.hullShade, light: PALETTE.hullLight };
const CYAN: CelColours = { base: PALETTE.cyan, shade: PALETTE.cyanShade, light: PALETTE.cyanLight };
const CORAL: CelColours = { base: PALETTE.coral, shade: PALETTE.coralShade, light: PALETTE.coralLight };

const WEAPON_NAMES: Readonly<Record<WeaponKind, string>> = {
  pulse: 'PULSE',
  trident: 'TRIDENT',
  rail: 'RAIL GUN',
  seeker: 'SEEKER',
  burst: 'BURST',
  arc: 'ARC',
};

/** Every shape points right, around its centre. */
const DART = celShape(
  'M12 0 L2 -3 L-3 -8 L-3 -3 L-11 -4 L-8 0 L-11 4 L-3 3 L-3 8 L2 3 Z',
  'M12 0 L-12 1 L-12 9 L4 9 Z',
  'M8 -1 L1 -3 L-3 -7 L-3 -2 L-10 -3 L-9 -1 Z',
  CYAN,
);

const RAIL_SHOT: readonly CelShape[] = [
  celShape('M42 -9 L-44 -9 L-50 -5 L36 -5 Z', 'M42 -7 L-50 -7 L-50 -4 L42 -4 Z', 'M42 -9 L-44 -9 L-45 -8 L41 -8 Z', CYAN),
  celShape('M42 9 L-44 9 L-50 5 L36 5 Z', 'M42 7 L-50 7 L-50 10 L42 10 Z', 'M36 5 L-50 5 L-49 6 L37 6 Z', CYAN),
  celShape('M62 0 L30 -3 L-60 -2 L-60 2 L30 3 Z', 'M62 0 L-60 1 L-60 4 L30 4 Z', 'M50 -1 L30 -3 L-60 -2 L-60 -1 Z', WHITE),
];

const MISSILE: readonly CelShape[] = [
  celShape(
    'M-2 -3 L-9 -9 L-13 -9 L-10 0 L-13 9 L-9 9 L-2 3 Z',
    'M-2 1 L-14 1 L-14 10 L-6 10 Z',
    'M-4 -4 L-9 -9 L-12 -9 L-11 -7 Z',
    CORAL,
  ),
  celShape(
    'M14 0 C11 -4 7 -5 2 -5 L-9 -4 L-9 4 L2 5 C7 5 11 4 14 0 Z',
    'M14 0 L-10 1 L-10 6 L6 6 Z',
    'M9 -3 L2 -5 L-9 -4 L-9 -2 L4 -3 Z',
    WHITE,
    [
      { path: 'M4 -6 L7 -6 L7 6 L4 6 Z', colour: PALETTE.cyan },
      { path: 'M-4 -5 L-4 5', colour: PALETTE.hullLine, lineWidthPx: 1 },
    ],
  ),
];

const SHELL: readonly CelShape[] = [
  celShape(
    'M12 0 L6 -11 L-6 -11 L-12 0 L-6 11 L6 11 Z',
    'M13 -2 L4 5 L-12 3 L-7 12 L7 12 Z',
    'M6 -11 L-6 -11 L-10 -3 L-7 -4 L-4 -8 L5 -8 Z',
    CYAN,
    [{ path: 'M6 -11 L-6 11 M-6 -11 L6 11 M-12 0 L12 0', colour: PALETTE.cyanShade, lineWidthPx: 1 }],
  ),
  celShape('M6 0 L3 -5 L-3 -5 L-6 0 L-3 5 L3 5 Z', 'M6 0 L-5 2 L-3 6 L3 6 Z', 'M3 -5 L-3 -5 L-5 -1 L0 -3 Z', CORAL),
];

const CRESCENT = celShape(
  'M-8 -19 C18 -13 18 13 -8 19 C3 9 3 -9 -8 -19 Z',
  'M-8 20 L-2 6 C6 8 9 2 12 -4 L16 6 L4 20 Z',
  'M-6 -18 C6 -14 11 -7 11 -1 C8 -8 4 -13 -6 -18 Z',
  WHITE,
);

const CRESCENT_WAKE = celShape(
  'M-8 -13 C10 -9 10 9 -8 13 C0 6 0 -6 -8 -13 Z',
  'M-8 14 L-2 4 L8 1 L8 14 Z',
  'M-7 -12 C2 -9 5 -5 5 -1 C2 -6 -1 -9 -7 -12 Z',
  CYAN,
);

const CAPSULE = celShape(
  'M20 0 L11 -19 L-11 -19 L-20 0 L-11 19 L11 19 Z',
  'M21 -2 L13 2 L8 14 L-16 14 L-12 20 L12 20 Z',
  'M11 -19 L-11 -19 L-19 -2 L-15 -2 L-9 -16 L10 -16 Z',
  WHITE,
  [{ path: 'M20 0 L15 0 M-20 0 L-15 0', colour: PALETTE.coral, lineWidthPx: 3 }],
);

/** Draws a shot around its centre, turned to face the way it flies. */
export function drawWeaponShot(
  context: CanvasRenderingContext2D,
  shot: Shot,
  weapon: Exclude<WeaponKind, 'pulse'>,
  seconds: number,
): void {
  context.save();
  context.rotate(Math.atan2(shot.velocityYPxPerSecond, shot.velocityXPxPerSecond));
  switch (weapon) {
    case 'trident':
      drawCel(context, DART, 2);
      break;
    case 'rail':
      for (const part of RAIL_SHOT) drawCel(context, part, 2);
      break;
    case 'seeker': {
      const flamePx = 9 + Math.sin(seconds * 40) * 3;
      fillPolygon(context, [[-9, -3], [-12 - flamePx, 0], [-9, 3]], PALETTE.cyan);
      drawMissile(context);
      break;
    }
    case 'burst':
      drawShell(context);
      break;
    case 'arc':
      drawAt(context, -8, 0, () => {
        drawCel(context, CRESCENT_WAKE, 2);
      });
      drawAt(context, 8, 0, () => {
        drawCel(context, CRESCENT, 2);
      });
      break;
  }
  context.restore();
}

function drawMissile(context: CanvasRenderingContext2D): void {
  for (const part of MISSILE) drawCel(context, part, 2);
}

function drawShell(context: CanvasRenderingContext2D): void {
  for (const part of SHELL) drawCel(context, part, 2);
}

/** A simple sign for a weapon, about 20 px across, that echoes the shape of its shot. */
function drawWeaponIcon(context: CanvasRenderingContext2D, weapon: WeaponKind): void {
  switch (weapon) {
    case 'pulse':
      fillPolygon(context, [[10, 0], [3, -4], [-6, -3], [-10, 0], [-6, 3], [3, 4]], PALETTE.cyan);
      fillPolygon(context, [[7, 0], [2, -2], [-6, 0], [2, 2]], PALETTE.hullLight);
      return;
    case 'trident':
      for (const [y, degrees] of [[-6, -20], [0, 0], [6, 20]] as const) {
        context.save();
        context.translate(degrees === 0 ? 2 : 0, y);
        context.rotate((degrees * Math.PI) / 180);
        fillPolygon(context, [[8, 0], [1, -3], [-8, 0], [1, 3]], degrees === 0 ? PALETTE.hullLight : PALETTE.cyan);
        context.restore();
      }
      return;
    case 'rail':
      for (const y of [-6, 6]) {
        fillPolygon(context, [[9, y - 1.5], [-9, y - 1.5], [-9, y + 1.5], [9, y + 1.5]], PALETTE.cyan);
      }
      fillPolygon(context, [[11, 0], [4, -2], [-11, -1], [-11, 1], [4, 2]], PALETTE.hullLight);
      return;
    case 'seeker':
      drawAt(context, 0, 0, () => {
        drawMissile(context);
      }, 0.8);
      return;
    case 'burst':
      drawAt(context, 0, 0, () => {
        drawShell(context);
      }, 0.8);
      return;
    case 'arc':
      drawAt(context, -1, 0, () => {
        drawCel(context, CRESCENT, 2);
      }, 0.55);
      return;
  }
}

/** A capsule with its weapon's icon behind a dark window. */
export function drawPickup(context: CanvasRenderingContext2D, pickup: WeaponPickup): void {
  drawCel(context, CAPSULE);
  fillPolygon(context, [[16, 0], [8, -14], [-8, -14], [-16, 0], [-8, 14], [8, 14]], PALETTE.cyan);
  drawEmptyWindow(context);
  drawWeaponIcon(context, pickup.weapon);
}

/** The dark window of a capsule, with nothing behind it. */
export function drawEmptyWindow(context: CanvasRenderingContext2D): void {
  fillPolygon(context, [[14, 0], [7, -12], [-7, -12], [-14, 0], [-7, 12], [7, 12]], PALETTE.outline);
}

const SLOTS = { firstXPx: 592, spacingPx: 28, widthPx: 25, heightPx: 30 } as const;

/** One fixed slot for each weapon. Missing weapons are dim, and the selected one is framed. */
export function drawWeaponSlots(context: CanvasRenderingContext2D, arsenal: Arsenal): void {
  WEAPON_ORDER.forEach((weapon, i) => {
    const isOwned = arsenal.owned.includes(weapon);
    drawAt(context, SLOTS.firstXPx + i * SLOTS.spacingPx, FIELD.playTopPx / 2, () => {
      const box = (insetPx: number, colour: string): void => {
        const x = SLOTS.widthPx / 2 - insetPx;
        const y = SLOTS.heightPx / 2 - insetPx;
        fillPolygon(context, [[-x, -y], [x, -y], [x, y], [-x, y]], colour);
      };
      if (weapon === arsenal.selected) box(-1, PALETTE.hullLight);
      box(1, isOwned ? PALETTE.nearCloud : PALETTE.space);
      if (!isOwned) context.globalAlpha = 0.25;
      drawWeaponIcon(context, weapon);
    });
  });
}

/** Names the selected weapon just below the slots. Draw it before anything that moves. */
export function drawWeaponName(context: CanvasRenderingContext2D, weapon: WeaponKind): void {
  const middleX = SLOTS.firstXPx + ((WEAPON_ORDER.length - 1) * SLOTS.spacingPx) / 2;
  drawText(context, WEAPON_NAMES[weapon], middleX, FIELD.playTopPx + 13, {
    sizePx: 13,
    align: 'center',
    colour: PALETTE.cyan,
    outlineWidthPx: 5,
  });
}
