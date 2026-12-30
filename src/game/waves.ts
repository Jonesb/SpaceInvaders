import { DIVE, ENEMIES, FIELD, FORMATION } from './config';
import type { Enemy, EnemyKind, Formation } from './types';

export interface Wave {
  /** Rows from top to bottom, each listed from left to right. */
  readonly rows: readonly (readonly EnemyKind[])[];
  readonly fireIntervalSeconds: number;
}

/** Places a wave off the right of the field, ready to slide in. */
export function createWave(wave: Wave): { enemies: Enemy[]; formation: Formation } {
  const { rows, fireIntervalSeconds } = wave;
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
