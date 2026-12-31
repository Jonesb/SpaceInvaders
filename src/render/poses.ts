import { BOMBARDIER, LAYER, LOBBER, QUEEN, REAPER, SNIPER, STEP_SECONDS, STINGER } from '../game/config';
import { turretMuzzle } from '../game/turrets';
import type { Act, ArmSide, FlightKind, GameState, Point, Queen, Ram, Reaper } from '../game/types';

/** How far one part of a ship is from its resting drawing. */
export interface PartPose {
  readonly scaleX: number;
  readonly scaleY: number;
  /** The height that stays still while the part stretches. */
  readonly pivotYPx: number;
  readonly shiftXPx: number;
  readonly shiftYPx: number;
  /** Pixels to the right for each pixel down. */
  readonly skewX: number;
  /** Around the centre of the ship. Clockwise on the screen. */
  readonly turnRadians: number;
}

export const REST: PartPose = {
  scaleX: 1,
  scaleY: 1,
  pivotYPx: 0,
  shiftXPx: 0,
  shiftYPx: 0,
  skewX: 0,
  turnRadians: 0,
};

export interface PlayerPose {
  readonly upperWing: PartPose;
  readonly lowerWing: PartPose;
  readonly canopy: PartPose;
  readonly nozzle: PartPose;
}

export type EnemyPose =
  | { readonly kind: 'drone'; readonly legs: PartPose; readonly jaws: PartPose }
  | { readonly kind: 'gunner'; readonly barrel: PartPose; readonly armour: PartPose }
  | { readonly kind: 'diver'; readonly wings: PartPose; readonly antennae: PartPose }
  | { readonly kind: 'turret'; readonly barrel: PartPose };

export interface CarrierPose {
  readonly wings: PartPose;
  readonly jaws: PartPose;
}

/** Twelve poses a second is the rhythm of hand-drawn animation. */
const POSES_PER_SECOND = 12;
const ROUNDING_POSES = 1e-6;

/** One cycle each, with one value per frame. Every cycle starts at the resting drawing. */
const PLAYER_WINGS_SCALE_Y = [1, 1, 0.9, 0.9, 0.78, 0.78, 0.9, 0.9];
const PLAYER_NOZZLE_SHIFT_X_PX = [0, 0, 1.5, 1.5];
const DRONE_LEGS_SKEW_X = [0, 0.16, 0, -0.16];
const DRONE_JAWS_SCALE_Y = [1, 1, 1, 0.9, 0.76, 0.76, 0.9, 1];
const GUNNER_BARREL_SHIFT_X_PX = [0, 0, 0, 0, 4, 3, 2, 1];
const GUNNER_ARMOUR_SCALE_Y = [1, 1, 0.94, 0.88, 0.82, 0.82, 0.88, 0.94];
const DIVER_WINGS_SCALE_Y = [1, 0.85, 0.65, 0.85];
const DIVER_ANTENNAE_SCALE_Y = [1, 1.08, 1.15, 1.08];
const TURRET_BARREL_SHIFT_X_PX = [0, 0, 0, 0, 4, 3, 2, 1];
const MITE_LEGS_SKEW_X = [0, 0.35, 0, -0.35];
const BROOD_EGGS_SCALE = [1, 1.05, 1.1, 1.05];
const NEEDLE_WINGS_SCALE_Y = [1, 0.8, 0.55, 0.8];
const SKIPPER_LEGS_SCALE_Y = [1, 0.94, 0.88, 0.94];
const BOMBARDIER_LEGS_SKEW_X = [0, 0.1, 0, -0.1];
const BOMBARDIER_BODY_SCALE = [1, 1.02, 1.05, 1.02];
const LAYER_WINGS_SCALE_Y = [1, 0.94, 0.86, 0.94];
const PHANTOM_WINGS_SCALE_Y = [1, 0.86, 0.7, 0.86];
const LOBBER_LEGS_SKEW_X = [0, 0.08, 0, -0.08];
const LOBBER_MORTAR_SHIFT_Y_PX = [0, 0, 1, 1];
const SNIPER_LEGS_SCALE_Y = [1, 0.96, 0.92, 0.96];
const DODGER_WINGS_SCALE_Y = [1, 0.97, 0.94, 0.97];
const SNARE_LEGS_SHIFT_PX = [0, 2, 3, 2];
const BULWARK_PLATE_SHIFT_X_PX = [0, -1.5, -3, -1.5];
const CARRIER_WINGS_SCALE_Y = [1, 0.98, 0.95, 0.93, 0.93, 0.95, 0.98, 1];
/** The jaws only ever open, because the core between them is the only target. */
const CARRIER_JAWS_SCALE_Y = [1, 1, 1.05, 1.1, 1.1, 1.05];

/** These two are reactions, so they never pass through the resting drawing. */
const CHARGING_WINGS_SCALE_Y = [1.2, 1.1];
const DIVING_WINGS_SCALE_Y = [0.55, 0.7];

const MAX_PLAYER_WING_SCALE_Y = 1.2;

/** The number of the pose to show. Ships with different offsets are out of step. */
export function poseFrame(seconds: number, offset = 0): number {
  return Math.floor(seconds * POSES_PER_SECOND + ROUNDING_POSES) + offset;
}

/** `bank` runs from -1 (climbing) to 1 (diving). */
export function playerPose(frame: number, bank: number, isCharging: boolean): PlayerPose {
  const steppedBank = Math.round(bank * 2) / 2;
  const beat = valueAt(isCharging ? CHARGING_WINGS_SCALE_Y : PLAYER_WINGS_SCALE_Y, frame);
  const folded = beat * (1 - 0.45 * Math.abs(steppedBank));
  const spread = Math.min(MAX_PLAYER_WING_SCALE_Y, beat * (1 + 0.15 * Math.abs(steppedBank)));
  const isClimbing = steppedBank < 0;
  return {
    upperWing: { ...REST, pivotYPx: -4, scaleY: isClimbing ? folded : spread },
    lowerWing: { ...REST, pivotYPx: 4, scaleY: isClimbing ? spread : folded },
    canopy: { ...REST, scaleY: 1 + 0.15 * steppedBank },
    nozzle: { ...REST, shiftXPx: valueAt(PLAYER_NOZZLE_SHIFT_X_PX, frame) },
  };
}

export function enemyPose(kind: FlightKind | 'turret', isDiving: boolean, frame: number): EnemyPose {
  switch (kind) {
    case 'drone':
      return {
        kind,
        legs: { ...REST, skewX: valueAt(DRONE_LEGS_SKEW_X, frame) },
        jaws: { ...REST, scaleY: valueAt(DRONE_JAWS_SCALE_Y, frame) },
      };
    case 'gunner':
      return {
        kind,
        barrel: { ...REST, shiftXPx: valueAt(GUNNER_BARREL_SHIFT_X_PX, frame) },
        armour: { ...REST, scaleY: valueAt(GUNNER_ARMOUR_SCALE_Y, frame) },
      };
    case 'diver':
      if (isDiving) {
        return {
          kind,
          wings: { ...REST, scaleY: valueAt(DIVING_WINGS_SCALE_Y, frame), shiftXPx: 3 },
          antennae: { ...REST, scaleY: 0.7 },
        };
      }
      return {
        kind,
        wings: { ...REST, scaleY: valueAt(DIVER_WINGS_SCALE_Y, frame) },
        antennae: { ...REST, scaleY: valueAt(DIVER_ANTENNAE_SCALE_Y, frame) },
      };
    case 'turret':
      return {
        kind,
        barrel: { ...REST, shiftXPx: valueAt(TURRET_BARREL_SHIFT_X_PX, frame) },
      };
  }
}

const FRAMES_PER_WARNING_BEAT = 4;

/**
 * 0 or 1, for the size or colour of a warning. It changes 3 times a second, which is slow enough
 * for photosensitive players.
 */
export function warningBeat(frame: number): number {
  return Math.floor(frame / FRAMES_PER_WARNING_BEAT) % 2;
}

export function mitePose(frame: number): { readonly legs: PartPose } {
  return { legs: { ...REST, skewX: valueAt(MITE_LEGS_SKEW_X, frame) } };
}

const BROOD_EGG_POSITIONS: readonly Point[] = [{ x: 10, y: -11 }, { x: 10, y: 11 }, { x: 19, y: 0 }];

/** The eggs breathe one after another, and swell when one more hit would hatch them. */
export function broodPose(
  isAboutToHatch: boolean,
  frame: number,
): { readonly eggs: readonly PartPose[] } {
  return {
    eggs: BROOD_EGG_POSITIONS.map(({ x, y }, i) => {
      const scale = valueAt(BROOD_EGGS_SCALE, frame + i) * (isAboutToHatch ? 1.15 : 1);
      return { ...REST, scaleX: scale, scaleY: scale, shiftXPx: x, shiftYPx: y };
    }),
  };
}

/** The wings beat until the charge, and then fold back. */
export function needlePose({ step }: Act, frame: number): { readonly wings: PartPose } {
  return {
    wings:
      step === 'attacking'
        ? { ...REST, scaleY: 0.55, shiftXPx: 8 }
        : { ...REST, scaleY: valueAt(NEEDLE_WINGS_SCALE_Y, frame) },
  };
}

/** The legs breathe while it sits, and stretch out in a jump. */
export function skipperPose({ step }: Act, frame: number): { readonly legs: PartPose } {
  return {
    legs:
      step === 'attacking'
        ? { ...REST, scaleY: 1.35, shiftXPx: 3 }
        : { ...REST, scaleY: valueAt(SKIPPER_LEGS_SCALE_Y, frame) },
  };
}

export interface BombardierPose {
  readonly legs: PartPose;
  readonly body: PartPose;
  readonly horn: PartPose;
}

/** The body swells and the horn narrows before the shots. Then the horn flares, and the body jolts back. */
export function bombardierPose({ step, seconds }: Act, frame: number): BombardierPose {
  const isSwollen = step === 'warning';
  const isRecoiling = step === 'resting' && seconds < BOMBARDIER.recoilSeconds;
  const bodyScale = isSwollen ? 1.14 : valueAt(BOMBARDIER_BODY_SCALE, frame);
  return {
    legs: { ...REST, skewX: valueAt(BOMBARDIER_LEGS_SKEW_X, frame) },
    body: { ...REST, scaleX: bodyScale, scaleY: bodyScale, shiftXPx: isRecoiling ? 4 : 0 },
    horn: { ...REST, scaleY: isRecoiling ? 1.25 : isSwollen ? 0.75 : 1 },
  };
}

const PINWHEEL_BLADES = 4;
const PINWHEEL_TURN_PER_POSE_RADIANS = Math.PI / 12;

/** The four blades stand still except while it fires. */
export function pinwheelPose({ step }: Act, frame: number): { readonly blades: readonly PartPose[] } {
  const turnRadians = step === 'attacking' ? frame * PINWHEEL_TURN_PER_POSE_RADIANS : 0;
  return {
    blades: Array.from({ length: PINWHEEL_BLADES }, (_, i) => ({
      ...REST,
      turnRadians: turnRadians + (i / PINWHEEL_BLADES) * Math.PI * 2,
    })),
  };
}

/** The tail spreads for a moment after each mine. */
export function layerPose(
  { step, seconds }: Act,
  frame: number,
): { readonly wings: PartPose; readonly tail: PartPose } {
  const isDropping = step === 'attacking' && seconds < LAYER.dropSeconds;
  return {
    wings: { ...REST, scaleY: valueAt(LAYER_WINGS_SCALE_Y, frame) },
    tail: { ...REST, scaleY: isDropping ? 1.2 : 1 },
  };
}

const MINE_TURN_PER_POSE_RADIANS = 0.13;

export function minePose(frame: number): { readonly shell: PartPose } {
  return { shell: { ...REST, turnRadians: frame * MINE_TURN_PER_POSE_RADIANS } };
}

export function phantomPose(frame: number): { readonly wings: PartPose } {
  return { wings: { ...REST, scaleY: valueAt(PHANTOM_WINGS_SCALE_Y, frame) } };
}

/** The mortar settles as it waits, and is thrown back and down by each shell. */
export function lobberPose(
  { step, seconds }: Act,
  frame: number,
): { readonly legs: PartPose; readonly mortar: PartPose } {
  const isRecoiling = step === 'attacking' && seconds < LOBBER.recoilSeconds;
  return {
    legs: { ...REST, skewX: valueAt(LOBBER_LEGS_SKEW_X, frame) },
    mortar: isRecoiling
      ? { ...REST, shiftXPx: 3, shiftYPx: 6 }
      : { ...REST, shiftYPx: valueAt(LOBBER_MORTAR_SHIFT_Y_PX, frame) },
  };
}

/** The barrel is thrown back for a moment by each shot. */
export function sniperPose(
  { step, seconds }: Act,
  frame: number,
): { readonly legs: PartPose; readonly barrel: PartPose } {
  const isRecoiling =
    step === 'attacking' ||
    (step === 'resting' && seconds < SNIPER.recoilSeconds - SNIPER.beamSeconds);
  return {
    legs: { ...REST, scaleY: valueAt(SNIPER_LEGS_SCALE_Y, frame) },
    barrel: { ...REST, shiftXPx: isRecoiling ? 6 : 0 },
  };
}

export function dodgerPose(frame: number): { readonly wings: PartPose } {
  return { wings: { ...REST, scaleY: valueAt(DODGER_WINGS_SCALE_Y, frame) } };
}

/** How far out each pair of legs reaches, from front to back. They move one after another. */
export function snareLegShiftsPx(frame: number): readonly number[] {
  return SNARE_LEGS_SHIFT_PX.map((_, pair) => valueAt(SNARE_LEGS_SHIFT_PX, frame + pair));
}

const NEST_HORNS_SKEW_X = [0, 0.04, 0, -0.04];

/** The two doors of the hatch swing apart in steps. `openness` runs from 0 to 1. */
export function nestPose(
  openness: number,
  frame: number,
): { readonly horns: PartPose; readonly upperDoor: PartPose; readonly hatch: number } {
  const hatch = Math.round(openness * PLATE_STEPS) / PLATE_STEPS;
  return {
    horns: { ...REST, skewX: valueAt(NEST_HORNS_SKEW_X, frame) },
    upperDoor: { ...REST, shiftYPx: 0 - hatch * 13, turnRadians: hatch * 0.25 },
    hatch,
  };
}

const CHAIN_JAWS_SCALE_Y = [1, 0.9, 0.8, 0.9];
const CHAIN_LEGS_SKEW_X = [0, 0.25, 0, -0.25];

/** The jaws belong to the head of a chain, and the legs to every other link. */
export function chainPose(frame: number): { readonly jaws: PartPose; readonly legs: PartPose } {
  return {
    jaws: { ...REST, scaleY: valueAt(CHAIN_JAWS_SCALE_Y, frame) },
    legs: { ...REST, skewX: valueAt(CHAIN_LEGS_SKEW_X, frame) },
  };
}

const TWIN_SPARK_RADIUS_PX = [4, 5.5, 4.5, 6];

/** The size of the spark on the antenna of a twin, where the arc starts. */
export function twinSparkRadiusPx(frame: number): number {
  return valueAt(TWIN_SPARK_RADIUS_PX, frame);
}

const MIMIC_BLINK_CYCLE_FRAMES = 30;
const MIMIC_BLINK_FRAMES = 4;

/** Whether the eye of a shut mimic shows now. It does for a third of a second in every 2.5. */
export function isMimicPeeking(frame: number): boolean {
  return frame % MIMIC_BLINK_CYCLE_FRAMES >= MIMIC_BLINK_CYCLE_FRAMES - MIMIC_BLINK_FRAMES;
}

const MIMIC_CLAWS_SCALE_Y = [1, 0.92];
const MIMIC_OPENING_STEPS = 3;

/** The capsule splits in steps, and the claws unfold with it. `openness` runs from 0 to 1. */
export function mimicPose(
  openness: number,
  frame: number,
): { readonly claws: PartPose; readonly upperHalf: PartPose } {
  const swing = Math.round(openness * MIMIC_OPENING_STEPS) / MIMIC_OPENING_STEPS;
  return {
    claws: { ...REST, scaleY: swing * valueAt(MIMIC_CLAWS_SCALE_Y, frame) },
    upperHalf: { ...REST, shiftYPx: 0 - swing * 10 },
  };
}

const WEB_TURN_PER_POSE_RADIANS = 1 / 12;

export function webPose(frame: number): { readonly threads: PartPose } {
  return { threads: { ...REST, turnRadians: frame * WEB_TURN_PER_POSE_RADIANS } };
}

const PLATE_STEPS = 3;

/**
 * `openness` runs from 0 to 1. The plate swings in three steps, one for each pose while it opens. It
 * looks more than half open exactly when it is.
 */
export function bulwarkPose(openness: number, frame: number): { readonly upperPlate: PartPose } {
  const swing = Math.round(openness * PLATE_STEPS) / PLATE_STEPS;
  return {
    upperPlate: {
      ...REST,
      shiftXPx: swing * 5 + valueAt(BULWARK_PLATE_SHIFT_X_PX, frame),
      shiftYPx: 0 - swing * 11,
      turnRadians: swing * 0.3,
    },
  };
}

/** The upper half of a mirror's shell. It opens in steps, and looks more than half open when it is. */
export function mirrorPose(openness: number): { readonly upperShell: PartPose } {
  const swing = Math.round(openness * PLATE_STEPS) / PLATE_STEPS;
  return { upperShell: { ...REST, shiftXPx: swing * 4, shiftYPx: 0 - swing * 10 } };
}

const GLINT_FRAMES = 24;
const GLINT_STEP_PX = 2.4;

/** How far a glint has moved along a shut shell, from its front end. */
export function glintShiftPx(frame: number): number {
  return (frame % GLINT_FRAMES) * GLINT_STEP_PX;
}

const WARDEN_PRONGS_SCALE_Y = [1, 0.97, 0.94, 0.97];
const WARDEN_CORE_GROWTH_PX = [0, 1, 2, 1];

export function wardenPose(
  frame: number,
): { readonly prongs: PartPose; readonly coreGrowthPx: number } {
  return {
    prongs: { ...REST, scaleY: valueAt(WARDEN_PRONGS_SCALE_Y, frame) },
    coreGrowthPx: valueAt(WARDEN_CORE_GROWTH_PX, frame),
  };
}

const MENDER_WINGS_SCALE_Y = [1, 0.82, 0.62, 0.82];

export function menderPose(frame: number): { readonly wings: PartPose } {
  return { wings: { ...REST, scaleY: valueAt(MENDER_WINGS_SCALE_Y, frame) } };
}

const BARREL_STEP_DEGREES = 15;

/**
 * How far a turret's barrel is raised to point at a player: 90 is straight up, and more than that
 * points right. It turns in steps, and never sinks to the ground on either side.
 */
export function barrelDegrees(turret: Point, player: Point): number {
  const muzzle = turretMuzzle(turret);
  const upPx = Math.max(0, muzzle.y - player.y);
  const degrees = (Math.atan2(upPx, muzzle.x - player.x) * 180) / Math.PI;
  const stepped = Math.round(degrees / BARREL_STEP_DEGREES) * BARREL_STEP_DEGREES;
  return Math.max(BARREL_STEP_DEGREES, Math.min(180 - BARREL_STEP_DEGREES, stepped));
}

/** The carrier moves at half speed until it is angry. */
export function carrierPose(frame: number, isAngry: boolean): CarrierPose {
  const carrierFrame = isAngry ? frame : Math.floor(frame / 2);
  return {
    wings: { ...REST, scaleY: valueAt(CARRIER_WINGS_SCALE_Y, carrierFrame) },
    jaws: { ...REST, scaleY: valueAt(CARRIER_JAWS_SCALE_Y, carrierFrame) },
  };
}

const QUEEN_WINGS_SCALE_Y = [1, 0.9, 0.76, 0.9];
const QUEEN_WINGS_SHIFT_Y_PX = [0, -2, -5, -2];
const QUEEN_LAYING_SHIFT_X_PX = [0, -3];
const QUEEN_JAWS_SHIFT_Y_PX = [0, 0, 0, 0, 1, 1, 2, 2];

export interface QueenPose {
  readonly wings: PartPose;
  readonly sting: PartPose;
  readonly jaws: PartPose;
}

/** Her sting twitches while she lays, and her jaws drop for a moment after each fan. */
export function queenPose({ step, seconds }: Queen['act'], frame: number): QueenPose {
  const isRecoiling =
    step === 'spitting' &&
    QUEEN.fanSeconds.some((at) => seconds >= at && seconds < at + QUEEN.recoilSeconds);
  return {
    wings: {
      ...REST,
      scaleY: valueAt(QUEEN_WINGS_SCALE_Y, frame),
      shiftYPx: valueAt(QUEEN_WINGS_SHIFT_Y_PX, frame),
    },
    sting: { ...REST, shiftXPx: step === 'laying' ? valueAt(QUEEN_LAYING_SHIFT_X_PX, frame) : 0 },
    jaws: { ...REST, shiftYPx: isRecoiling ? 4 : valueAt(QUEEN_JAWS_SHIFT_Y_PX, frame) },
  };
}

const STINGER_TAIL_SHIFT_X_PX = [0, 0, -2, -2, -4, -4, -2, -2];
const STINGER_LEG_SHIFT_X_PX = [0, 3, 0, -3];

export interface StingerPose {
  /** Of the upper claw. The lower one is its mirror image. */
  readonly claw: PartPose;
  /** Of the upper half of the tail. */
  readonly tail: PartPose;
  /** On top of the pose of the tail. */
  readonly sting: PartPose;
  /** From 0 to 1, in the steps in which the claws open. */
  readonly openness: number;
}

/** The claws swing apart in steps, and the tail bends for a moment after each shell. */
export function stingerPose({ step, seconds }: Act, openness: number, frame: number): StingerPose {
  const swing = Math.round(openness * PLATE_STEPS) / PLATE_STEPS;
  const isRecoiling =
    step === 'waiting' &&
    STINGER.shells.some(
      ({ atSeconds: at }) => seconds >= at && seconds < at + STINGER.recoilSeconds,
    );
  return {
    claw: { ...REST, shiftXPx: swing * 8, shiftYPx: 0 - swing * 24, turnRadians: swing * 0.25 },
    tail: { ...REST, shiftXPx: valueAt(STINGER_TAIL_SHIFT_X_PX, frame) },
    sting: isRecoiling ? { ...REST, shiftXPx: -10, shiftYPx: 8 } : REST,
    openness: swing,
  };
}

/** One value for each leg on this side. They step one after another. */
export function stingerLegShiftsPx(frame: number): readonly number[] {
  return [0, 1, 2, 3].map((leg) => valueAt(STINGER_LEG_SHIFT_X_PX, frame + leg * 2));
}

const RAM_LEGS_SKEW_X = [0, 0.05, 0, -0.05];
const RAM_HEAD_WARNING_SHIFT_X_PX = [6, 9];
/** The wing cases turn around the back of the body. */
const RAM_HINGE: Point = { x: 104, y: 4 };
const RAM_CASE_TURN_RADIANS = 0.62;

export interface RamPose {
  readonly legs: PartPose;
  readonly wingCase: PartPose;
  readonly head: PartPose;
  /** From 0 to 1, in the steps in which the wing cases lift. */
  readonly openness: number;
}

/** Its legs trail in a charge, and it pulls its head in and shakes it before one. */
export function ramPose({ step }: Ram['act'], openness: number, frame: number): RamPose {
  const lift = Math.round(openness * PLATE_STEPS) / PLATE_STEPS;
  return {
    legs: { ...REST, skewX: step === 'charging' ? 0.3 : valueAt(RAM_LEGS_SKEW_X, frame) },
    wingCase: turnedAround(RAM_HINGE, lift * RAM_CASE_TURN_RADIANS),
    head: {
      ...REST,
      shiftXPx: step === 'warning' ? valueAt(RAM_HEAD_WARNING_SHIFT_X_PX, frame) : 0,
    },
    openness: lift,
  };
}

/** Turns a part around a point other than the centre of its ship. */
function turnedAround({ x, y }: Point, turnRadians: number): PartPose {
  const cos = Math.cos(turnRadians);
  const sin = Math.sin(turnRadians);
  return {
    ...REST,
    turnRadians,
    shiftXPx: x - (x * cos - y * sin),
    shiftYPx: y - (x * sin + y * cos),
  };
}

/** Even at rest, the arms of a reaper are never quite still. */
const REAPER_ARM_TURN_RADIANS = [0, 0.03, 0.06, 0.03];

/** How far an arm of a reaper is turned at its shoulder. Above 0 it is raised, away from the middle. */
export function reaperArmTurn({ act, activeArm }: Reaper, side: ArmSide, frame: number): number {
  const swing = side === activeArm ? swingAt(act) : 0;
  return swing + valueAt(REAPER_ARM_TURN_RADIANS, frame);
}

/** The arm goes up fast, waits, comes down past its place in the slash, and then drifts back to it. */
function swingAt({ step, seconds }: Reaper['act']): number {
  const totalSeconds = step === 'raising' ? seconds : REAPER.raisingSeconds + seconds;
  // The swing takes its poses at the same rate as everything else.
  const at = poseFrame(totalSeconds) / POSES_PER_SECOND;
  if (at < 0.9) return 0.75 * Math.min(1, at * 3);
  if (at < 1.1) return 0.75 - (at - 0.9) * 6;
  return Math.min(0, (at - 1.1) * 1.2 - 0.4);
}

const COIL_SPIKES_TURN_RADIANS = Math.PI / 24;

/** The spikes around the core of a coil turn a little every two poses. */
export function coilSpikesTurn(frame: number): number {
  return Math.floor(frame / 2) * COIL_SPIKES_TURN_RADIANS;
}

function valueAt(cycle: readonly number[], frame: number): number {
  const value = cycle[frame % cycle.length];
  if (value === undefined) throw new Error(`There is no pose for frame ${frame}`);
  return value;
}

/** The player's tilt, taken from its change in height because the rules keep no vertical speed. */
export interface Flight {
  readonly playerYPx: number | undefined;
  /** From -1 (climbing) to 1 (diving). */
  readonly bank: number;
}

export const LEVEL_FLIGHT: Flight = { playerYPx: undefined, bank: 0 };

const FULL_BANK_SECONDS = 0.15;
const MIN_CLIMB_PX = 0.01;

/** Follows the player by one step. */
export function advanceFlight(flight: Flight, state: GameState): Flight {
  if (state.kind !== 'playing') return LEVEL_FLIGHT;
  const playerYPx = state.run.player.y;
  const changePx = playerYPx - (flight.playerYPx ?? playerYPx);
  const targetBank = Math.abs(changePx) < MIN_CLIMB_PX ? 0 : Math.sign(changePx);
  const maxTurn = STEP_SECONDS / FULL_BANK_SECONDS;
  const turn = Math.max(-maxTurn, Math.min(maxTurn, targetBank - flight.bank));
  return { playerYPx, bank: flight.bank + turn };
}
