import { flightAt } from '../game/flight';
import type { Enemy, FlightKind, Point, Run } from '../game/types';
import { drawBulwark, drawMender, drawMirror, drawWarden } from './defenders';
import { drawLink, drawNest, drawTwin } from './heavies';
import { PALETTE } from './palette';
import { barrelDegrees, enemyPose, playerPose, poseFrame } from './poses';
import { AMBER, drawEye, drawPart, PLUM, VIOLET } from './shipParts';
import { drawBombardier, drawLayer, drawLobber, drawPinwheel, drawSniper } from './shooters';
import { drawCel, drawPosed, fillCircle, fillPolygon, trimmedCelShape } from './shapes';
import type { CelColours, CelShape } from './shapes';
import { drawBrood, drawMite, drawNeedle, drawSkipper } from './swarm';
import { drawDodger, drawMimic, drawPhantom, drawSnare } from './tricksters';

const WHITE: CelColours = { base: PALETTE.hull, shade: PALETTE.hullShade, light: PALETTE.hullLight };
const STEEL: CelColours = { base: PALETTE.hullShade, shade: PALETTE.hullLine, light: PALETTE.hull };
const CYAN: CelColours = { base: PALETTE.cyan, shade: PALETTE.cyanShade, light: PALETTE.cyanLight };
const CORAL: CelColours = { base: PALETTE.coral, shade: PALETTE.coralShade, light: PALETTE.coralLight };

/** All ships are drawn around their centre. The player faces right and the enemies face left. */
const PLAYER = {
  upperWing: trimmedCelShape(
    'M6 -4 L-14 -16 L-27 -16 L-16 -3 Z',
    'M-20 -9 L-20.7 -8.5 L-16 -3 L6 -4 Z',
    'M-27 -16 L-24 -14 L-10.7 -14 L-14 -16 Z',
    CORAL,
    [
      { path: 'M-6.3 -11.4 L-9.7 -13.4 L-24.8 -13.4 L-23.1 -11.4 Z', colour: PALETTE.hull },
      { path: 'M-14 -11 L-1.4 -3.8', colour: PALETTE.coralShade, lineWidthPx: 1 },
    ],
  ),
  nozzle: trimmedCelShape(
    'M-22 -6 L-31 -7 L-31 5 L-22 4 Z',
    'M-31 0 L-31 5 L-22 4 L-22 0 Z',
    'M-31 -7 L-22 -6 L-22 -4 L-31 -5 Z',
    STEEL,
    [{ path: 'M-28 -6.5 L-28 4.5', colour: PALETTE.outline, lineWidthPx: 1 }],
  ),
  hull: trimmedCelShape(
    'M32 2 C24 -4 14 -7 2 -8 L-18 -6 L-29 -10 L-25 0 L-29 7 L-10 9 L14 8 Z',
    'M6 4 L-26.3 2.2 L-29 7 L-10 9 L14 8 L28.4 3.2 Z',
    'M20 -5 L2 -8 L-18 -6 L-18 -4 L4 -5 Z',
    WHITE,
    [
      { path: 'M23.5 4.8 L26 4 L26 -1.8 L23.5 -3 Z', colour: PALETTE.coral },
      { path: 'M-11 -4.5 L-16 -5 L-18 0 L-11 0.5 Z', colour: PALETTE.outline },
      { path: 'M-12.5 -3 L-15 -3.4 L-16 -1 L-12.5 -0.6 Z', colour: PALETTE.cyanShade },
      {
        path: 'M-20.8 -6.9 L-20.1 7.8 M-20 2 L-10 2.5 M18 2 L31 2',
        colour: PALETTE.hullLine,
        lineWidthPx: 1,
      },
    ],
  ),
  canopy: trimmedCelShape(
    'M21 -2 C17 -13 -3 -15 -9 -5 L-6 0 L12 1 Z M-13 -5.5 L-21 -12.5 L-28 -12.5 L-24 -7.5 Z',
    'M4 -3 L-8.9 -4.8 L-6 0 L12 1 L21 -2 L20.6 -3 Z M-13.5 -5.6 L-17.6 -9.5 L-25.6 -9.5 L-24 -7.5 Z',
    'M12 -8 C8 -12 1 -12 -2 -9 L6 -7 Z',
    CYAN,
    [
      { path: 'M12.5 -7.5 L16 -5 L15 -3.5 L11.5 -5 Z', colour: PALETTE.cyanLight },
      { path: 'M7.4 -11.1 L9.3 0.7 M-2.8 -9.9 L-1.1 0.1', colour: PALETTE.outline, lineWidthPx: 1.2 },
    ],
  ),
  lowerWing: trimmedCelShape(
    'M12 4 L-13 16 L-28 16 L-14 4 Z',
    'M-22 11 L-28 16 L-13 16 L1.1 9.2 Z',
    'M10 4 L-13 4 L-16 6 L6 6 Z',
    CORAL,
    [
      { path: 'M-22.9 11.6 L-25.2 13.6 L-8 13.6 L-3.8 11.6 Z', colour: PALETTE.hull },
      { path: 'M0 4 L-13 11.5 M-16 7.5 L2 7.5', colour: PALETTE.coralShade, lineWidthPx: 1 },
    ],
  ),
} satisfies Record<string, CelShape>;

/** A round beetle with two open jaws and four short legs. */
const DRONE = {
  legs: trimmedCelShape(
    'M-3 11 L-5 18.5 L1 18.5 L4 11 Z M7 11 L7 18 L12 17 L14 9 Z M-3 -11 L-5 -18.5 L1 -18.5 L4 -11 Z M7 -11 L7 -18 L12 -17 L14 -9 Z',
    'M0 18.5 L1 18.5 L4 11 L0 11 Z M7 11 L7 18 L12 17 L13.5 11 Z',
    'M1.8 -16.5 L1 -18.5 L-5 -18.5 L-4.5 -16.5 Z M12.1 -16.5 L12 -17 L7 -18 L7 -16.5 Z',
    AMBER,
  ),
  jaws: trimmedCelShape(
    'M-8 -5 L-5 -14 L-13 -17 L-21 -13 L-16 -11 L-17.5 -7 L-12.5 -7 L-11 -3 Z M-8 5 L-5 14 L-13 17 L-21 13 L-16 11 L-17.5 7 L-12.5 7 L-11 3 Z',
    'M-12 -10 L-17.1 -7.9 L-17.5 -7 L-12.5 -7 L-11 -3 L-8 -5 L-6.6 -9.3 Z M-18.9 12.2 L-20.9 13 L-13 17 L-5 14 L-5.4 12.9 Z',
    'M-6 -14 L-13 -17 L-20 -14 L-13 -14 Z M-10 5 L-12.5 7 L-18 7 L-17 9 L-10 8 Z',
    AMBER,
  ),
  body: trimmedCelShape(
    'M-9 -10 C-2 -17 17 -15 17 0 C17 15 -2 17 -9 10 C-13 5 -13 -5 -9 -10 Z',
    'M-11.2 5.6 C-1 7.5 7.7 5.3 16.4 -4.2 L17 0 C17 15 -2 17 -9 10 Z',
    'M-6 -11 C0 -15 8 -14 11 -10 C6 -11 0 -10 -5 -7 Z',
    VIOLET,
    [
      { path: 'M7 -10 L12 -8 L14 -3 L7 -3 Z', colour: PALETTE.plum },
      { path: 'M7 10 L12 8 L14 3 L7 3 Z', colour: PALETTE.plumShade },
      {
        path: 'M3 0 L16.8 0 M2.9 -13.7 C4.7 -5.6 4.7 5.7 2.9 13.7',
        colour: PALETTE.outline,
        lineWidthPx: 1.4,
      },
    ],
  ),
} satisfies Record<string, CelShape>;

/** A tall, narrow weevil behind one long barrel. */
const GUNNER = {
  barrel: trimmedCelShape(
    'M-20 -4 L2 -4 L2 4 L-20 4 Z M10 -7 L19 -5 L19 5 L10 7 Z',
    'M-20 4 L2 4 L2 1 L-20 1 Z M10 1 L10 7 L19 5 L19 1 Z',
    'M-20 -4 L-2 -4 L-2 -2 L-20 -2 Z M10 -7 L19 -5 L19 -4 L10 -5 Z',
    VIOLET,
    [
      {
        path: 'M-12 -3.9 L-12 3.9 M-7 -3.9 L-7 3.9 M14 -2.5 L18.9 -2.5 M14 0 L18.9 0 M14 2.5 L18.9 2.5',
        colour: PALETTE.outline,
        lineWidthPx: 1.4,
      },
    ],
  ),
  muzzle: trimmedCelShape(
    'M-22 -5.5 L-16 -5.5 L-16 5.5 L-22 5.5 Z',
    'M-22 1 L-22 5.5 L-16 5.5 L-16 1 Z',
    'M-22 -6 L-16 -6 L-16 -3.5 L-22 -3.5 Z',
    AMBER,
    [{ path: 'M-18.5 2.5 L-18.5 -2.5 L-22 -2.5 L-22 2.5 Z', colour: PALETTE.outline }],
  ),
  armour: trimmedCelShape(
    'M-3 -8 L6 -18 L20 -15 L13 -4 L13 4 L20 15 L6 18 L-3 8 Z',
    'M10 2 L-3 4.8 L-3 8 L6 18 L20 15 L13 4 L13 1 Z',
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
} satisfies Record<string, CelShape>;

/** A flat wasp with wings swept behind it. */
const DIVER = {
  wings: trimmedCelShape(
    'M-3 -3 L10 -14 L22 -13 L13 -3 Z M-3 3 L10 14 L22 13 L13 3 Z',
    'M-1.3 -3 L13 -3 L18 -9 L2 -5 Z M20.9 11.8 L18.4 9 L4.1 9 L10 14 L21.4 13.1 Z',
    'M9 -12 L20 -12 L16 -11 L8 -10 Z M0 4 L10 4 L9 6 L2 6 Z',
    PLUM,
    [
      {
        path: 'M3 -4 L20 -13 M8 -3 L17 -8 M8 -7 L11 -14 M3 4 L20 13 M8 3 L17 8 M8 7 L11 14',
        colour: PALETTE.outline,
        lineWidthPx: 1,
      },
    ],
  ),
  body: trimmedCelShape(
    'M-22 0 L-7 -6 L12 -4 L20 0 L12 4 L-7 6 Z',
    'M-19.5 1 L-7 6 L12 4 L18 1 Z',
    'M-14 -2 L-7 -5 L4 -4 L-6 -2 Z',
    PLUM,
    [
      { path: 'M3.5 0 L2.4 5 L5 4.7 L6 0 L5 -4.7 L2.4 -5 Z M9 0 L8.1 4.4 L10.6 4.1 L11.5 0 L10.6 -4.1 L8.1 -4.4 Z M14.5 0 L13.8 3.1 L16.1 2 L16.5 0 L16.1 -2 L13.8 -3.1 Z', colour: PALETTE.amber },
    ],
  ),
  snout: trimmedCelShape('M-22 0 L-12 -4 L-9 0 L-12 4 Z', 'M-19.5 1 L-12 4 L-9.8 1 Z', 'M-18 -1 L-12 -3 L-12 -2 Z', AMBER),
} satisfies Record<string, CelShape>;

/** A low, wide dome on tracks. Nothing else in the game is dome-shaped. */
const TURRET = {
  barrel: trimmedCelShape(
    'M-27 -5 L-20 -5 L-20 -3.5 L2 -3.5 L2 3.5 L-20 3.5 L-20 5 L-27 5 Z',
    'M-27 1 L2 1 L2 3.5 L-20 3.5 L-20 5 L-27 5 Z',
    'M-27 -5 L-20 -5 L-20 -3.5 L2 -3.5 L2 -2 L-27 -2 Z',
    AMBER,
    [{ path: 'M-20 -3.5 L-20 3.5', colour: PALETTE.outline, lineWidthPx: 1.4 }],
  ),
  tracks: trimmedCelShape(
    'M-19 4 L19 4 L22 9 L18 16 L-18 16 L-22 9 Z',
    'M-20 12 L20 12 L18 16 L-18 16 Z',
    'M-19 4 L19 4 L20 6 L-20 6 Z',
    { base: PALETTE.violetShade, shade: PALETTE.violetLine, light: PALETTE.violet },
    [
      {
        path: 'M-14 7 h5 v5 h-5 Z M-6 7 h5 v5 h-5 Z M2 7 h5 v5 h-5 Z M10 7 h5 v5 h-5 Z',
        colour: PALETTE.outline,
      },
    ],
  ),
  dome: trimmedCelShape(
    'M-18 5 C-17 -18 17 -18 18 5 Z',
    'M-17.5 1 C-6 3 8 1 14 -7 C16.5 -4 17.8 0 18 5 L-18 5 Z',
    'M-12 -7 C-7 -13 2 -13.5 7 -11 C2 -11.5 -5 -10 -9 -5 Z',
    VIOLET,
    [{ path: 'M8 -10.6 L9 5', colour: PALETTE.outline, lineWidthPx: 1.2 }],
  ),
} satisfies Record<string, CelShape>;

/** The barrel turns around this point inside the dome. */
const TURRET_PIVOT_Y_PX = -6;

const DIVER_ANTENNAE = new Path2D('M-11 -4 Q-9 -11 1 -13 M-11 4 Q-9 11 1 13');

/** What the player's ship is doing, as far as its drawing shows it. */
export interface Attitude {
  /** From -1 (climbing) to 1 (diving). */
  readonly bank: number;
  readonly isCharging: boolean;
}

const LEVEL: Attitude = { bank: 0, isCharging: false };

export function drawPlayerShip(
  context: CanvasRenderingContext2D,
  seconds: number,
  attitude: Attitude = LEVEL,
): void {
  const flamePx = 10 + Math.sin(seconds * 40) * 3;
  fillPolygon(context, [[-30, -6], [-35 - flamePx, -1], [-30, 4]], PALETTE.cyanShade);
  fillPolygon(context, [[-30, -4.5], [-33 - flamePx * 0.75, -1], [-30, 2.5]], PALETTE.cyan);
  fillPolygon(context, [[-30, -3], [-32 - flamePx * 0.4, -1], [-30, 1]], PALETTE.hullLight);

  const pose = playerPose(poseFrame(seconds), attitude.bank, attitude.isCharging);
  drawPart(context, PLAYER.upperWing, pose.upperWing);
  drawPart(context, PLAYER.nozzle, pose.nozzle);
  drawCel(context, PLAYER.hull, 2);
  drawPart(context, PLAYER.canopy, pose.canopy);
  drawPart(context, PLAYER.lowerWing, pose.lowerWing);
}

/**
 * Turns the drawing of a flying ship, a link or a sniper, so call it inside `drawAt`. Turrets point at the
 * player, and links at the one before them.
 */
export function drawEnemyShip(
  context: CanvasRenderingContext2D,
  enemy: Enemy,
  seconds: number,
  { player, enemies }: Pick<Run, 'player' | 'enemies'>,
): void {
  if (enemy.course.kind === 'flying') {
    const { path, isMirrored, distancePx } = enemy.course;
    // The drawings face left, which is a heading of 180 degrees.
    context.rotate(flightAt(path, isMirrored, distancePx).headingRadians - Math.PI);
  }
  if (enemy.course.kind === 'diving') {
    const flamePx = 10 + Math.sin(seconds * 40) * 3;
    fillPolygon(context, [[17, -4.5], [23 + flamePx, 0], [17, 4.5]], PALETTE.plum);
    fillPolygon(context, [[17, -3], [20 + flamePx * 0.6, 0], [17, 3]], PALETTE.plumLight);
  }

  // Neighbours get different offsets, so a ripple runs diagonally across the formation.
  const frame = poseFrame(seconds, enemy.id + enemy.row);
  switch (enemy.kind) {
    case 'mite':
      drawMite(context, frame);
      return;
    case 'brood':
      drawBrood(context, enemy, frame);
      return;
    case 'needle':
      drawNeedle(context, enemy.act, frame);
      return;
    case 'skipper':
      drawSkipper(context, enemy.act, frame);
      return;
    case 'bombardier':
      drawBombardier(context, enemy.act, frame);
      return;
    case 'pinwheel':
      drawPinwheel(context, enemy.act, frame);
      return;
    case 'layer':
      drawLayer(context, enemy, frame);
      return;
    case 'phantom':
      drawPhantom(context, enemy.act, frame);
      return;
    case 'dodger':
      drawDodger(context, enemy, frame);
      return;
    case 'snare':
      drawSnare(context, frame);
      return;
    case 'mimic':
      drawMimic(context, enemy, frame);
      return;
    case 'nest':
      drawNest(context, enemy.act, frame);
      return;
    case 'chain':
      drawLink(context, enemy, enemies, frame);
      return;
    case 'twin':
      drawTwin(context, enemy, frame);
      return;
    case 'sniper':
      drawSniper(context, enemy, frame);
      return;
    case 'lobber':
      drawLobber(context, enemy.act, frame);
      return;
    case 'bulwark':
      drawBulwark(context, enemy.act, frame);
      return;
    case 'mirror':
      drawMirror(context, enemy.act, frame);
      return;
    case 'warden':
      drawWarden(context, frame);
      return;
    case 'mender':
      drawMender(context, enemy.act, frame);
      return;
    default:
      drawFirstFleet(context, enemy, enemy.kind, frame, player);
  }
}

/** The ships whose drawings are in this file. */
function drawFirstFleet(
  context: CanvasRenderingContext2D,
  enemy: Enemy,
  kind: FlightKind | 'turret',
  frame: number,
  player: Point,
): void {
  const pose = enemyPose(kind, enemy.course.kind === 'diving', frame);
  switch (pose.kind) {
    case 'drone':
      drawPart(context, DRONE.legs, pose.legs);
      drawPart(context, DRONE.jaws, pose.jaws);
      drawCel(context, DRONE.body, 2);
      fillCircle(context, -4, 0, 7.6, PALETTE.outline);
      fillCircle(context, -4, 0, 6.6, PALETTE.amberLight);
      drawEye(context, -4, 0, 4);
      return;
    case 'gunner':
      drawPart(context, GUNNER.barrel, pose.barrel);
      drawPart(context, GUNNER.muzzle, pose.barrel);
      drawPart(context, GUNNER.armour, pose.armour);
      drawEye(context, 5, 0, 4);
      return;
    case 'diver':
      drawPart(context, DIVER.wings, pose.wings);
      drawCel(context, DIVER.body, 2);
      drawCel(context, DIVER.snout, 2);
      drawPosed(context, pose.antennae, () => {
        drawAntennae(context);
      });
      drawEye(context, -4, -1, 2.5);
      return;
    case 'turret':
      context.save();
      context.translate(0, TURRET_PIVOT_Y_PX);
      // The barrel is drawn pointing left, so turning it clockwise raises it.
      context.rotate((barrelDegrees(enemy, player) * Math.PI) / 180);
      drawPart(context, TURRET.barrel, pose.barrel);
      context.restore();
      drawCel(context, TURRET.tracks, 2);
      drawCel(context, TURRET.dome, 2);
      drawEye(context, -4, -3, 3.5);
      return;
  }
}

function drawAntennae(context: CanvasRenderingContext2D): void {
  context.lineCap = 'round';
  for (const [lineWidthPx, colour] of [[4, PALETTE.outline], [1.6, PALETTE.amberLight]] as const) {
    context.lineWidth = lineWidthPx;
    context.strokeStyle = colour;
    context.stroke(DIVER_ANTENNAE);
  }
}
