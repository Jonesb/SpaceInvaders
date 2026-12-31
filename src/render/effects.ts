import type { GameEvent, Point } from '../game/types';
import { PALETTE } from './palette';
import { drawAt, fillPolygon, fillStar } from './shapes';

export const MAX_PARTICLES = 240;
export const CUT_IN_SECONDS = 1.8;
/** From the hit that destroys the boss to the summary of the level. */
export const FINALE_SECONDS = 1.3;
/** How much of the finale still shows the boss, before the last explosion covers it. */
export const WRECK_SECONDS = 0.5;

const FLASH_SECONDS = 0.14;
const RING_SECONDS = 0.45;
const SHARD_SECONDS = 0.7;

/** Outlasts the gap between two shots by more than the fade, so rapid fire keeps the glow steady. */
const CORE_GLOW_SECONDS = 0.35;
const CORE_GLOW_FADE_SECONDS = 0.15;

/** Absorbs rounding, so that a timer ends on the step it should. */
const ROUNDING_SECONDS = 1e-9;

interface ParticleBase {
  readonly x: number;
  readonly y: number;
  readonly sizePx: number;
  readonly colour: string;
  /** Below 0 while the particle waits for a delayed start. */
  readonly ageSeconds: number;
  readonly lifeSeconds: number;
}

interface MovingParticle extends ParticleBase {
  readonly velocityXPxPerSecond: number;
  readonly velocityYPxPerSecond: number;
}

export type Particle =
  | (ParticleBase & { readonly kind: 'flash' | 'ring' })
  | (MovingParticle & { readonly kind: 'shard' })
  | (MovingParticle & { readonly kind: 'spark' });

export interface Effects {
  /** Oldest first. */
  readonly particles: readonly Particle[];
  readonly cutInSecondsLeft: number;
  readonly coreGlowSecondsLeft: number;
  /** Set while the destroyed boss breaks up, around its centre. */
  readonly finale: (Point & { readonly secondsLeft: number }) | undefined;
}

export const NO_EFFECTS: Effects = {
  particles: [],
  cutInSecondsLeft: 0,
  coreGlowSecondsLeft: 0,
  finale: undefined,
};

/** Ages the particles that exist, then adds the ones that these events set off. */
export function advanceEffects(
  effects: Effects,
  events: readonly GameEvent[],
  seconds: number,
): Effects {
  const defeat = events.find((event) => event.kind === 'bossDefeated');
  // The final hit has its own look, and a beam's flash on top of it would be one flash too many.
  const visibleEvents =
    defeat === undefined ? events : events.filter((event) => event.kind !== 'coreHit');
  const particles = [
    ...effects.particles
      .map((particle) => age(particle, seconds))
      .filter((particle) => particle.ageSeconds < particle.lifeSeconds),
    ...visibleEvents.flatMap(particlesFor),
  ];
  return {
    particles: particles.slice(-MAX_PARTICLES),
    cutInSecondsLeft: events.some((event) => event.kind === 'bossArrived')
      ? CUT_IN_SECONDS
      : Math.max(0, effects.cutInSecondsLeft - seconds),
    coreGlowSecondsLeft: events.some((event) => event.kind === 'coreHit')
      ? CORE_GLOW_SECONDS
      : timeLeft(effects.coreGlowSecondsLeft, seconds),
    finale:
      defeat === undefined
        ? advanceFinale(effects.finale, seconds)
        : { x: defeat.x, y: defeat.y, secondsLeft: FINALE_SECONDS },
  };
}

/** How brightly the boss's core shows that it was just hit, from 0 to 1. */
export function coreGlow(effects: Effects): number {
  return Math.min(1, effects.coreGlowSecondsLeft / CORE_GLOW_FADE_SECONDS);
}

/** Clears a finale that is still playing, so that its later explosions don't reach the next screen. */
export function endFinale(effects: Effects): Effects {
  return effects.finale === undefined ? effects : NO_EFFECTS;
}

function advanceFinale(finale: Effects['finale'], seconds: number): Effects['finale'] {
  if (finale === undefined) return undefined;
  const secondsLeft = timeLeft(finale.secondsLeft, seconds);
  return secondsLeft === 0 ? undefined : { ...finale, secondsLeft };
}

function timeLeft(secondsLeft: number, elapsedSeconds: number): number {
  const next = secondsLeft - elapsedSeconds;
  return next <= ROUNDING_SECONDS ? 0 : next;
}

function age(particle: Particle, seconds: number): Particle {
  const ageSeconds = particle.ageSeconds + seconds;
  if (particle.kind !== 'shard' && particle.kind !== 'spark') return { ...particle, ageSeconds };
  const movingSeconds = Math.min(seconds, Math.max(0, ageSeconds));
  return {
    ...particle,
    ageSeconds,
    x: particle.x + particle.velocityXPxPerSecond * movingSeconds,
    y: particle.y + particle.velocityYPxPerSecond * movingSeconds,
  };
}

function particlesFor(event: GameEvent): Particle[] {
  switch (event.kind) {
    case 'shotFired':
      return [flash(event.x, event.y, 9, PALETTE.cyanLight)];
    case 'beamFired':
      return [flash(event.x, event.y, 30, PALETTE.cyanLight), ring(event.x, event.y, 40, PALETTE.cyan)];
    case 'hit':
      return [flash(event.x, event.y, 16, PALETTE.hullLight)];
    case 'shotBlocked':
      return blockedShot(event);
    // Several mines can burst at once, so this has no flash.
    case 'ringBurst':
      return burst(event.x, event.y, 34, [PALETTE.bulletRing, PALETTE.amberLight]);
    case 'enemyMended':
      return [ring(event.x, event.y, 26, PALETTE.plumLight)];
    case 'webCaught':
      return [ring(event.x, event.y, 40, PALETTE.violetLight)];
    case 'shellBurst':
      return [ring(event.x, event.y, event.radiusPx, PALETTE.cyan)];
    case 'weaponCollected':
      return [ring(event.x, event.y, 44, PALETTE.cyan)];
    case 'shieldCollected':
      return [ring(event.x, event.y, 60, PALETTE.cyan)];
    case 'coreHit':
      return event.by === 'beam' ? beamCoreHit(event) : shotCoreHit(event);
    case 'bossAngered':
      return [
        ring(event.x, event.y, 70, PALETTE.coral),
        ring(event.x, event.y, 110, PALETTE.coral),
        ...shards(event.x, event.y, 10, 70, [PALETTE.coral, PALETTE.violet]),
      ];
    case 'explosion':
      return explosion(event.x, event.y, event.sizePx, [PALETTE.amberLight, PALETTE.violetLight]);
    case 'bossPartBroken':
      return explosion(event.x, event.y, 80, [PALETTE.amberLight, PALETTE.violetLight]);
    case 'playerLost':
      return explosion(event.x, event.y, 64, [PALETTE.cyan, PALETTE.coral]);
    case 'bossDefeated':
      return finalHit(event);
    case 'weaponSwitched':
    case 'beamReady':
    case 'enemyWarning':
    case 'enemyCharged':
    case 'enemyBeamFired':
    case 'waveStarted':
    case 'bossArrived':
      return [];
  }
}

/** Happens almost 7 times a second in rapid fire, so it must never flash. */
function shotCoreHit({ x, y }: Point): Particle[] {
  return [
    ring(x, y, 18, PALETTE.cyan),
    ...sparks(x, y, {
      count: 4,
      spreadRadians: (100 * Math.PI) / 180,
      lengthPx: 14,
      speedPxPerSecond: 170,
      lifeSeconds: 0.3,
    }),
  ];
}

/** Sparks bounce back off a plate. It happens as often as the player fires, so it must never flash. */
function blockedShot({ x, y }: Point): Particle[] {
  return sparks(x, y, {
    count: 3,
    spreadRadians: (110 * Math.PI) / 180,
    lengthPx: 10,
    speedPxPerSecond: 140,
    lifeSeconds: 0.25,
  });
}

function beamCoreHit({ x, y }: Point): Particle[] {
  return [
    ring(x, y, 44, PALETTE.cyan),
    ring(x, y, 70, PALETTE.cyan),
    ...shards(x, y, 6, 50, [PALETTE.cyan, PALETTE.cyanLight]),
    ...sparks(x, y, {
      count: 12,
      spreadRadians: (200 * Math.PI) / 180,
      lengthPx: 26,
      speedPxPerSecond: 330,
      lifeSeconds: 0.4,
    }),
    flash(x, y, 36, PALETTE.hullLight),
  ];
}

type GameEventOf<Kind extends GameEvent['kind']> = Extract<GameEvent, { kind: Kind }>;

/** The core bursts, small explosions run along the hull, and then the whole boss goes. */
function finalHit({ x, y, core }: GameEventOf<'bossDefeated'>): Particle[] {
  const colours = [PALETTE.amberLight, PALETTE.plumLight] as const;
  const hullBursts = [[-70, -60, 80], [60, -80, 90], [70, 60, 80], [-50, 80, 90]] as const;
  return [
    ring(core.x, core.y, 120, PALETTE.cyan),
    ...sparks(core.x, core.y, {
      count: 16,
      spreadRadians: Math.PI * 2,
      lengthPx: 32,
      speedPxPerSecond: 300,
      lifeSeconds: 0.5,
    }),
    flash(core.x, core.y, 60, PALETTE.hullLight),
    ...hullBursts.flatMap(([dx, dy, sizePx], i) =>
      delayed(burst(x + dx, y + dy, sizePx, colours), (i + 1) * 0.1),
    ),
    ...delayed(explosion(x, y, 150, colours), WRECK_SECONDS),
  ];
}

function delayed(particles: readonly Particle[], seconds: number): Particle[] {
  return particles.map((particle) => ({ ...particle, ageSeconds: -seconds }));
}

function flash(x: number, y: number, sizePx: number, colour: string): Particle {
  return { kind: 'flash', x, y, sizePx, colour, ageSeconds: 0, lifeSeconds: FLASH_SECONDS };
}

function ring(x: number, y: number, sizePx: number, colour: string): Particle {
  return { kind: 'ring', x, y, sizePx, colour, ageSeconds: 0, lifeSeconds: RING_SECONDS };
}

type TwoColours = readonly [first: string, second: string];

function explosion(x: number, y: number, sizePx: number, colours: TwoColours): Particle[] {
  return [...burst(x, y, sizePx, colours), flash(x, y, sizePx * 0.8, PALETTE.hullLight)];
}

/** An explosion without its flash. */
function burst(x: number, y: number, sizePx: number, colours: TwoColours): Particle[] {
  return [ring(x, y, sizePx, colours[0]), ...shards(x, y, 9, sizePx, colours)];
}

function shards(
  x: number,
  y: number,
  count: number,
  burstSizePx: number,
  colours: TwoColours,
): Particle[] {
  return Array.from({ length: count }, (_, i): Particle => {
    const angle = (i / count) * Math.PI * 2 + x;
    const speedPxPerSecond = burstSizePx * (1.6 + (i % 3) * 0.7);
    return {
      kind: 'shard',
      x,
      y,
      sizePx: burstSizePx * (0.14 + (i % 2) * 0.08),
      colour: colours[i % 2 === 0 ? 0 : 1],
      velocityXPxPerSecond: Math.cos(angle) * speedPxPerSecond,
      velocityYPxPerSecond: Math.sin(angle) * speedPxPerSecond,
      ageSeconds: 0,
      lifeSeconds: SHARD_SECONDS,
    };
  });
}

interface SparkFan {
  readonly count: number;
  /** The full width of the fan, which is centred on straight back towards the player. */
  readonly spreadRadians: number;
  readonly lengthPx: number;
  readonly speedPxPerSecond: number;
  readonly lifeSeconds: number;
}

function sparks(x: number, y: number, fan: SparkFan): Particle[] {
  // Shifts each fan by up to one gap, so that hits in different places don't all look alike.
  const shift = Math.abs((x + y) * 0.37) % 1;
  return Array.from({ length: fan.count }, (_, i): Particle => {
    const angle = Math.PI + ((i + shift) / fan.count - 0.5) * fan.spreadRadians;
    const speedPxPerSecond = fan.speedPxPerSecond * (0.7 + (i % 3) * 0.3);
    return {
      kind: 'spark',
      x,
      y,
      sizePx: fan.lengthPx,
      colour: i % 2 === 0 ? PALETTE.cyan : PALETTE.hullLight,
      velocityXPxPerSecond: Math.cos(angle) * speedPxPerSecond,
      velocityYPxPerSecond: Math.sin(angle) * speedPxPerSecond,
      ageSeconds: 0,
      lifeSeconds: fan.lifeSeconds,
    };
  });
}

export function drawParticles(
  context: CanvasRenderingContext2D,
  particles: readonly Particle[],
): void {
  for (const particle of particles) {
    if (particle.ageSeconds < 0) continue;
    const progress = particle.ageSeconds / particle.lifeSeconds;
    drawAt(context, particle.x, particle.y, () => {
      drawParticle(context, particle, progress);
    });
  }
}

function drawParticle(
  context: CanvasRenderingContext2D,
  particle: Particle,
  progress: number,
): void {
  const { sizePx, colour } = particle;
  switch (particle.kind) {
    case 'flash':
      fillStar(context, 0, 0, sizePx * (1 - progress * 0.6), 6, PALETTE.violetLight);
      fillStar(context, 0, 0, sizePx * (1 - progress * 0.6) * 0.72, 6, colour);
      return;
    case 'ring':
      context.beginPath();
      context.arc(0, 0, sizePx * (0.3 + progress * 0.7), 0, Math.PI * 2);
      context.strokeStyle = colour;
      context.lineWidth = Math.max(0.5, sizePx * 0.16 * (1 - progress));
      context.stroke();
      context.beginPath();
      context.arc(0, 0, sizePx * (0.18 + progress * 0.58), 0, Math.PI * 2);
      context.lineWidth = 1;
      context.stroke();
      return;
    case 'shard': {
      const reachPx = sizePx * (1 - progress);
      context.rotate(particle.velocityXPxPerSecond + progress * 5);
      fillPolygon(context, [[-reachPx, -reachPx * 0.5], [reachPx, 0], [-reachPx * 0.6, reachPx * 0.7]], colour);
      context.globalAlpha = 0.4;
      fillPolygon(context, [[-reachPx * 0.4, 0], [reachPx, 0], [-reachPx * 0.6, reachPx * 0.7]], PALETTE.outline);
      return;
    }
    case 'spark': {
      const lengthPx = sizePx * (1 - progress * 0.7);
      context.rotate(Math.atan2(particle.velocityYPxPerSecond, particle.velocityXPxPerSecond));
      fillPolygon(context, [[-lengthPx, 0], [-lengthPx * 0.3, -1.4], [0, 0], [-lengthPx * 0.3, 1.4]], colour);
      return;
    }
  }
}
