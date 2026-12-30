import { createWave } from './waves';
import type { Wave } from './waves';

export type Place = 'ringedPlanet' | 'nebula' | 'iceBelt' | 'brokenMoon' | 'darkStar';

export interface BossAttack {
  /** The boss fires one bullet of its fan at each of these angles. An angle of 0 is straight left. */
  readonly fanAnglesDegrees: readonly number[];
  readonly driftSpeedPxPerSecond: number;
}

/** Four waves and then the boss. */
export interface Level {
  readonly place: Place;
  readonly waves: readonly Wave[];
  /** Multiplies the speed at which formations march up and down. */
  readonly marchSpeedScale: number;
  readonly bossAttack: BossAttack;
}

const D = 'drone';
const G = 'gunner';
const V = 'diver';

export const LEVELS: readonly Level[] = [
  {
    place: 'ringedPlanet',
    marchSpeedScale: 1,
    bossAttack: { fanAnglesDegrees: [-30, -15, 0, 15, 30], driftSpeedPxPerSecond: 70 },
    waves: [
      {
        rows: [
          [D, D, D, D],
          [D, D, D, D],
          [D, D, D, D],
          [D, D, D, D],
          [D, D, D, D],
        ],
        flights: [],
        turretDelaysSeconds: [],
        fireIntervalSeconds: 1.2,
      },
      {
        rows: [
          [G, D, D, D],
          [G, D, D, D],
          [G, D, D, D],
          [G, D, D, D],
          [G, D, D, D],
        ],
        flights: [],
        turretDelaysSeconds: [],
        fireIntervalSeconds: 1.1,
      },
      {
        rows: [
          [D, D, V, V],
          [D, D, D, V],
          [D, D, V, V],
          [D, D, D, V],
          [D, D, V, V],
        ],
        flights: [],
        turretDelaysSeconds: [],
        fireIntervalSeconds: 1.1,
      },
      {
        rows: [
          [D, G, D, D, V],
          [G, D, D, V, V],
          [D, G, D, D, V],
          [G, D, D, V, V],
          [D, G, D, D, V],
        ],
        flights: [],
        turretDelaysSeconds: [],
        fireIntervalSeconds: 0.9,
      },
    ],
  },
];

export function levelAt(levelIndex: number): Level {
  const level = LEVELS[levelIndex];
  if (level === undefined) throw new Error(`There is no level ${levelIndex}`);
  return level;
}

export function waveAt(levelIndex: number, waveIndex: number): Wave {
  const wave = levelAt(levelIndex).waves[waveIndex];
  if (wave === undefined) throw new Error(`There is no wave ${waveIndex} in level ${levelIndex}`);
  return wave;
}

/** Everything that a player can destroy in a level, apart from the boss. */
export function enemyCountAt(levelIndex: number): number {
  return levelAt(levelIndex)
    .waves.map(createWave)
    .reduce((total, { enemies, waiting }) => total + enemies.length + waiting.length, 0);
}
