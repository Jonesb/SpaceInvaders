import type { BossKind, EnemyKind, WeaponKind } from './types';

/** Positions are the centre of the thing they describe. Sizes are full widths and heights. */
export interface SizePx {
  readonly widthPx: number;
  readonly heightPx: number;
}

/** A part of something larger. Its centre is given as seen from the centre of the whole. */
export interface PartBox extends SizePx {
  readonly offsetXPx: number;
  readonly offsetYPx: number;
}

export const STEP_SECONDS = 1 / 60;

export const FIELD = {
  widthPx: 960,
  heightPx: 540,
  playTopPx: 48,
  playBottomPx: 528,
  /** A formation enemy that gets this far left ends the run. */
  defenceLineXPx: 70,
} as const;

export const PLAYER = {
  startXPx: 140,
  startYPx: 288,
  speedPxPerSecond: 320,
  lives: 3,
  hitbox: { widthPx: 28, heightPx: 12 },
  drawing: { widthPx: 64, heightPx: 32 },
  invulnerableSeconds: 2,
} as const;

export interface Weapon {
  readonly damage: number;
  readonly intervalSeconds: number;
  readonly speedPxPerSecond: number;
  readonly size: SizePx;
  readonly rangePx: number;
  /** Each trigger pull fires one shot at each of these angles. */
  readonly anglesDegrees: readonly number[];
  /** How fast a shot can turn towards a target. */
  readonly turnDegreesPerSecond: number;
  /** A piercing shot flies on through every enemy it hits. */
  readonly isPiercing: boolean;
  readonly splash?: { readonly damage: number; readonly radiusPx: number };
}

/** Farther than any shot can fly before it leaves the field. */
const UNLIMITED_RANGE_PX = 1200;

export const WEAPONS: Record<WeaponKind, Weapon> = {
  pulse: {
    damage: 1,
    intervalSeconds: 0.15,
    speedPxPerSecond: 720,
    size: { widthPx: 20, heightPx: 6 },
    rangePx: UNLIMITED_RANGE_PX,
    anglesDegrees: [0],
    turnDegreesPerSecond: 0,
    isPiercing: false,
  },
  trident: {
    damage: 1,
    intervalSeconds: 0.2,
    speedPxPerSecond: 660,
    size: { widthPx: 18, heightPx: 8 },
    rangePx: UNLIMITED_RANGE_PX,
    anglesDegrees: [-12, 0, 12],
    turnDegreesPerSecond: 0,
    isPiercing: false,
  },
  rail: {
    damage: 7,
    intervalSeconds: 0.9,
    speedPxPerSecond: 2400,
    size: { widthPx: 120, heightPx: 6 },
    rangePx: UNLIMITED_RANGE_PX,
    anglesDegrees: [0],
    turnDegreesPerSecond: 0,
    isPiercing: true,
  },
  seeker: {
    damage: 2,
    intervalSeconds: 0.3,
    speedPxPerSecond: 480,
    size: { widthPx: 18, heightPx: 10 },
    rangePx: UNLIMITED_RANGE_PX,
    anglesDegrees: [0],
    turnDegreesPerSecond: 220,
    isPiercing: false,
  },
  burst: {
    damage: 4,
    intervalSeconds: 0.55,
    speedPxPerSecond: 600,
    size: { widthPx: 18, heightPx: 18 },
    rangePx: UNLIMITED_RANGE_PX,
    anglesDegrees: [0],
    turnDegreesPerSecond: 0,
    isPiercing: false,
    splash: { damage: 1, radiusPx: 72 },
  },
  arc: {
    damage: 3,
    intervalSeconds: 0.25,
    speedPxPerSecond: 900,
    size: { widthPx: 36, heightPx: 28 },
    rangePx: 200,
    anglesDegrees: [0],
    turnDegreesPerSecond: 0,
    isPiercing: false,
  },
};

/** The order of the slots on screen, and of switching between weapons. */
export const WEAPON_ORDER: readonly WeaponKind[] = [
  'pulse',
  'trident',
  'rail',
  'seeker',
  'burst',
  'arc',
];

export const BEAM = {
  damage: 8,
  chargeSeconds: 1,
  speedPxPerSecond: 1080,
  size: { widthPx: 140, heightPx: 36 },
} as const;

export const PICKUP = {
  size: { widthPx: 36, heightPx: 36 },
  driftSpeedPxPerSecond: 110,
  /** The chance for each enemy destroyed, at a top hit rate and kill speed. */
  peakChance: 0.08,
  /** A hit rate this low never earns a pickup. */
  minHitRate: 0.35,
  /** A hit rate this high earns the full chance. */
  fullHitRate: 0.85,
  /** Kills this far apart score 0. */
  slowKillSeconds: 1.5,
  /** Kills this close together score 1. */
  fastKillSeconds: 0.3,
  /** How far each new result moves its running average. */
  averageWeight: 0.1,
} as const;

/** Shields share the size and drift speed of `PICKUP`. */
export const SHIELD = {
  /** The chance for each enemy destroyed, however well the player shoots. */
  dropChance: 0.04,
  activeSeconds: 6,
  /** How long before the end the bubble starts to blink. */
  warningSeconds: 2,
} as const;

export const BULLET = {
  size: { widthPx: 10, heightPx: 10 },
  droneSpeedPxPerSecond: 220,
  gunnerSpeedPxPerSecond: 240,
  bossFanSpeedPxPerSecond: 220,
  bossAimedSpeedPxPerSecond: 260,
} as const;

export const ENEMIES: Record<
  EnemyKind,
  { readonly health: number; readonly points: number; readonly size: SizePx }
> = {
  drone: { health: 1, points: 100, size: { widthPx: 36, heightPx: 32 } },
  gunner: { health: 2, points: 200, size: { widthPx: 40, heightPx: 36 } },
  diver: { health: 1, points: 150, size: { widthPx: 44, heightPx: 28 } },
  turret: { health: 3, points: 250, size: { widthPx: 44, heightPx: 32 } },
  needle: { health: 1, points: 180, size: { widthPx: 60, heightPx: 14 } },
  brood: { health: 3, points: 200, size: { widthPx: 44, heightPx: 36 } },
  mite: { health: 1, points: 50, size: { widthPx: 20, heightPx: 16 } },
  skipper: { health: 1, points: 120, size: { widthPx: 36, heightPx: 32 } },
  bombardier: { health: 3, points: 250, size: { widthPx: 46, heightPx: 36 } },
  pinwheel: { health: 4, points: 350, size: { widthPx: 40, heightPx: 40 } },
  layer: { health: 2, points: 250, size: { widthPx: 50, heightPx: 32 } },
  phantom: { health: 2, points: 250, size: { widthPx: 40, heightPx: 44 } },
  lobber: { health: 3, points: 280, size: { widthPx: 44, heightPx: 36 } },
  bulwark: { health: 3, points: 350, size: { widthPx: 44, heightPx: 44 } },
  dodger: { health: 1, points: 250, size: { widthPx: 38, heightPx: 36 } },
  mirror: { health: 3, points: 400, size: { widthPx: 48, heightPx: 42 } },
  warden: { health: 3, points: 400, size: { widthPx: 46, heightPx: 44 } },
  mender: { health: 1, points: 300, size: { widthPx: 44, heightPx: 34 } },
  sniper: { health: 2, points: 300, size: { widthPx: 50, heightPx: 28 } },
  snare: { health: 2, points: 300, size: { widthPx: 40, heightPx: 36 } },
  nest: { health: 14, points: 1200, size: { widthPx: 84, heightPx: 76 } },
  /** One link of it. */
  chain: { health: 1, points: 100, size: { widthPx: 30, heightPx: 28 } },
  /** One of the two. */
  twin: { health: 4, points: 300, size: { widthPx: 44, heightPx: 32 } },
  mimic: { health: 2, points: 350, size: { widthPx: 40, heightPx: 38 } },
};

export const FORMATION = {
  rowSpacingPx: 56,
  columnSpacingPx: 64,
  spawnXPx: 1000,
  arrivalXPx: 620,
  arrivalSpeedPxPerSecond: 320,
  minMarchSpeedPxPerSecond: 60,
  maxMarchSpeedPxPerSecond: 180,
  stepLeftPx: 28,
  stepLeftSpeedPxPerSecond: 180,
  /** How close to the top of the play area a formation gets before it turns back. */
  edgeMarginPx: 20,
  /** The same for the bottom, where it leaves room for the turrets. */
  groundMarginPx: 52,
} as const;

/** Ships in a formation whose attacks follow a cycle take turns, so that they don't all fire at once. */
export const CYCLE_TURNS = { count: 3, delaySeconds: 0.5 } as const;

/** Ships that enter on their own keep to the same heights as a formation. */
export const SOLO = {
  enterXPx: 1020,
  minYPx: FIELD.playTopPx + FORMATION.edgeMarginPx,
  maxYPx: FIELD.playBottomPx - FORMATION.groundMarginPx,
} as const;

/** Ships that hold a place near the right edge. */
export const HOLDING = {
  /** From the moment that a ship enters. */
  staySeconds: 24,
  leaveSpeedPxPerSecond: 200,
} as const;

export const NEEDLE = {
  holdXPx: 860,
  liningSpeedPxPerSecond: 190,
  liningSeconds: 1.9,
  warningSeconds: 0.5,
  chargeSpeedPxPerSecond: 640,
  exitXPx: -70,
  /** It leaves for good after the last one. */
  chargeCount: 3,
} as const;

/** A brood lets out one mite for each of these when it is destroyed. */
export const BROOD_MITES = {
  offsetXPx: 10,
  offsetsYPx: [-8, 0, 8],
  velocityXPxPerSecond: 80,
  velocitiesYPxPerSecond: [-200, 0, 200],
} as const;

export const HOMING_MITE = {
  speedPxPerSecond: 190,
  /** How much of the way to its wanted velocity a mite gets each second. */
  turnSharePerSecond: 1.6,
  /** Any closer than this in front of the player, it stops turning back and flies on to the left. */
  passDistancePx: 60,
} as const;

export const MITE_CLOUD = {
  count: 8,
  /** How far apart they enter. */
  spacingXPx: 16,
  followSpeedPxPerSecond: 320,
  /** The middle of the cloud drifts in to here and stays. */
  holdXPx: 760,
  driftSpeedPxPerSecond: 150,
  radiusXPx: 34,
  radiusYPx: 52,
  turnRadiansPerSecond: 2.2,
  /** The cloud breathes in and out by this much. */
  wobbleXPx: 8,
  wobbleRadiansPerSecond: 3,
  /** From the start until the first one leaves. */
  peelSeconds: 3,
  peelGapSeconds: 0.55,
  peelSpeedPxPerSecond: 230,
} as const;

export const SKIPPER = {
  sitSeconds: 0.75,
  jumpSeconds: 0.28,
  jumpSpeedXPxPerSecond: 270,
  minJumpYPx: 60,
  maxJumpYPx: 120,
  muzzleOffsetXPx: -18,
} as const;

export const BOMBARDIER = {
  waitSeconds: 1.6,
  swellSeconds: 0.55,
  /** An angle of 0 is straight left. */
  fanAnglesDegrees: [-30, -15, 0, 15, 30],
  bulletSpeedPxPerSecond: 220,
  muzzleOffsetXPx: -26,
  restSeconds: 0.6,
  /** How much of the rest shows the recoil. */
  recoilSeconds: 0.25,
} as const;

export const PINWHEEL = {
  holdXPx: 720,
  driftSpeedPxPerSecond: 150,
  restSeconds: 1.1,
  spinSeconds: 3.4,
  turnRadiansPerSecond: 2.1,
  /** It fires one bullet to either side each time. */
  fireIntervalSeconds: 0.17,
  bulletSpeedPxPerSecond: 130,
  muzzleRadiusPx: 20,
} as const;

export const LAYER = {
  speedPxPerSecond: 95,
  waveHeightPx: 85,
  /** How far it flies for each radian of its wave. */
  waveLengthPx: 85,
  firstMineSeconds: 1.2,
  mineIntervalSeconds: 1,
  /** How long after each mine its tail stays wide. */
  dropSeconds: 0.2,
  mineOffsetXPx: 34,
  /** It lays no more mines from here on. */
  lastMineXPx: 120,
} as const;

export const MINE = {
  size: { widthPx: 22, heightPx: 22 },
  driftSpeedPxPerSecond: 14,
  triggerDistancePx: 190,
  /** After this long, it starts to blink wherever the player is. */
  maxAgeSeconds: 4.5,
  blinkSeconds: 0.7,
  bulletCount: 6,
  /** An angle of 0 points right. */
  firstAngleRadians: 0.3,
  bulletSpeedPxPerSecond: 150,
} as const;

export const LOBBER = {
  lobIntervalSeconds: 2.7,
  /** How much of that time shows the recoil. */
  recoilSeconds: 0.25,
  muzzleOffsetXPx: -12,
  muzzleOffsetYPx: -26,
} as const;

export const SNIPER = {
  holdXPx: 850,
  arrivalSpeedPxPerSecond: 300,
  driftSpeedPxPerSecond: 30,
  turnRadiansPerSecond: 1.1,
  /** From the start of the aiming line until it stops turning. */
  aimSeconds: 2,
  lockedSeconds: 0.5,
  beamSeconds: 0.22,
  /** From the end of the beam until the next aiming line. */
  restSeconds: 0.48,
  /** From the shot on. */
  recoilSeconds: 0.3,
  /** From the centre of the ship to the end of its barrel. */
  muzzleDistancePx: 44,
  /** The beam hurts a ship whose centre is closer to its middle than this. */
  beamReachPx: 12,
  /** The aiming line shows once the ship is this far in. */
  aimXPx: 880,
} as const;

export const SHELL = {
  size: { widthPx: 18, heightPx: 18 },
  /** From the shot to the burst, whatever the distance. */
  fuseSeconds: 1.35,
  fallPxPerSecondSquared: 420,
  /** It lands this far to the right of where the player was. */
  landingOffsetXPx: 8,
  bulletCount: 8,
  /** An angle of 0 points right. */
  firstAngleRadians: 0.2,
  bulletSpeedPxPerSecond: 140,
} as const;

export const BULWARK = {
  /** On top of the time that the plate takes to close. */
  shutSeconds: 2.2,
  openingSeconds: 0.25,
  /** From the moment that the plate starts to open until it starts to close. */
  openSeconds: 1.8,
  closingSeconds: 0.2,
  /** Counted from the moment that the plate starts to open. */
  shotSeconds: [0.45, 0.63, 0.81],
  bulletSpeedPxPerSecond: 240,
  muzzleOffsetXPx: -24,
} as const;

export const MIRROR = {
  /** On top of the time that the shell takes to close. */
  shutSeconds: 2.6,
  openingSeconds: 0.2,
  /** From the moment that the shell starts to open until it starts to close. */
  openSeconds: 1.5,
  closingSeconds: 0.2,
  returnedSpeedPxPerSecond: 260,
  returnOffsetXPx: -26,
  /** A shot that hits it above or below its middle comes back at a slant. */
  slantRadiansPerPx: 0.008,
} as const;

export const WARDEN = {
  /** Its nearest neighbours when the wave starts. */
  shieldedCount: 4,
} as const;

export const MENDER = {
  idleXPx: 840,
  idleSpeedPxPerSecond: 120,
  /** It moves this far up and down while nothing needs it. */
  idleSwayPx: 60,
  idleRadiansPerSecond: 2,
  speedPxPerSecond: 150,
  /** Where it works, seen from the damaged ship. */
  workOffsetXPx: 85,
  workOffsetYPx: -24,
  /** It starts to work once it is this close to that place. */
  linkDistancePx: 30,
  healIntervalSeconds: 1,
} as const;

export const PHANTOM = {
  /** It attacks from here or from farther left. */
  holdXPx: 800,
  speedPxPerSecond: 180,
  firstShotSeconds: 0.6,
  /** Counted from the first shot. */
  secondShotSeconds: 0.3,
  /** From the first shot until it starts to fade. */
  attackSeconds: 1.1,
  bulletSpeedPxPerSecond: 200,
  muzzleOffsetXPx: -18,
  hiddenSeconds: 1.9,
  hiddenSpeedPxPerSecond: 170,
  /** While it is hidden, it heads for a place between these two. */
  minHiddenXPx: 640,
  maxHiddenXPx: 860,
  /** From 0 to 1. What is left of it is a faint shimmer. */
  hiddenVisibility: 0.13,
  /** Any fainter than this, and nothing can hit it. */
  solidVisibility: 0.6,
  fadeOutPerSecond: 2.5,
  fadeInPerSecond: 5,
} as const;

export const DODGER = {
  holdXPx: 800,
  speedPxPerSecond: 200,
  fireIntervalSeconds: 1.8,
  bulletSpeedPxPerSecond: 200,
  muzzleOffsetXPx: -22,
  /** It reacts once the nose of a shot is this close. */
  noticeDistancePx: 130,
  /** It also reacts to shots that would miss it by less than this. */
  noticeMarginPx: 5,
  jumpSeconds: 0.15,
  jumpSpeedPxPerSecond: 430,
  /** From the start of one jump until it can make the next. */
  jumpCooldownSeconds: 1.2,
  /** With less room than this above or below, it always jumps the other way. */
  jumpRoomPx: 50,
} as const;

export const SNARE = {
  holdXPx: 780,
  /** Behind the bar at the top of the screen. */
  enterYPx: FIELD.playTopPx - 50,
  speedPxPerSecond: 110,
  /** At least this long between two webs. It also has to be in place. */
  webIntervalSeconds: 2.4,
  muzzleOffsetXPx: -24,
} as const;

export const WEB = {
  size: { widthPx: 32, heightPx: 36 },
  speedPxPerSecond: 170,
  slowSeconds: 2,
  /** What is left of the speed of a ship that is caught. */
  speedShare: 0.5,
} as const;

/** Until it opens, a mimic drifts as fast as a pickup. */
export const MIMIC = {
  /** It opens once the player is this close. */
  noticeDistancePx: 210,
  /** From the moment that it starts to open until it lunges. */
  warningSeconds: 0.45,
  /** How much of that time it takes to open. */
  openingSeconds: 0.2,
  lungeSpeedPxPerSecond: 330,
} as const;

export const NEST = {
  holdXPx: 880,
  arrivalSpeedPxPerSecond: 300,
  driftSpeedPxPerSecond: 28,
  /** It is larger than a ship of a formation, so it turns back earlier at the top and bottom. */
  minYPx: 98,
  maxYPx: 448,
  /** On top of the time that the hatch takes to close. */
  shutSeconds: 1.7,
  openingSeconds: 0.4,
  /** From the moment that the hatch starts to open until it starts to close. */
  openSeconds: 2.7,
  closingSeconds: 0.3,
  /** One drone leaves at each of these, counted from the moment that the hatch starts to open. */
  launchSeconds: [0.6, 1.2, 1.8],
  hatchOffsetXPx: -34,
} as const;

/** A drone that a nest has launched. */
export const LAUNCHED_DRONE = {
  speedPxPerSecond: 130,
  weaveSpeedPxPerSecond: 90,
  weaveRadiansPerSecond: 2.4,
  /** The first of the three drifts up this fast, and the last drifts down. */
  spreadSpeedPxPerSecond: 22,
  /** It fires once, this long after its launch. */
  fireSeconds: 1.1,
  muzzleOffsetXPx: -20,
} as const;

export const CHAIN = {
  count: 8,
  /** How far apart the links enter. */
  spacingXPx: 26,
  /** How far behind its leader a link stays. */
  followDistancePx: 25,
  speedPxPerSecond: 95,
  weaveSpeedPxPerSecond: 120,
  /** How much of the way to its wanted vertical speed the head gets each second. */
  turnSharePerSecond: 4,
  /** The head starts to turn this far inside the limits, which is as much as it needs. */
  turnRoomPx: 10,
} as const;

export const TWIN = {
  /** The two sweep left and right around here. */
  centreXPx: 670,
  sweepXPx: 210,
  sweepRadiansPerSecond: 0.75,
  /** They start their sweep this far to the right, and catch up within a second. */
  entryShiftXPx: 300,
  entrySeconds: 1,
  swayYPx: 50,
  swayRadiansPerSecond: 0.9,
  /** From the middle between them to each twin. It grows and shrinks by the next number. */
  halfGapPx: 66,
  halfGapChangePx: 20,
  gapRadiansPerSecond: 1.3,
  maxSpeedPxPerSecond: 420,
  /** The arc runs between the tips of their antennae. */
  antennaOffsetXPx: 2,
  antennaOffsetYPx: 22,
  /** The arc hurts a ship whose centre is closer to its line than this. */
  arcReachPx: 16,
  /** From the loss of its partner until the other twin charges. */
  warningSeconds: 0.7,
  /** How much of its warning is over when it comes back on the right. */
  returnSeconds: 0.1,
  chargeSpeedPxPerSecond: 340,
  /** It leaves for good after the last one. */
  chargeCount: 3,
} as const;

/** How large the explosion of a mine or a web is that the player shoots. */
export const SHOT_HAZARD_SIZE_PX = 22;

export const DIVE = {
  speedPxPerSecond: 260,
  maxVerticalSpeedPxPerSecond: 150,
  intervalSeconds: 2.2,
} as const;

/** Groups that fly along a path in single file. */
export const FLIGHT = {
  speedPxPerSecond: 190,
  spacingPx: 56,
  /** Ships any higher are still coming in from the top, so they hold their fire. */
  minFireYPx: 60,
} as const;

export const TURRET = {
  yPx: 512,
  enterXPx: 980,
  /** The ground moves at this speed too, so that turrets look fixed to it. */
  scrollSpeedPxPerSecond: 60,
  /** The countdown to the first shot starts once a turret is this far in. */
  wakeXPx: 940,
  firstShotSeconds: 1,
  fireIntervalSeconds: 2.4,
  bulletSpeedPxPerSecond: 200,
  /** A shot from any closer can't be dodged. */
  minRangePx: 120,
  muzzleOffsetYPx: -18,
} as const;

export const INTERMISSION_SECONDS = 2;

/** For destroying any boss. */
export const BOSS_POINTS = 5000;

/** What every boss has. The rest is under its own name. */
export const BOSSES: Record<
  BossKind,
  {
    readonly health: number;
    readonly spawnXPx: number;
    /** It flies in to here before it does anything else. */
    readonly holdXPx: number;
    readonly arrivalSpeedPxPerSecond: number;
    /** Between these heights, the whole drawing stays in the play area. */
    readonly minYPx: number;
    readonly maxYPx: number;
    /** The only part that takes damage. */
    readonly core: PartBox;
  }
> = {
  carrier: {
    health: 120,
    spawnXPx: 1080,
    holdXPx: 820,
    arrivalSpeedPxPerSecond: 110,
    minYPx: 168,
    maxYPx: 408,
    // Slightly proud of the hull's left side.
    core: { offsetXPx: -86, offsetYPx: 0, widthPx: 40, heightPx: 56 },
  },
  queen: {
    health: 120,
    spawnXPx: 1110,
    holdXPx: 810,
    arrivalSpeedPxPerSecond: 190,
    minYPx: 166,
    maxYPx: 410,
    core: { offsetXPx: -22, offsetYPx: -8, widthPx: 34, heightPx: 46 },
  },
  stinger: {
    health: 140,
    spawnXPx: 1110,
    holdXPx: 810,
    arrivalSpeedPxPerSecond: 190,
    minYPx: 190,
    maxYPx: 420,
    core: { offsetXPx: -52, offsetYPx: 14, widthPx: 34, heightPx: 46 },
  },
  ram: {
    health: 120,
    spawnXPx: 1110,
    holdXPx: 815,
    arrivalSpeedPxPerSecond: 190,
    minYPx: 144,
    maxYPx: 440,
    core: { offsetXPx: 14, offsetYPx: -44, widthPx: 34, heightPx: 46 },
  },
  reaper: {
    health: 150,
    spawnXPx: 1110,
    holdXPx: 820,
    arrivalSpeedPxPerSecond: 190,
    minYPx: 180,
    maxYPx: 410,
    core: { offsetXPx: -10, offsetYPx: 4, widthPx: 34, heightPx: 46 },
  },
  coil: {
    health: 200,
    spawnXPx: 1110,
    holdXPx: 795,
    arrivalSpeedPxPerSecond: 190,
    minYPx: 176,
    maxYPx: 400,
    core: { offsetXPx: 0, offsetYPx: 0, widthPx: 34, heightPx: 46 },
  },
};

export const CARRIER = {
  hull: [{ offsetXPx: 0, offsetYPx: 0, widthPx: 200, heightPx: 240 }],
  calmFireIntervalSeconds: 1.6,
  angryFireIntervalSeconds: 1.1,
} as const;

export const QUEEN = {
  driftSpeedPxPerSecond: 60,
  /** The crown, which leaves the way to the core free, and the body behind the core. */
  hull: [
    { offsetXPx: -70, offsetYPx: -40, widthPx: 56, heightPx: 6 },
    { offsetXPx: 31.5, offsetYPx: 35, widthPx: 107, heightPx: 120 },
  ],
  /** From the start of her turn to fire until she lays. */
  calmSpitSeconds: 2.6,
  angrySpitSeconds: 2,
  /** One fan at each of these, counted from the start of her turn to fire. */
  fanSeconds: [0.6, 1.7],
  /** An angle of 0 is straight left. */
  calmFanAnglesDegrees: [-30, -15, 0, 15, 30],
  angryFanAnglesDegrees: [-45, -30, -15, 0, 15, 30, 45],
  bulletSpeedPxPerSecond: 220,
  muzzleOffsetXPx: -100,
  muzzleOffsetYPx: 8,
  /** How long her jaws stay open after each fan. */
  recoilSeconds: 0.2,
  laySeconds: 1.9,
  /** One mite at each of these, counted from the moment that her tail starts to glow. */
  miteSeconds: [0.6, 0.95, 1.3],
  tailOffsetXPx: -60,
  tailOffsetYPx: 92,
  miteVelocityXPxPerSecond: -60,
  miteVelocityYPxPerSecond: 60,
} as const;

export const STINGER = {
  driftSpeedPxPerSecond: 45,
  body: { offsetXPx: 10, offsetYPx: 10, widthPx: 130, heightPx: 60 },
  /** Both claws together, over the core. */
  shutClaws: { offsetXPx: -70, offsetYPx: 14, widthPx: 90, heightPx: 80 },
  /** One above the way to the core and one below it. */
  openClaws: [
    { offsetXPx: -70, offsetYPx: -28.5, widthPx: 90, heightPx: 25 },
    { offsetXPx: -70, offsetYPx: 56.5, widthPx: 90, heightPx: 25 },
  ],
  /** On top of the time that the claws take to close. */
  shutSeconds: 2.8,
  openingSeconds: 0.25,
  /** From the moment that the claws start to open until they start to close. */
  openSeconds: 3,
  closingSeconds: 0.2,
  /** Counted from the moment that the claws are shut. Each lands somewhere else around the player. */
  shells: [
    { atSeconds: 0.3, offsetXPx: 22, offsetYPx: 0 },
    { atSeconds: 1.05, offsetXPx: 42, offsetYPx: -70 },
    { atSeconds: 1.8, offsetXPx: 62, offsetYPx: 70 },
  ],
  minShellYPx: 80,
  maxShellYPx: 500,
  tailOffsetXPx: 16,
  tailOffsetYPx: -72,
  /** How long the tail stays bent after each shell. */
  recoilSeconds: 0.25,
  /** Counted from the moment that the claws start to open. */
  fanSeconds: [0.6, 1.4, 2.2],
  /** An angle of 0 is straight left. */
  fanAnglesDegrees: [-20, 0, 20],
  bulletSpeedPxPerSecond: 220,
  muzzleOffsetXPx: -60,
  muzzleOffsetYPx: 14,
  /** From half health down it lunges to this place as its claws open. */
  lungeXPx: 650,
  lungeSeconds: 1.6,
  /** The part of the way left that it covers in a second, so it starts fast and arrives slowly. */
  openEasePerSecond: 4,
  shutEasePerSecond: 3,
} as const;

export const RAM = {
  head: { offsetXPx: -90, offsetYPx: -14, widthPx: 100, heightPx: 40 },
  shutBody: { offsetXPx: 20, offsetYPx: 4, widthPx: 170, heightPx: 110 },
  /** Lower, because the lifted wing cases leave the way to the core on its back free. */
  openBody: { offsetXPx: 20, offsetYPx: 4, widthPx: 170, heightPx: 50 },
  liningSpeedPxPerSecond: 130,
  liningSeconds: 1.1,
  calmWarningSeconds: 1,
  angryWarningSeconds: 0.7,
  chargeSpeedPxPerSecond: 620,
  /** It turns back here. */
  turnXPx: 150,
  returnSpeedPxPerSecond: 330,
  /** The part of the field that a charge goes through, which it shows while it warns. */
  bandHeightPx: 136,
  /** The band ends this far in front of its middle, under its head. */
  bandOffsetXPx: -60,
  restSeconds: 3.4,
  /** Its wing cases lift at the start of its rest, and come down as it starts to line up again. */
  openingSeconds: 1 / 3,
  closingSeconds: 0.25,
  /** Counted from the start of its rest. The last one is only for a ram with half its health left. */
  calmFanSeconds: [0.7, 1.5, 2.3],
  angryFanSeconds: [0.7, 1.5, 2.3, 3.1],
  /** An angle of 0 is straight at the player. */
  fanAnglesDegrees: [-22, 0, 22],
  bulletSpeedPxPerSecond: 200,
  muzzleOffsetXPx: -80,
} as const;

export const REAPER = {
  driftSpeedPxPerSecond: 40,
  /** Its body and its head. */
  hull: [
    { offsetXPx: 10, offsetYPx: 0, widthPx: 50, heightPx: 150 },
    { offsetXPx: -25, offsetYPx: -80, widthPx: 70, heightPx: 40 },
  ],
  arms: {
    upper: { offsetXPx: -62, offsetYPx: -46, widthPx: 100, heightPx: 56 },
    lower: { offsetXPx: -62, offsetYPx: 52, widthPx: 100, heightPx: 56 },
  },
  /** For each arm, on top of the health of the core. */
  armHealth: 25,
  /** The loss of an arm throws it back this far, and it comes back as fast as it arrived. */
  flinchXPx: 14,
  /** From the moment that an arm starts to go up until it slashes. */
  raisingSeconds: 1,
  recoveringSeconds: 1.1,
  /** A slash is a slanted line of bullets, which spreads away from the middle as it flies. */
  slashBulletCount: 8,
  slashOffsetXPx: -90,
  slashFirstOffsetYPx: 16,
  slashSpacingYPx: 13,
  slashSpreadRadians: 0.07,
  slashSpeedPxPerSecond: 250,
  /** Counted from the slash. Only from half health down. */
  burstSeconds: 0.5,
  burstOffsetsXPx: [-50, -32, -14],
  burstOffsetYPx: -60,
  burstSpeedPxPerSecond: 260,
} as const;

export const COIL = {
  driftSpeedPxPerSecond: 24,
  /** From the middle of the ring to its inner and its outer edge. */
  ringHalfWidthPx: 20,
  /** A shot gets in on either side of the middle of the gap, up to this angle away. */
  gapHalfRadians: 0.42,
  linkCount: 12,
  /** From the middle of the gap to the head. */
  headRadians: 0.55,
  linkSpacingRadians: 0.4546,
  /** Above 0 is clockwise on the screen. */
  calmTurnRadiansPerSecond: 0.95,
  angryTurnRadiansPerSecond: -1.5,
  /** It turns at this share of its speed while the gap is this close to straight left. */
  slowShare: 0.32,
  slowWithinRadians: 0.5,
  calmRadiusPx: 88,
  /** From half health down, the ring grows and shrinks around this by the next number. */
  angryRadiusPx: 100,
  breathPx: 16,
  breathRadiansPerSecond: 2,
  /** The part of the way to its wanted size that the ring covers in a second. */
  radiusEasePerSecond: 3,
  firstFireSeconds: 1,
  calmFireIntervalSeconds: 1.25,
  angryFireIntervalSeconds: 0.95,
  calmBulletCount: 8,
  angryBulletCount: 10,
  bulletSpeedPxPerSecond: 150,
  /** Outwards from the middle of the ring. */
  muzzleOffsetPx: 14,
} as const;

/** What a level is worth after its boss, for speed, accuracy and enemies destroyed. */
export const BONUS = {
  /** For each of the three. */
  maxPoints: 3000,
  /** The slowest time that earns the full bonus for speed. */
  fullTimeSeconds: 70,
  pointsLostPerSecond: 50,
  pointsPerAccuracyPercent: 30,
  pointsLostPerMissedEnemy: 500,
} as const;
