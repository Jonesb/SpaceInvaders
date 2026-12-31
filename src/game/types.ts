export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface Input {
  /** From -1 (left) to 1 (right). */
  readonly moveX: number;
  /** From -1 (up) to 1 (down). */
  readonly moveY: number;
  readonly fire: boolean;
  readonly charge: boolean;
  /** True for one step per key press. */
  readonly confirm: boolean;
  /** True for one step per key press. */
  readonly pause: boolean;
  /** True for one step per key press. */
  readonly nextWeapon: boolean;
  /** True for one step per key press. */
  readonly previousWeapon: boolean;
}

export interface Player extends Point {
  readonly shotCooldownSeconds: number;
  readonly chargedSeconds: number;
  /** Set after losing a life. */
  readonly invulnerableSeconds: number;
  /** Set by collecting a shield. */
  readonly shieldSeconds: number;
  /** Set by flying into a web, which halves the ship's speed. */
  readonly slowSeconds: number;
}

/** The enemies that can fly along a path. */
export type FlightKind = 'drone' | 'gunner' | 'diver';
/** The enemies that can have a place in a formation. */
export type RowKind = FlightKind | 'bombardier' | 'brood' | 'bulwark' | 'lobber' | 'mirror' | 'warden';
/** The enemies that enter on their own and go their own way. */
export type SoloKind =
  | 'needle'
  | 'mite'
  | 'skipper'
  | 'pinwheel'
  | 'layer'
  | 'phantom'
  | 'dodger'
  | 'snare'
  | 'sniper'
  | 'mender'
  | 'mimic'
  | 'nest'
  | 'chain'
  | 'twin';
export type EnemyKind = RowKind | SoloKind | 'turret';

export type FlightPathName = 'ribbon' | 'loop' | 'hook' | 'crescent';

/** What only one kind of ship has to remember while it holds its place. */
export type HoldingExtra =
  | { readonly kind: 'none' }
  | {
      readonly kind: 'spiral';
      /** The direction of its next bullet. */
      readonly angleRadians: number;
    }
  | {
      readonly kind: 'jets';
      /** Since the start of its last jump, up to the time after which it can jump again. */
      readonly jumpedSeconds: number;
      readonly direction: VerticalDirection;
    }
  | {
      readonly kind: 'aim';
      /** Where its barrel points. An angle of 0 points right. */
      readonly angleRadians: number;
      /** The way that it drifts between its shots. */
      readonly direction: VerticalDirection;
    }
  | {
      readonly kind: 'repair';
      /** It waits for work around this height. */
      readonly homeYPx: number;
      /** The ship that it is repairing now. */
      readonly targetId: number | undefined;
    }
  | {
      readonly kind: 'drift';
      /** The way that it moves now, up or down. */
      readonly direction: VerticalDirection;
    };

/** What an enemy is doing. It can only do one of these at a time. */
export type Course =
  | { readonly kind: 'formation' }
  /** Has left the formation for good, and heads for the player. */
  | { readonly kind: 'diving' }
  | {
      readonly kind: 'flying';
      readonly path: FlightPathName;
      /** Flips the path top to bottom. */
      readonly isMirrored: boolean;
      /** How far along its path the ship is. Below 0 while it waits to enter. */
      readonly distancePx: number;
    }
  /** Stands on the ground and moves with it. */
  | { readonly kind: 'ground'; readonly fireCooldownSeconds: number }
  /** Gets into place for a charge, and holds still while it warns of it. */
  | { readonly kind: 'lining'; readonly chargesLeft: number }
  /** Flies ahead, and turns for nothing. */
  | {
      readonly kind: 'straight';
      readonly velocityXPxPerSecond: number;
      readonly velocityYPxPerSecond: number;
      /** How many more charges follow this one. */
      readonly chargesLeft: number;
    }
  /** Holds its place in a cloud until its turn to leave comes. */
  | {
      readonly kind: 'circling';
      /** Its place around the cloud, and in the order of leaving. The first is 0. */
      readonly slot: number;
      readonly cloudYPx: number;
    }
  /** Sits where it is, or jumps to this height. */
  | { readonly kind: 'jumping'; readonly targetYPx: number }
  /** Weaves across the field to the left. */
  | { readonly kind: 'crossing'; readonly centreYPx: number }
  /** Drifts to the left like a pickup, or holds still while it opens. */
  | { readonly kind: 'drifting' }
  /** One link of a chain. The first of them weaves, and each of the others follows the one before it. */
  | {
      readonly kind: 'linked';
      /** The link that it follows. Nothing for the head. */
      readonly leaderId: number | undefined;
      /** The way that the chain weaves now. */
      readonly direction: VerticalDirection;
      /** Of the head. It takes a moment to turn round. */
      readonly velocityYPxPerSecond: number;
    }
  /** Sweeps the field together with a partner. Row 0 is the upper one of the two. */
  | { readonly kind: 'paired'; readonly partnerId: number; readonly centreYPx: number }
  /** Has left a nest, and weaves to the left. */
  | {
      readonly kind: 'launched';
      /** Its place among the ships that leave through the same open hatch. The first is 0. */
      readonly slot: number;
    }
  /** Stays near the right edge until its time is up. */
  | {
      readonly kind: 'holding';
      readonly holdPoint: Point;
      readonly stayedSeconds: number;
      readonly extra: HoldingExtra;
    }
  /** Has stayed for long enough, and flies off to the right. */
  | { readonly kind: 'leaving' }
  /** Turns towards the player, until it has passed. */
  | {
      readonly kind: 'homing';
      readonly velocityXPxPerSecond: number;
      readonly velocityYPxPerSecond: number;
    };

/** Where something is in a cycle of several steps. */
export interface Cycle<Step extends string> {
  readonly step: Step;
  /** How long this step has lasted. Below 0 while an enemy waits to enter or to take its turn. */
  readonly seconds: number;
}

/** The step of its own cycle that an enemy is in. Kinds without a cycle stay in `waiting`. */
export type Act = Cycle<'waiting' | 'warning' | 'attacking' | 'resting'>;

export interface Enemy extends Point {
  readonly id: number;
  readonly kind: EnemyKind;
  readonly row: number;
  readonly health: number;
  readonly course: Course;
  readonly act: Act;
  /** The warden that shields this ship for as long as it is there. */
  readonly wardenId: number | undefined;
}

export type WeaponKind = 'pulse' | 'trident' | 'rail' | 'seeker' | 'burst' | 'arc';

/** The weapons that the player holds. */
export interface Arsenal {
  /** Always in the order of `WEAPON_ORDER`. */
  readonly owned: readonly WeaponKind[];
  readonly selected: WeaponKind;
}

export type WeaponPickup = Point & { readonly kind: 'weapon'; readonly weapon: WeaponKind };
export type ShieldPickup = Point & { readonly kind: 'shield' };

/** Left by a destroyed enemy, and drifts left until it is caught or lost. */
export type Pickup = WeaponPickup | ShieldPickup;

/** How well the player has been shooting. It decides how likely a weapon pickup is. */
export interface Performance {
  /** Running average from 0 to 1 of trigger pulls that hit an enemy. */
  readonly hitRate: number;
  /** Running average from 0 (slow) to 1 (fast) of the time between kills. */
  readonly killSpeed: number;
  readonly secondsSinceKill: number;
  /** Volleys in flight that have not hit anything yet. */
  readonly openVolleyIds: readonly number[];
}

/** What the player has done in this level so far. It decides the bonuses at the end. */
export interface LevelTally {
  /** Whole steps, because adding up fractions of a second drifts. */
  readonly stepCount: number;
  /** Trigger pulls during waves that hit an enemy. */
  readonly hitVolleyCount: number;
  readonly missedVolleyCount: number;
  readonly destroyedCount: number;
  /** Enemies that others let out during the level, on top of the ones in its waves. */
  readonly releasedCount: number;
}

export interface Shot extends Point {
  readonly kind: 'shot';
  readonly weapon: WeaponKind;
  /** Shared by everything that one trigger pull fires. */
  readonly volleyId: number;
  readonly velocityXPxPerSecond: number;
  readonly velocityYPxPerSecond: number;
  readonly rangeLeftPx: number;
  /** Where its nose was a step ago. For a shot that was just fired, the nose of the ship. */
  readonly cameFrom: Point;
  readonly hitEnemyIds: readonly number[];
}

export interface Beam extends Point {
  readonly kind: 'beam';
  readonly volleyId: number;
  /** The same as for a shot. */
  readonly cameFrom: Point;
  readonly hitEnemyIds: readonly number[];
}

export interface Bullet extends Point {
  readonly kind: 'bullet';
  readonly velocityXPxPerSecond: number;
  readonly velocityYPxPerSecond: number;
}

/** Drifts, and bursts into bullets. One shot destroys it. */
export interface Mine extends Point {
  readonly kind: 'mine';
  readonly ageSeconds: number;
  /** How long it has been blinking. Nothing until it starts to. */
  readonly armedSeconds: number | undefined;
}

/** The bullets that something bursts into, spread evenly all the way round. */
export interface Ring {
  readonly bulletCount: number;
  readonly firstAngleRadians: number;
  readonly bulletSpeedPxPerSecond: number;
}

/** Falls in an arc, and bursts into bullets where it lands. */
export interface Shell extends Point {
  readonly kind: 'shell';
  readonly velocityXPxPerSecond: number;
  readonly velocityYPxPerSecond: number;
  readonly fuseSeconds: number;
  readonly burst: Ring;
}

/** Slows the player down, but costs no life. One shot destroys it. */
export interface Web extends Point {
  readonly kind: 'web';
  readonly velocityXPxPerSecond: number;
  readonly velocityYPxPerSecond: number;
}

/** Whatever enemies leave behind or throw, apart from plain bullets. */
export type Hazard = Mine | Shell | Web;

export type Projectile = Shot | Beam | Bullet | Hazard;

export type VerticalDirection = 1 | -1;

export type FormationMotion =
  | { readonly kind: 'arriving'; readonly distanceLeftPx: number }
  | { readonly kind: 'marching'; readonly direction: VerticalDirection }
  | {
      readonly kind: 'steppingLeft';
      readonly distanceLeftPx: number;
      readonly nextDirection: VerticalDirection;
    };

export interface Formation {
  readonly motion: FormationMotion;
  readonly startingCount: number;
  readonly fireCooldownSeconds: number;
  readonly diveCooldownSeconds: number;
}

interface BossBase<Kind extends string> extends Point {
  readonly kind: Kind;
  readonly health: number;
}

export interface Queen extends BossBase<'queen'> {
  readonly direction: VerticalDirection;
  readonly act: Cycle<'spitting' | 'laying'>;
}

export interface Stinger extends BossBase<'stinger'> {
  readonly direction: VerticalDirection;
  /** Of its claws, which open and shut like a plate. */
  readonly act: Act;
}

export interface Ram extends BossBase<'ram'> {
  readonly act: Cycle<'lining' | 'warning' | 'charging' | 'returning' | 'resting'>;
}

export type ArmSide = 'upper' | 'lower';

export interface Reaper extends BossBase<'reaper'> {
  readonly direction: VerticalDirection;
  /** The hits that each arm can still take. At 0 it is broken. */
  readonly armHealth: Readonly<Record<ArmSide, number>>;
  /** The arm whose turn it is to slash. */
  readonly activeArm: ArmSide;
  readonly act: Cycle<'raising' | 'recovering'>;
}

export interface Coil extends BossBase<'coil'> {
  readonly direction: VerticalDirection;
  /** The direction of the gap in its ring, from its centre. An angle of 0 points right. */
  readonly gapRadians: number;
  readonly radiusPx: number;
  /** Since it came to its place. */
  readonly ageSeconds: number;
  readonly fireCooldownSeconds: number;
}

/** The end of a level. Each kind also holds what only its own attacks have to remember. */
export type Boss = Queen | Stinger | Ram | Reaper | Coil;
export type BossKind = Boss['kind'];

/** What follows an intermission: a wave of the level, or the boss once every wave is cleared. */
export type NextPhase =
  | { readonly kind: 'wave'; readonly waveIndex: number }
  | { readonly kind: 'boss' };

export type Phase =
  | {
      readonly kind: 'intermission';
      readonly secondsLeft: number;
      readonly next: NextPhase;
    }
  | {
      readonly kind: 'wave';
      readonly waveIndex: number;
      readonly formation: Formation;
      /** Enemies of this wave that have not entered yet, so nothing can hit or aim at them. */
      readonly waiting: readonly Enemy[];
    }
  | { readonly kind: 'boss'; readonly boss: Boss };

export interface Run {
  readonly seed: number;
  readonly levelIndex: number;
  readonly score: number;
  readonly lives: number;
  readonly player: Player;
  readonly arsenal: Arsenal;
  readonly enemies: readonly Enemy[];
  readonly projectiles: readonly Projectile[];
  readonly nextVolleyId: number;
  /** For the next enemy that enters during this wave. Every wave counts from 0 again. */
  readonly nextEnemyId: number;
  readonly performance: Performance;
  readonly tally: LevelTally;
  readonly pickups: readonly Pickup[];
  readonly phase: Phase;
}

/** The screens outside a run carry the seed that the next run starts from. */
export type GameState =
  | { readonly kind: 'title'; readonly seed: number }
  | { readonly kind: 'playing'; readonly run: Run }
  | { readonly kind: 'paused'; readonly run: Run }
  /** The summary after a boss. The run's score doesn't include the bonuses yet. */
  | { readonly kind: 'levelComplete'; readonly run: Run }
  | {
      readonly kind: 'gameOver';
      readonly score: number;
      readonly seed: number;
      /** The level that the player reached, which is where the next try starts. */
      readonly levelIndex: number;
    }
  | { readonly kind: 'victory'; readonly score: number; readonly seed: number };

export type GameEvent =
  | {
      readonly kind: 'shotFired';
      readonly x: number;
      readonly y: number;
      readonly weapon: WeaponKind;
    }
  /** The player selected a different weapon. Losing one along with a life doesn't count. */
  | { readonly kind: 'weaponSwitched'; readonly weapon: WeaponKind }
  /** The beam has just become fully charged. */
  | { readonly kind: 'beamReady'; readonly x: number; readonly y: number }
  | { readonly kind: 'beamFired'; readonly x: number; readonly y: number }
  | { readonly kind: 'hit'; readonly x: number; readonly y: number }
  | {
      readonly kind: 'shellBurst';
      readonly x: number;
      readonly y: number;
      readonly radiusPx: number;
    }
  | {
      readonly kind: 'coreHit';
      readonly x: number;
      readonly y: number;
      readonly by: 'shot' | 'beam';
    }
  /** An enemy has started the warning before its attack, or a mine has started to blink. */
  | { readonly kind: 'enemyWarning'; readonly x: number; readonly y: number }
  | { readonly kind: 'enemyCharged'; readonly x: number; readonly y: number }
  /** A mender has given a ship one hit back. */
  | { readonly kind: 'enemyMended'; readonly x: number; readonly y: number }
  /** A sniper has fired. The beam starts here. */
  | { readonly kind: 'enemyBeamFired'; readonly x: number; readonly y: number }
  /** A mine or a shell has burst into its bullets. */
  | { readonly kind: 'ringBurst'; readonly x: number; readonly y: number }
  /** The player has flown into a web. */
  | { readonly kind: 'webCaught'; readonly x: number; readonly y: number }
  /** A shot or a beam reached an enemy that it can't hurt now. */
  | { readonly kind: 'shotBlocked'; readonly x: number; readonly y: number }
  | { readonly kind: 'bossAngered'; readonly x: number; readonly y: number }
  /** A boss has lost a part with health of its own, such as an arm. */
  | { readonly kind: 'bossPartBroken'; readonly x: number; readonly y: number }
  | { readonly kind: 'explosion'; readonly x: number; readonly y: number; readonly sizePx: number }
  | {
      readonly kind: 'weaponCollected';
      readonly x: number;
      readonly y: number;
      readonly weapon: WeaponKind;
    }
  | { readonly kind: 'shieldCollected'; readonly x: number; readonly y: number }
  | { readonly kind: 'playerLost'; readonly x: number; readonly y: number }
  | { readonly kind: 'waveStarted'; readonly waveIndex: number }
  | { readonly kind: 'bossArrived' }
  | {
      readonly kind: 'bossDefeated';
      /** The centre of the boss. */
      readonly x: number;
      readonly y: number;
      readonly core: Point;
    };

export interface StepResult {
  readonly state: GameState;
  readonly events: readonly GameEvent[];
}
