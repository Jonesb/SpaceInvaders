import { DIVE, ENEMIES, FIELD, FORMATION } from './config';
import type { Enemy, EnemyKind, Formation } from './types';

export interface Wave {
  /** Rows from top to bottom, each listed from left to right. */
  readonly rows: readonly (readonly EnemyKind[])[];
  readonly fireIntervalSeconds: number;
}

const D = 'drone';
const G = 'gunner';
const V = 'diver';

export const WAVES: readonly Wave[] = [
  {
    rows: [
      [D, D, D, D],
      [D, D, D, D],
      [D, D, D, D],
      [D, D, D, D],
      [D, D, D, D],
    ],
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
    fireIntervalSeconds: 0.9,
  },
];

export function waveAt(waveIndex: number): Wave {
  const wave = WAVES[waveIndex];
  if (wave === undefined) throw new Error(`There is no wave ${waveIndex}`);
  return wave;
}

/** Places a wave off the right of the field, ready to slide in. */
export function createWave(waveIndex: number): { enemies: Enemy[]; formation: Formation } {
  const { rows, fireIntervalSeconds } = waveAt(waveIndex);
  const centreYPx = (FIELD.playTopPx + FIELD.playBottomPx) / 2;
  const topYPx = centreYPx - ((rows.length - 1) * FORMATION.rowSpacingPx) / 2;

  const enemies = rows
    .flatMap((kinds, row) => kinds.map((kind, column) => ({ kind, row, column })))
    .map(({ kind, row, column }, id): Enemy => ({
      id,
      kind,
      x: FORMATION.spawnXPx + column * FORMATION.columnSpacingPx,
      y: topYPx + row * FORMATION.rowSpacingPx,
      row,
      health: ENEMIES[kind].health,
      isDiving: false,
    }));

  return {
    enemies,
    formation: {
      motion: { kind: 'arriving', distanceLeftPx: FORMATION.spawnXPx - FORMATION.arrivalXPx },
      startingCount: enemies.length,
      fireCooldownSeconds: fireIntervalSeconds,
      diveCooldownSeconds: DIVE.intervalSeconds,
    },
  };
}
