import type { BossKind, FlightKind, FlightPathName, SoloKind } from './types';
import { createWave } from './waves';
import type { FlightGroup, SoloGroup, Wave } from './waves';

export type Place = 'ringedPlanet' | 'nebula' | 'iceBelt' | 'brokenMoon' | 'darkStar';

/** How a carrier attacks. The other bosses are the same wherever they appear. */
export interface BossAttack {
  /** The carrier fires one bullet of its fan at each of these angles. An angle of 0 is straight left. */
  readonly fanAnglesDegrees: readonly number[];
  readonly driftSpeedPxPerSecond: number;
}

/** Four waves and then the boss. */
export interface Level {
  readonly place: Place;
  readonly waves: readonly Wave[];
  /** Multiplies the speed at which formations march up and down. */
  readonly marchSpeedScale: number;
  readonly boss: BossKind;
  readonly bossAttack: BossAttack;
}

const D = 'drone';
const G = 'gunner';
const V = 'diver';
const B = 'bombardier';
const O = 'brood';
const K = 'bulwark';
const L = 'lobber';
const R = 'mirror';
const W = 'warden';
/** An empty place in a formation. */
const _ = 'gap';

function lineOf(count: number, kind: FlightKind): FlightKind[] {
  return Array<FlightKind>(count).fill(kind);
}

function flight(
  path: FlightPathName,
  kinds: readonly FlightKind[],
  delaySeconds: number,
): FlightGroup {
  return { path, isMirrored: false, kinds, delaySeconds };
}

function mirrored(group: FlightGroup): FlightGroup {
  return { ...group, isMirrored: true };
}

function solo(kind: SoloKind, delaySeconds: number, yPx: number): SoloGroup {
  return { kind, delaySeconds, yPx };
}

/** Within a level, no two waves have the same number of ships. */
export const LEVELS: readonly Level[] = [
  {
    place: 'ringedPlanet',
    marchSpeedScale: 1,
    boss: 'carrier',
    bossAttack: {
      fanAnglesDegrees: [-30, -15, 0, 15, 30],
      driftSpeedPxPerSecond: 70,
    },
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
        solos: [],
        fireIntervalSeconds: 1.2,
      },
      {
        rows: [],
        flights: [
          flight('ribbon', lineOf(6, D), 0),
          flight('loop', [D, D, G, D, D], 5),
        ],
        turretDelaysSeconds: [2],
        solos: [
          solo('skipper', 3, 170),
          solo('skipper', 3.3, 270),
          solo('skipper', 3.6, 370),
          solo('mite', 10, 240),
        ],
        fireIntervalSeconds: 1.1,
      },
      {
        rows: [
          [_, D, D, V],
          [B, D, D, _],
          [D, D, _, V],
          [B, D, D, _],
          [_, D, D, V],
        ],
        flights: [],
        turretDelaysSeconds: [1, 6],
        solos: [],
        fireIntervalSeconds: 1.1,
      },
      {
        rows: [
          [G, D, _, V],
          [_, G, D, D],
          [G, D, _, V],
        ],
        flights: [
          flight('loop', lineOf(5, D), 4),
        ],
        turretDelaysSeconds: [2, 7],
        solos: [solo('needle', 3, 150), solo('needle', 9, 400)],
        fireIntervalSeconds: 1,
      },
    ],
  },
  {
    place: 'nebula',
    marchSpeedScale: 1.05,
    boss: 'carrier',
    bossAttack: {
      fanAnglesDegrees: [-20, 0, 20],
      driftSpeedPxPerSecond: 90,
    },
    waves: [
      {
        rows: [],
        flights: [
          flight('crescent', [D, D, V, D, D], 0),
          mirrored(flight('crescent', [D, D, V, D, D], 3)),
        ],
        turretDelaysSeconds: [1],
        solos: [solo('layer', 6, 200), solo('layer', 10, 340)],
        fireIntervalSeconds: 1.2,
      },
      {
        rows: [
          [D, D, _, V],
          [_, D, O, V],
          [D, _, D, V],
          [_, D, O, V],
          [D, D, _, V],
        ],
        flights: [],
        turretDelaysSeconds: [2, 5],
        solos: [],
        fireIntervalSeconds: 1.2,
      },
      {
        rows: [
          [_, D, V, _],
          [G, D, D, V],
          [_, D, V, _],
        ],
        flights: [
          flight('ribbon', lineOf(8, D), 3),
        ],
        turretDelaysSeconds: [3],
        solos: [solo('pinwheel', 6, 200), solo('pinwheel', 12, 380)],
        fireIntervalSeconds: 1.1,
      },
      {
        rows: [
          [D, V, _, D, V],
          [_, D, O, D, _],
          [D, V, _, D, V],
          [_, D, O, D, _],
        ],
        flights: [],
        turretDelaysSeconds: [2, 4, 9],
        solos: [solo('phantom', 5, 170), solo('phantom', 6, 370)],
        fireIntervalSeconds: 1.1,
      },
    ],
  },
  {
    place: 'iceBelt',
    marchSpeedScale: 1.1,
    boss: 'carrier',
    bossAttack: {
      fanAnglesDegrees: [-45, -30, -15, 0, 15, 30, 45],
      driftSpeedPxPerSecond: 60,
    },
    waves: [
      {
        rows: [
          [K, D, _, D],
          [_, D, D, _],
          [K, D, _, D],
          [_, D, D, _],
        ],
        flights: [],
        turretDelaysSeconds: [1, 4, 8],
        solos: [],
        fireIntervalSeconds: 1.2,
      },
      {
        rows: [],
        flights: [
          flight('hook', [G, D, D, G], 0),
          flight('ribbon', lineOf(6, D), 3),
          flight('loop', [D, D, G, D, D], 8),
        ],
        turretDelaysSeconds: [2, 6],
        solos: [solo('dodger', 12, 170), solo('dodger', 13, 370)],
        fireIntervalSeconds: 1.1,
      },
      {
        rows: [
          [G, _, _, _, L],
          [_, D, D, V, _],
          [_, _, G, _, _],
          [_, D, D, V, _],
          [G, _, _, _, L],
        ],
        flights: [],
        turretDelaysSeconds: [3, 8],
        solos: [solo('snare', 4, 150), solo('snare', 9, 350)],
        fireIntervalSeconds: 1.2,
      },
      {
        rows: [
          [K, D, D, _],
          [_, G, D, L],
          [K, D, D, _],
          [_, G, D, L],
        ],
        flights: [
          mirrored(flight('ribbon', lineOf(6, V), 5)),
        ],
        turretDelaysSeconds: [1, 2, 8],
        solos: [solo('snare', 8, 200), solo('dodger', 12, 300)],
        fireIntervalSeconds: 1.1,
      },
    ],
  },
  {
    place: 'brokenMoon',
    marchSpeedScale: 1.15,
    boss: 'carrier',
    bossAttack: {
      fanAnglesDegrees: [-30, -10, 10, 30],
      driftSpeedPxPerSecond: 100,
    },
    waves: [
      {
        rows: [],
        flights: [
          flight('ribbon', lineOf(6, D), 0),
          mirrored(flight('ribbon', lineOf(6, D), 1.5)),
          mirrored(flight('loop', lineOf(5, V), 11)),
        ],
        turretDelaysSeconds: [3, 6],
        solos: [solo('sniper', 6, 150), solo('sniper', 9, 380)],
        fireIntervalSeconds: 1.1,
      },
      {
        rows: [
          [G, D, _, D, V],
          [_, _, _, W, _],
          [G, D, _, D, V],
        ],
        flights: [
          flight('hook', [D, G, G, D], 4),
          flight('hook', [D, G, G, D], 10),
        ],
        turretDelaysSeconds: [2, 3],
        solos: [],
        fireIntervalSeconds: 1,
      },
      {
        // The mirrors are often the last ones left. Near the back and in rows close together, they
        // need longer to reach the defence line.
        rows: [
          [G, D, V, _, _],
          [_, _, D, V, R],
          [G, D, V, _, _],
          [_, _, D, V, R],
          [G, D, V, _, _],
        ],
        flights: [],
        turretDelaysSeconds: [1, 3, 5, 7],
        solos: [solo('mender', 3, 200)],
        fireIntervalSeconds: 1,
      },
      {
        rows: [
          [G, D, _, V],
          [_, _, W, _],
          [R, D, _, V],
        ],
        flights: [
          flight('loop', lineOf(6, D), 3),
          flight('crescent', lineOf(4, V), 12),
        ],
        turretDelaysSeconds: [2, 8],
        solos: [solo('mender', 5, 250), solo('sniper', 8, 130), solo('sniper', 10, 400)],
        fireIntervalSeconds: 1,
      },
    ],
  },
  {
    place: 'darkStar',
    marchSpeedScale: 1.2,
    boss: 'carrier',
    bossAttack: {
      fanAnglesDegrees: [-50, -30, -10, 10, 30, 50],
      driftSpeedPxPerSecond: 90,
    },
    waves: [
      {
        rows: [
          [G, _, D, G, V],
          [_, G, D, V, _],
          [G, _, D, G, V],
          [_, G, D, V, _],
        ],
        flights: [],
        turretDelaysSeconds: [1, 2, 6, 7],
        solos: [solo('mimic', 6, 300)],
        fireIntervalSeconds: 1,
      },
      {
        rows: [],
        flights: [
          flight('loop', [G, D, D, D, G], 0),
          mirrored(flight('loop', [G, D, D, D, G], 2)),
          flight('crescent', lineOf(5, V), 14),
        ],
        turretDelaysSeconds: [2, 5, 8],
        solos: [solo('chain', 5, 200)],
        fireIntervalSeconds: 1,
      },
      {
        rows: [
          [G, D, V, _],
          [D, _, D, V],
          [G, D, V, _],
        ],
        flights: [],
        turretDelaysSeconds: [1, 4, 7],
        solos: [solo('nest', 4, 270), solo('mimic', 9, 400)],
        fireIntervalSeconds: 1,
      },
      {
        rows: [
          [G, _, D, G, V],
          [_, D, G, V, _],
          [G, _, D, G, V],
        ],
        flights: [
          flight('hook', [V, G, G, V], 10),
          flight('crescent', lineOf(5, D), 14),
        ],
        turretDelaysSeconds: [2, 3, 8, 9],
        solos: [solo('twin', 4, 272)],
        fireIntervalSeconds: 1,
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

/** Every enemy in the waves of a level. The ones that others let out during play come on top. */
export function enemyCountAt(levelIndex: number): number {
  return levelAt(levelIndex)
    .waves.map(createWave)
    .reduce((total, { enemies, waiting }) => total + enemies.length + waiting.length, 0);
}
