import type { GameEvent } from '../game/types';
import { PALETTE } from './palette';
import { drawAt, fillPolygon, fillStar } from './shapes';

export const MAX_PARTICLES = 240;
export const CUT_IN_SECONDS = 1.8;

const FLASH_SECONDS = 0.14;
const RING_SECONDS = 0.45;
const SHARD_SECONDS = 0.7;

interface ParticleBase {
  readonly x: number;
  readonly y: number;
  readonly sizePx: number;
  readonly colour: string;
  readonly ageSeconds: number;
  readonly lifeSeconds: number;
}

export type Particle =
  | (ParticleBase & { readonly kind: 'flash' | 'ring' })
  | (ParticleBase & {
      readonly kind: 'shard';
      readonly velocityXPxPerSecond: number;
      readonly velocityYPxPerSecond: number;
    });

export interface Effects {
  /** Oldest first. */
  readonly particles: readonly Particle[];
  readonly cutInSecondsLeft: number;
}

export const NO_EFFECTS: Effects = { particles: [], cutInSecondsLeft: 0 };

/** Ages the particles that exist, then adds the ones that these events set off. */
export function advanceEffects(
  effects: Effects,
  events: readonly GameEvent[],
  seconds: number,
): Effects {
  const particles = [
    ...effects.particles
      .map((particle) => age(particle, seconds))
      .filter((particle) => particle.ageSeconds < particle.lifeSeconds),
    ...events.flatMap(particlesFor),
  ];
  return {
    particles: particles.slice(-MAX_PARTICLES),
    cutInSecondsLeft: events.some((event) => event.kind === 'bossArrived')
      ? CUT_IN_SECONDS
      : Math.max(0, effects.cutInSecondsLeft - seconds),
  };
}

function age(particle: Particle, seconds: number): Particle {
  const ageSeconds = particle.ageSeconds + seconds;
  if (particle.kind !== 'shard') return { ...particle, ageSeconds };
  return {
    ...particle,
    ageSeconds,
    x: particle.x + particle.velocityXPxPerSecond * seconds,
    y: particle.y + particle.velocityYPxPerSecond * seconds,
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
    case 'shellBurst':
      return [ring(event.x, event.y, event.radiusPx, PALETTE.cyan)];
    case 'weaponCollected':
      return [ring(event.x, event.y, 44, PALETTE.cyan)];
    case 'explosion':
      return explosion(event.x, event.y, event.sizePx, [PALETTE.amberLight, PALETTE.violetLight]);
    case 'playerLost':
      return explosion(event.x, event.y, 64, [PALETTE.cyan, PALETTE.coral]);
    case 'bossDefeated':
      return [[0, 0, 150], [-70, -60, 80], [60, -80, 90], [70, 60, 80], [-50, 80, 90]].flatMap(
        ([dx = 0, dy = 0, sizePx = 0]) =>
          explosion(event.x + dx, event.y + dy, sizePx, [PALETTE.amberLight, PALETTE.plumLight]),
      );
    case 'waveStarted':
    case 'bossArrived':
      return [];
  }
}

function flash(x: number, y: number, sizePx: number, colour: string): Particle {
  return { kind: 'flash', x, y, sizePx, colour, ageSeconds: 0, lifeSeconds: FLASH_SECONDS };
}

function ring(x: number, y: number, sizePx: number, colour: string): Particle {
  return { kind: 'ring', x, y, sizePx, colour, ageSeconds: 0, lifeSeconds: RING_SECONDS };
}

function explosion(
  x: number,
  y: number,
  sizePx: number,
  colours: readonly [ringColour: string, shardColour: string],
): Particle[] {
  const [ringColour, shardColour] = colours;
  const SHARDS = 9;
  const shards = Array.from({ length: SHARDS }, (_, i): Particle => {
    const angle = (i / SHARDS) * Math.PI * 2 + x;
    const speedPxPerSecond = sizePx * (1.6 + (i % 3) * 0.7);
    return {
      kind: 'shard',
      x,
      y,
      sizePx: sizePx * (0.14 + (i % 2) * 0.08),
      colour: i % 2 === 0 ? ringColour : shardColour,
      velocityXPxPerSecond: Math.cos(angle) * speedPxPerSecond,
      velocityYPxPerSecond: Math.sin(angle) * speedPxPerSecond,
      ageSeconds: 0,
      lifeSeconds: SHARD_SECONDS,
    };
  });
  return [ring(x, y, sizePx, ringColour), ...shards, flash(x, y, sizePx * 0.8, PALETTE.hullLight)];
}

export function drawParticles(
  context: CanvasRenderingContext2D,
  particles: readonly Particle[],
): void {
  for (const particle of particles) {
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
      fillStar(context, 0, 0, sizePx * (1 - progress * 0.6), 6, colour);
      return;
    case 'ring':
      context.beginPath();
      context.arc(0, 0, sizePx * (0.3 + progress * 0.7), 0, Math.PI * 2);
      context.strokeStyle = colour;
      context.lineWidth = Math.max(0.5, sizePx * 0.16 * (1 - progress));
      context.stroke();
      return;
    case 'shard': {
      const reachPx = sizePx * (1 - progress);
      context.rotate(particle.velocityXPxPerSecond + progress * 5);
      fillPolygon(context, [[-reachPx, -reachPx * 0.5], [reachPx, 0], [-reachPx * 0.6, reachPx * 0.7]], colour);
      return;
    }
  }
}
